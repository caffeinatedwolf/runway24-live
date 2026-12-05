import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { dailyStore, type DaySummary } from "../lib/daily.mts"

// Airport guide: /api/guide/AKL -> the airport's facts plus what our own recordings say about it over the
// last 30 recorded days: movements per day, the busiest hours, who flies here, the common types and the
// rarest visitors. Cached for 6 hours at the CDN, so it costs almost nothing.
export default async (req: Request) => {
  const code = new URL(req.url).pathname.split("/").pop()!.toUpperCase()
  const ap = AIRPORTS[code]
  if (!ap) return new Response("Unknown airport", { status: 404 })
  const store = dailyStore()
  const { blobs } = await store.list({ prefix: `${code}/` })
  const days = (await Promise.all(blobs.slice(-31).map((b) => store.get(b.key, { type: "json" }) as Promise<DaySummary | null>)))
    .filter((d): d is DaySummary => !!d && d.to - d.from >= 20 * 3600) // whole days only
    .slice(-30)
  const n = days.length
  const hours = new Array(24).fill(0), airlines: Record<string, number> = {}, types: Record<string, number> = {}
  const weekday = new Array(7).fill(0), weekdayN = new Array(7).fill(0)
  const rare = new Map<string, DaySummary["rarest"][number] & { day: string }>()
  let moves = 0, military = 0
  for (const d of days) {
    const m = d.arrivals + d.departures
    moves += m; military += d.military || 0
    ;(d.hours || []).forEach((v, i) => (hours[i] += v))
    for (const [k, v] of Object.entries(d.airlines || {})) airlines[k] = (airlines[k] || 0) + v
    for (const [k, v] of Object.entries(d.types || {})) types[k] = (types[k] || 0) + v
    const wd = new Date(`${d.day}T12:00:00Z`).getUTCDay()
    weekday[wd] += m; weekdayN[wd]++
    for (const r of d.rarest || []) { const old = rare.get(r.hex); if (!old || r.score > old.score) rare.set(r.hex, { ...r, day: d.day }) }
  }
  const top = (o: Record<string, number>, k: number) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k).map(([id, v]) => ({ id, perDay: Math.round((v / Math.max(1, n)) * 10) / 10, share: moves ? Math.round((v / moves) * 1000) / 10 : 0 }))
  const body = {
    airport: { code: ap.code, icao: ap.icao, name: ap.name, lat: ap.lat, lon: ap.lon, elev: ap.elev ?? null, tz: ap.tz, runways: ap.runways },
    days: n, from: days[0]?.day ?? null, to: days.at(-1)?.day ?? null,
    perDay: n ? Math.round(moves / n) : null,
    hours: hours.map((v) => Math.round((v / Math.max(1, n)) * 10) / 10),
    weekday: weekday.map((v, i) => (weekdayN[i] ? Math.round(v / weekdayN[i]) : null)),
    militaryPerDay: n ? Math.round((military / n) * 10) / 10 : null,
    airlines: top(airlines, 10), types: top(types, 10),
    rarest: [...rare.values()].sort((a, b) => b.score - a.score).slice(0, 8).map(({ reg, type, cs, score, label, day }) => ({ reg, type, cs, score, label, day })),
  }
  return Response.json(body, { headers: { "cache-control": "public, max-age=600", "netlify-cdn-cache-control": "public, durable, s-maxage=21600, stale-while-revalidate=3600" } })
}

export const config: Config = { path: "/api/guide/:code" }
