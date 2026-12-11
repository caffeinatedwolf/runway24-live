import type { Config } from "@netlify/functions"
import { currentUser, db } from "../lib/auth.mts"
import { loadIndex } from "../lib/alerts.mts"
import { statsStore } from "../lib/store.mts"
import { AIRPORTS } from "../lib/airports.mts"
import { rollupVisits } from "../lib/visits.mts"

// GET /api/admin/stats?days=30 -> everything the private dashboard (public/admin.html) shows.
// Only accounts listed in ADMIN_EMAILS (Netlify environment variable, comma separated) can read it;
// until that's set, PLUS_EMAILS is used. All numbers are totals: no visitor can be picked out.
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } })
const admins = () => (Netlify.env.get("ADMIN_EMAILS") || Netlify.env.get("PLUS_EMAILS") || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
const pairs = (rows: any[], k = "k", n = "n") => rows.map((r) => [r[k], Number(r[n])])

// Money, from Stripe, with a read-only restricted key (STRIPE_READ_KEY, pasted into Netlify by Dave).
// Only amounts, dates and kinds are used: no names or emails reach the dashboard.
async function stripeList(path: string, params: Record<string, string>, pages = 5) {
  const key = Netlify.env.get("STRIPE_READ_KEY")
  if (!key) return null
  const out: any[] = []
  let after = ""
  for (let i = 0; i < pages; i++) {
    const q = new URLSearchParams({ limit: "100", ...params, ...(after ? { starting_after: after } : {}) })
    const r = await fetch(`https://api.stripe.com/v1/${path}?${q}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) })
    if (!r.ok) { console.error("stripe", path, r.status, (await r.text()).slice(0, 200)); return out }
    const j = await r.json()
    out.push(...j.data)
    if (!j.has_more || !j.data.length) break
    after = j.data.at(-1).id
  }
  return out
}
async function money(days: number) {
  const since = String(Math.floor(Date.now() / 1000) - days * 86400)
  const [sessions, subs, allFounding] = await Promise.all([
    stripeList("checkout/sessions", { status: "complete", "created[gte]": since }),
    stripeList("subscriptions", { status: "all" }),
    stripeList("checkout/sessions", { status: "complete" }, 10),
  ])
  if (!sessions || !subs) return null
  const FOUNDING = 7900
  const kindOf = (s: any) => (s.mode === "subscription" ? "plus" : s.amount_total === FOUNDING ? "founding" : "tip")
  const pay = sessions.filter((s) => s.payment_status === "paid" || s.payment_status === "no_payment_required")
  const sum = (k: string) => pay.filter((s) => kindOf(s) === k).reduce((a, s) => a + (s.amount_total || 0), 0) / 100
  const count = (k: string) => pay.filter((s) => kindOf(s) === k).length
  const live = subs.filter((s) => ["active", "trialing", "past_due"].includes(s.status))
  const perMonth = (s: any) => (s.items?.data || []).reduce((a: number, it: any) => {
    const p = it.price || {}, amt = (p.unit_amount || 0) * (it.quantity || 1) / 100
    return a + (p.recurring?.interval === "year" ? amt / 12 : p.recurring?.interval === "month" ? amt : 0)
  }, 0)
  const byDay: Record<string, number> = {}
  for (const s of pay) { const d = new Date(s.created * 1000).toLocaleDateString("en-CA", { timeZone: "Pacific/Auckland" }); byDay[d] = (byDay[d] || 0) + (s.amount_total || 0) / 100 }
  return {
    _subs: subs, // used for the member list below; removed before sending
    currency: (pay[0]?.currency || "nzd").toUpperCase(),
    total: pay.reduce((a, s) => a + (s.amount_total || 0), 0) / 100,
    payers: pay.length,
    tips: { n: count("tip"), sum: sum("tip") },
    founding: { n: count("founding"), sum: sum("founding"), allTime: (allFounding || []).filter((s) => s.payment_status === "paid" && s.mode === "payment" && s.amount_total === FOUNDING).length },
    plusNew: { n: count("plus"), sum: sum("plus") },
    subs: {
      active: live.filter((s) => s.status === "active").length, trialing: live.filter((s) => s.status === "trialing").length,
      monthly: live.filter((s) => s.items?.data?.[0]?.price?.recurring?.interval === "month").length,
      yearly: live.filter((s) => s.items?.data?.[0]?.price?.recurring?.interval === "year").length,
      cancelled: subs.filter((s) => s.status === "canceled" && s.canceled_at > Number(since)).length,
      mrr: Math.round(live.filter((s) => s.status === "active").reduce((a, s) => a + perMonth(s), 0) * 100) / 100,
    },
    byDay: Object.entries(byDay).sort(),
    recent: pay.slice(0, 20).map((s) => ({ at: new Date(s.created * 1000).toISOString(), kind: kindOf(s), amount: (s.amount_total || 0) / 100, country: s.customer_details?.address?.country || null, email: s.customer_details?.email || null })),
  }
}

// Who has signed up: every member with their plan, trial and renewal dates (dashboard only, never public).
async function members(subs: any[] | null) {
  const rows = await db().sql<any>`
    SELECT u.id, u.email, u.name, u.provider, u.created_at, u.last_login, u.plus_kind, u.plus_until, u.founding_no,
           u.trial_used, u.stripe_subscription, u.callsign,
           (SELECT COUNT(*) FROM sightings s WHERE s.user_id = u.id)::int AS sightings
    FROM users u ORDER BY u.created_at DESC LIMIT 1000`
  const byId = new Map((subs || []).map((x: any) => [x.id, x]))
  const comp = new Set((Netlify.env.get("PLUS_EMAILS") || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean))
  const ts = (n: number | null | undefined) => (n ? new Date(n * 1000).toISOString() : null)
  return rows.map((u: any) => {
    const sub: any = u.stripe_subscription ? byId.get(u.stripe_subscription) : null
    const interval = sub?.items?.data?.[0]?.price?.recurring?.interval
    const periodEnd = sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end
    let status = "free", plan = null as string | null
    if (u.plus_kind === "founding") { status = "founding"; plan = `Founding Spotter #${u.founding_no ?? "?"}` }
    else if (sub && sub.status === "trialing") { status = "trial"; plan = interval === "year" ? "Yearly" : "Monthly" }
    else if (sub && ["active", "past_due"].includes(sub.status)) { status = sub.status === "past_due" ? "past_due" : "paying"; plan = interval === "year" ? "Yearly" : "Monthly" }
    else if (u.plus_kind === "gift" && u.plus_until && new Date(u.plus_until) > new Date()) { status = "comp"; plan = `Gift, until ${new Date(u.plus_until).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" })}` }
    else if (u.plus_until && new Date(u.plus_until) > new Date()) { status = "paying"; plan = u.plus_kind === "yearly" ? "Yearly" : u.plus_kind === "monthly" ? "Monthly" : u.plus_kind }
    else if (comp.has(String(u.email).toLowerCase()) || u.plus_kind === "comp") { status = "comp"; plan = "Free Plus (comp)" }
    else if (sub && sub.status === "canceled") { status = "cancelled"; plan = interval === "year" ? "Yearly" : "Monthly" }
    return {
      email: u.email, name: u.name, callsign: u.callsign || null, via: u.provider, joined: u.created_at, lastLogin: u.last_login, sightings: u.sightings,
      status, plan, trialEnds: sub?.status === "trialing" ? ts(sub.trial_end) : null,
      renews: sub && ["active", "trialing", "past_due"].includes(sub.status) && !sub.cancel_at_period_end ? ts(periodEnd) : null,
      ends: sub?.cancel_at_period_end ? ts(sub.cancel_at || periodEnd) : null,
      trialUsed: !!u.trial_used,
    }
  })
}

export default async (req: Request) => {
  const user = await currentUser(req)
  if (!user) return json({ error: "sign in" }, 401)
  if (!admins().includes(user.email.toLowerCase())) return json({ error: "forbidden" }, 403)
  // reset a member's callsign (e.g. if one ever reads badly in combination)
  if (req.method === "POST") {
    let body: any = {}
    try { body = await req.json() } catch {}
    if (body.action === "reset-callsign" && body.email) {
      const r = await db().sql<any>`UPDATE users SET callsign = NULL WHERE lower(email) = ${String(body.email).toLowerCase()} RETURNING id`
      return json({ ok: r.length > 0 })
    }
    // a thank-you: Plus free for N months (default 12) on an existing account. No Stripe involved; it simply
    // runs out on that date. Won't shorten a longer paid or gifted period, and never touches a Founding member.
    if (body.action === "gift-plus" && body.email) {
      const months = Math.max(1, Math.min(24, Number(body.months) || 12))
      const until = new Date(); until.setMonth(until.getMonth() + months)
      const r = await db().sql<any>`UPDATE users SET plus_kind = 'gift', plus_until = ${until.toISOString()}
        WHERE lower(email) = ${String(body.email).toLowerCase()} AND COALESCE(plus_kind, '') <> 'founding'
          AND (plus_until IS NULL OR plus_until < ${until.toISOString()}) RETURNING id`
      return json({ ok: r.length > 0, until: until.toISOString(), note: r.length ? undefined : "No account with that email yet (they need to sign in to My Hangar once), or they already have Plus for longer." })
    }
    return json({ error: "unknown action" }, 400)
  }
  await rollupVisits().catch(() => 0) // bring in the latest parked visits first
  const days = Math.max(1, Math.min(365, Number(new URL(req.url).searchParams.get("days")) || 30))
  const sql = db().sql
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const before = new Date(Date.now() - days * 2 * 86400000).toISOString()

  const [[v], [vPrev], daily, countries, referrers, devices, pages, hours, tzs, airports, types, features] = await Promise.all([
    sql<any>`SELECT COUNT(*) FILTER (WHERE NOT cont) AS visits, COUNT(*) FILTER (WHERE NOT cont AND is_new) AS new_visitors,
                    COALESCE(AVG(secs) FILTER (WHERE NOT cont AND secs > 0), 0) AS avg_page_secs, COALESCE(SUM(taps), 0) AS taps,
                    COALESCE(SUM(secs), 0) AS total_secs
             FROM visits WHERE at > ${since}::timestamptz`,
    sql<any>`SELECT COUNT(*) FILTER (WHERE NOT cont) AS visits FROM visits WHERE at > ${before}::timestamptz AND at <= ${since}::timestamptz`,
    sql<any>`SELECT to_char(d, 'YYYY-MM-DD') AS day,
                    (SELECT COUNT(*) FROM visits WHERE NOT cont AND (at AT TIME ZONE 'Pacific/Auckland')::date = d) AS visits,
                    (SELECT COUNT(*) FROM visits WHERE NOT cont AND is_new AND (at AT TIME ZONE 'Pacific/Auckland')::date = d) AS new_visitors,
                    (SELECT COUNT(*) FROM users WHERE (created_at AT TIME ZONE 'Pacific/Auckland')::date = d) AS members
             FROM generate_series((NOW() AT TIME ZONE 'Pacific/Auckland')::date - (${days}::int - 1), (NOW() AT TIME ZONE 'Pacific/Auckland')::date, '1 day') AS d ORDER BY d`,
    sql<any>`SELECT country AS k, COUNT(*) AS n FROM visits WHERE NOT cont AND at > ${since}::timestamptz AND country IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 40`,
    sql<any>`SELECT referrer AS k, COUNT(*) AS n FROM visits WHERE NOT cont AND at > ${since}::timestamptz AND referrer IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 15`,
    sql<any>`SELECT device AS k, COUNT(*) AS n FROM visits WHERE NOT cont AND at > ${since}::timestamptz AND device IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`,
    sql<any>`SELECT page AS k, COUNT(*) FILTER (WHERE NOT cont) AS n, COALESCE(AVG(secs) FILTER (WHERE secs > 0), 0) AS s FROM visits WHERE at > ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC`,
    sql<any>`SELECT local_hour AS h, COUNT(*) AS n FROM visits WHERE NOT cont AND at > ${since}::timestamptz AND local_hour IS NOT NULL GROUP BY 1`,
    sql<any>`SELECT tz AS k, COUNT(*) AS n FROM visits WHERE NOT cont AND at > ${since}::timestamptz AND tz IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    sql<any>`SELECT a AS k, COUNT(*) AS n FROM visits, unnest(airports) a WHERE at > ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 30`,
    sql<any>`SELECT t AS k, COUNT(*) AS n FROM visits, unnest(types) t WHERE at > ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
    sql<any>`SELECT f AS k, COUNT(*) AS n FROM visits, unnest(features) f WHERE at > ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
  ])
  const [[m], [plus], [sq], [si], siByAp, [sh]] = await Promise.all([
    sql<any>`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE created_at > ${since}::timestamptz) AS new FROM users`,
    sql<any>`SELECT COUNT(*) FILTER (WHERE plus_kind = 'founding' OR (plus_until > NOW())) AS plus, COUNT(*) FILTER (WHERE plus_kind = 'founding') AS founding FROM users`,
    sql<any>`SELECT COUNT(DISTINCT user_id) AS n FROM quiz_results WHERE created_at > ${since}::timestamptz`,
    sql<any>`SELECT COUNT(*) AS n FROM sightings WHERE created_at > ${since}::timestamptz`,
    sql<any>`SELECT airport AS k, COUNT(*) AS n FROM sightings WHERE created_at > ${since}::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 12`,
    sql<any>`SELECT COUNT(*) FILTER (WHERE status <> 'failed') AS n FROM my_shorts WHERE created_at > ${since}::timestamptz`,
  ])
  const comp = (Netlify.env.get("PLUS_EMAILS") || "").split(",").filter((s) => s.trim()).length
  const subs = Object.values((await loadIndex()).subs)
  const alertsByAirport: Record<string, number> = {}
  for (const s of subs) if (s.confirmed) for (const a of s.airports) alertsByAirport[a] = (alertsByAirport[a] || 0) + 1
  const youtube = (await statsStore().get("youtube", { type: "json" })) ?? null
  const cash: any = await money(days).catch((e) => { console.error("money", e); return null })
  const memberList = await members(cash?._subs ?? null).catch((e) => { console.error("members", e); return [] })
  if (cash) delete cash._subs
  const votes = ((await statsStore().get("votes", { type: "json" })) as Record<string, number> | null) ?? {}
  const hourArr = new Array(24).fill(0)
  for (const r of hours) hourArr[r.h] = Number(r.n)
  const visits = Number(v.visits)

  return json({
    generated: new Date().toISOString(), days, airportCount: Object.keys(AIRPORTS).length,
    headline: {
      visits, visitsTrend: Number(vPrev.visits) ? Math.round(((visits - Number(vPrev.visits)) / Number(vPrev.visits)) * 100) : null,
      newVisitors: Number(v.new_visitors), pages: visits, avgSecs: visits ? Number(v.total_secs) / visits : 0,
      members: Number(m.total), newMembers: Number(m.new), plus: Number(plus.plus) + comp, founding: Number(plus.founding),
      alertSubs: subs.length, alertSubsConfirmed: subs.filter((s) => s.confirmed).length,
      squawkPlayers: Number(sq.n), sightings: Number(si.n), taps: Number(v.taps), shorts: Number(sh.n),
    },
    daily: daily.map((d: any) => ({ day: d.day, visits: Number(d.visits), newVisitors: Number(d.new_visitors), members: Number(d.members) })),
    countries: pairs(countries), referrers: pairs(referrers), devices: pairs(devices),
    pages: pages.map((p: any) => [p.k, Number(p.n), Number(p.s)]), hours: hourArr, timezones: pairs(tzs),
    airports: pairs(airports), types: pairs(types), features: pairs(features),
    sightingsByAirport: pairs(siByAp), alertsByAirport: Object.entries(alertsByAirport).sort((a, b) => b[1] - a[1]),
    votes: Object.entries(votes).sort((a, b) => b[1] - a[1]).slice(0, 12),
    youtube, money: cash, members: memberList, moneyReady: !!Netlify.env.get("STRIPE_READ_KEY"),
  })
}

export const config: Config = { path: "/api/admin/stats" }
