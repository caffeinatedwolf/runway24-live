import type { Config, Context } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { wrapAirport } from "../lib/daily.mts"
import { plusOf } from "../lib/plus.mts"
import { currentUser, db } from "../lib/auth.mts"
import { buildHangar } from "../lib/hangar.mts"

// GET /api/wrapped/airport/AKL?year=2026 -> the airport's year (from daily summaries), public
// GET /api/wrapped/me?year=2026          -> your year from My Hangar sightings (signed in)
// Wrapped season: 15 Dec - 15 Jan, NZ time. The year in progress stays hidden until then (unless ?preview).
function season(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", year: "numeric", month: "numeric", day: "numeric" })
    .formatToParts(now).map((x) => [x.type, Number(x.value)]))
  const open = (p.month === 12 && p.day >= 15) || (p.month === 1 && p.day <= 15)
  const edition = p.month === 1 ? p.year - 1 : p.year
  return { open, edition }
}

const json = (d: unknown, status = 200, cache = "no-store") =>
  Response.json(d, { status, headers: { "cache-control": "no-store", "netlify-cdn-cache-control": cache } })

// ---------- Wrapped+ (Runway 24 Plus): the deep version of your year ----------
const TZ_NZ = "Pacific/Auckland"
async function deepWrapped(sightings: any[], start: string, end: string, userId: number) {
  if (!sightings.length) return null
  const distinct = (rows: any[], key: string) => {
    const m: Record<string, Set<string>> = {}
    for (const s of rows) if (s[key]) (m[s[key]] ??= new Set()).add(s.hex)
    return Object.entries(m).map(([k, v]) => [k, v.size] as [string, number]).sort((a, b) => b[1] - a[1])
  }
  const months = new Array(12).fill(0).map(() => new Set<string>())
  const hours = new Array(24).fill(0), weekdays = new Array(7).fill(0)
  const days = new Set<string>()
  const firstOfType: Record<string, any> = {}
  for (const s of sightings) {
    const d = new Date(s.seen_at)
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ_NZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(d).map((p) => [p.type, p.value]))
    months[Number(parts.month) - 1].add(s.hex)
    hours[Number(parts.hour) % 24]++
    weekdays[["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday)]++
    days.add(`${parts.year}-${parts.month}-${parts.day}`)
    if (s.type && !firstOfType[s.type]) firstOfType[s.type] = { type: s.type, reg: s.reg, airport: s.airport, at: s.seen_at }
  }
  // longest run of days in a row with a sighting
  const sorted = [...days].sort()
  let best = 1, run = 1
  for (let i = 1; i < sorted.length; i++) {
    const gap = (Date.parse(sorted[i]) - Date.parse(sorted[i - 1])) / 86400000
    run = gap === 1 ? run + 1 : 1
    best = Math.max(best, run)
  }
  const rarest10 = [...new Map(sightings.filter((s) => s.rarity > 0).sort((a, b) => b.rarity - a.rarity).map((s) => [s.hex, s])).values()].slice(0, 10)
    .map((s) => ({ type: s.type, reg: s.reg, callsign: s.callsign, airport: s.airport, rarity: s.rarity, label: s.rarity_label, at: s.seen_at }))
  // you vs every other spotter this year
  const [cmp] = await db().sql<any>`
    WITH t AS (SELECT user_id, COUNT(DISTINCT type) AS types, COUNT(DISTINCT airport) AS airports, MAX(rarity) AS rare, COUNT(DISTINCT seen_at::date) AS days
               FROM sightings WHERE NOT manual AND seen_at >= ${start} AND seen_at < ${end} GROUP BY user_id),
         me AS (SELECT * FROM t WHERE user_id = ${userId})
    SELECT (SELECT COUNT(*) FROM t) AS n,
           (SELECT COUNT(*) FROM t, me WHERE t.types > me.types) AS types_ahead,
           (SELECT COUNT(*) FROM t, me WHERE t.rare > me.rare) AS rare_ahead,
           (SELECT COUNT(*) FROM t, me WHERE t.days > me.days) AS days_ahead,
           (SELECT ROUND(AVG(types)) FROM t) AS avg_types, (SELECT ROUND(AVG(days)) FROM t) AS avg_days`
  const n = Number(cmp?.n || 0)
  const top = (ahead: unknown) => (n ? Math.max(1, Math.ceil(((Number(ahead) + 1) / n) * 100)) : null)
  return {
    months: months.map((m) => m.size), hours, weekdays,
    daysOut: days.size, longestStreak: best,
    types: distinct(sightings, "type").slice(0, 40), airlines: distinct(sightings, "airline").slice(0, 40), airports: distinct(sightings, "airport"),
    newTypes: Object.values(firstOfType).slice(0, 60),
    rarest10,
    vsEveryone: n ? { spotters: n, typesTop: top(cmp.types_ahead), rareTop: top(cmp.rare_ahead), daysTop: top(cmp.days_ahead), avgTypes: Number(cmp.avg_types || 0), avgDays: Number(cmp.avg_days || 0) } : null,
  }
}
// Plus members get the deep part; everyone else gets the free cards and a peek at what's inside
async function forViewer(data: any, user: any) {
  const plus = await plusOf(user)
  if (plus.active || !data.deep) return { ...data, plus: plus.active }
  const d = data.deep
  return { ...data, plus: false, deep: null, teaser: { types: d.types.length, airlines: d.airlines.length, daysOut: d.daysOut, longestStreak: d.longestStreak, rarest: d.rarest10.length } }
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url)
  const year = Number(url.searchParams.get("year")) || new Date().getUTCFullYear()
  if (year < 2026 || year > 2100) return json({ error: "bad year" }, 400)
  const { kind, airport } = context.params
  const { open, edition } = season()
  const preview = url.searchParams.has("preview")
  // the current edition is a surprise until 15 December; past editions stay viewable
  if (year >= edition && !open && !preview && kind !== "saved") {
    return json({ closed: true, opens: `${edition}-12-15`, edition }, 403, "public, s-maxage=600")
  }
  if (year > edition) return json({ error: "not yet" }, 404)

  if (kind === "airport") {
    const code = String(airport || "").toUpperCase()
    if (!AIRPORTS[code]) return json({ error: "unknown airport" }, 404)
    const w = await wrapAirport(code, `${year}-01-01`, `${year}-12-31`)
    return json({ year, name: AIRPORTS[code].name, ...w }, 200, "public, s-maxage=600")
  }

  if (kind === "saved") {
    const user = await currentUser(req)
    if (!user) return json({ years: [] })
    const rows = await db().sql<any>`SELECT year, saved_at FROM wrapped_saves WHERE user_id = ${user.id} ORDER BY year DESC`
    // only list editions whose season has started
    return json({ years: rows.filter((r: any) => r.year < edition || open).map((r: any) => ({ year: r.year, savedAt: r.saved_at })) })
  }

  if (kind === "me") {
    const user = await currentUser(req)
    if (!user) return json({ error: "Please sign in to see your Wrapped.", signin: true }, 401)
    // after the season, show the copy saved during it (frozen as it was)
    if (year < edition || (year === edition && !open && !preview)) {
      const [saved] = await db().sql<any>`SELECT data FROM wrapped_saves WHERE user_id = ${user.id} AND year = ${year}`
      if (saved) return json(await forViewer({ ...saved.data, saved: true }, user))
    }
    const start = `${year}-01-01T00:00:00Z`, end = `${year + 1}-01-01T00:00:00Z`
    const sightings = await db().sql<any>`
      SELECT id, airport, hex, reg, type, callsign, airline, military, seen_at, rarity, rarity_label, has_photo
      FROM sightings WHERE NOT manual AND user_id = ${user.id} AND seen_at >= ${start} AND seen_at < ${end} ORDER BY seen_at`
    const h = await buildHangar(sightings)
    const count = (key: string) => {
      const m: Record<string, Set<string>> = {}
      for (const s of sightings) if (s[key]) (m[s[key]] ??= new Set()).add(s.hex)
      return Object.entries(m).map(([k, v]) => ({ code: k, count: v.size })).sort((a, b) => b.count - a.count)
    }
    const byDay: Record<string, number> = {}
    for (const s of sightings) { const d = new Date(s.seen_at).toLocaleDateString("en-CA", { timeZone: "Pacific/Auckland" }); byDay[d] = (byDay[d] || 0) + 1 }
    const bestDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0]
    // how you rank against everyone else, by distinct aircraft this year
    const [rank] = await db().sql<any>`
      WITH t AS (SELECT user_id, COUNT(DISTINCT hex) AS n FROM sightings WHERE NOT manual AND seen_at >= ${start} AND seen_at < ${end} GROUP BY user_id)
      SELECT (SELECT COUNT(*) FROM t) AS spotters, (SELECT COUNT(*) FROM t WHERE n > ${h.totals.aircraft}) AS ahead`
    const spotters = Number(rank?.spotters || 0), ahead = Number(rank?.ahead || 0)
    const result = {
      year, name: user.name || user.email.split("@")[0],
      totals: h.totals, points: h.points, level: h.level, title: h.title,
      rarest: h.rarest, topTypes: count("type").slice(0, 5), topAirlines: count("airline").slice(0, 5), airports: count("airport"),
      bestDay: bestDay ? { day: bestDay[0], sightings: bestDay[1] } : null,
      firstSighting: sightings[0]?.seen_at || null,
      military: new Set(sightings.filter((s) => s.military).map((s) => s.hex)).size,
      badges: h.badges.filter((b: any) => b.got).map((b: any) => b.name),
      photos: sightings.filter((s) => s.has_photo).length,
      rank: spotters ? { position: ahead + 1, of: spotters, topPercent: Math.max(1, Math.ceil(((ahead + 1) / spotters) * 100)) } : null,
      deep: await deepWrapped(sightings, start, end, user.id),
    }
    // keep a copy: during the season (refreshed each visit, so it ends as the final picture), or for a past year never saved
    if (result.totals.sightings && ((year === edition && open) || year < edition)) {
      await db().sql`
        INSERT INTO wrapped_saves (user_id, year, data) VALUES (${user.id}, ${year}, ${JSON.stringify(result)}::jsonb)
        ON CONFLICT (user_id, year) DO UPDATE SET data = EXCLUDED.data, saved_at = NOW()`
    }
    return json(await forViewer({ ...result, saved: (year === edition && open) || year < edition }, user))
  }
  return json({ error: "not found" }, 404)
}

export const config: Config = {
  path: ["/api/wrapped/:kind", "/api/wrapped/:kind/:airport"],
  rateLimit: { action: "rate_limit", windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
