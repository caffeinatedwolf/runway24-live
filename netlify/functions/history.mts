import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { dailyStore, type DaySummary } from "../lib/daily.mts"

// /api/history/AKL: one line per recorded day (date, landings, take-offs, busiest hour count).
// Used by the YouTube Short's "Records" special to say whether yesterday was a record.
// Cached for an hour, so it costs almost nothing.
export default async (req: Request) => {
  const code = new URL(req.url).pathname.split("/").pop()!.toUpperCase()
  if (!AIRPORTS[code]) return new Response("Unknown airport", { status: 404 })
  const store = dailyStore()
  const { blobs } = await store.list({ prefix: `${code}/` })
  const days = (
    await Promise.all(
      blobs.slice(-400).map(async (b) => {
        const d = (await store.get(b.key, { type: "json" })) as DaySummary | null
        return d && { day: d.day, final: d.final, arrivals: d.arrivals, departures: d.departures, peakHour: Math.max(0, ...(d.hours ?? [0])), hours: ((d.to - d.from) / 3600) | 0 }
      }),
    )
  ).filter(Boolean)
  days.sort((a, b) => a!.day.localeCompare(b!.day))
  return Response.json({ airport: code, days }, {
    headers: { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=3600" },
  })
}

export const config: Config = { path: "/api/history/:code" }
