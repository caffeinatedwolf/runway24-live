import type { Config } from "@netlify/functions"
import { currentUser, db } from "../lib/auth.mts"
import { loadIndex } from "../lib/alerts.mts"
import { statsStore } from "../lib/store.mts"
import { AIRPORTS } from "../lib/airports.mts"

// GET /api/admin/stats?days=30 -> everything the private dashboard (public/admin.html) shows.
// Only accounts listed in ADMIN_EMAILS (Netlify environment variable, comma separated) can read it;
// until that's set, PLUS_EMAILS is used. All numbers are totals: no visitor can be picked out.
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } })
const admins = () => (Netlify.env.get("ADMIN_EMAILS") || Netlify.env.get("PLUS_EMAILS") || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
const pairs = (rows: any[], k = "k", n = "n") => rows.map((r) => [r[k], Number(r[n])])

export default async (req: Request) => {
  const user = await currentUser(req)
  if (!user) return json({ error: "sign in" }, 401)
  if (!admins().includes(user.email.toLowerCase())) return json({ error: "forbidden" }, 403)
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
    youtube,
  })
}

export const config: Config = { path: "/api/admin/stats" }
