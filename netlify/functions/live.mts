import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { fetchNearby, compact } from "../lib/adsb.mts"
import { tracksStore, hourKey, type HourBlob } from "../lib/store.mts"

// Shared live feed: /api/live/AKL
//
// Every viewer of an airport gets the same answer from Netlify's CDN for a few
// seconds, so adsb.lol sees roughly one request per airport every few seconds
// however many people are watching. The reply is the compact row format, about
// a fifth of the size of adsb.lol's raw JSON.
//
// If adsb.lol fails we try the backup source (see lib/adsb.mts). If that fails
// too we send the recorder's most recent frame (up to a minute old), marked
// stale, so a fresh visitor still sees the planes instead of an empty map.

const FRESH = "public, durable, s-maxage=5, stale-while-revalidate=10"

export default async (req: Request) => {
  const url = new URL(req.url)
  // the query string would split the shared cache, so don't accept one
  if (url.search) return new Response("No query parameters", { status: 400 })
  const code = url.pathname.split("/").pop()!.toUpperCase()
  const ap = AIRPORTS[code]
  if (!ap) return new Response("Unknown airport", { status: 404 })

  try {
    const { data, source } = await fetchNearby(ap.lat, ap.lon, ap.radiusNm, 5000)
    return Response.json({ ...compact(data), src: source }, {
      headers: { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": FRESH },
    })
  } catch (e) {
    console.error(`live ${code}: all sources failed:`, String(e))
  }

  try {
    const now = Date.now() / 1000
    for (const h of [hourKey(now), hourKey(now - 3600)]) {
      const b = (await tracksStore().get(`${code}/${h}`, { type: "json" })) as HourBlob | null
      const last = b?.frames.at(-1)
      if (!last || now - last[0] > 180) continue
      const [t, rows] = last
      const meta = Object.fromEntries(rows.map((r) => [r[0], b!.meta[r[0]]]).filter(([, m]) => m))
      return Response.json({ t, rows, meta, src: "recorded", stale: true }, {
        headers: { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=10" },
      })
    }
  } catch (e) {
    console.error(`live ${code}: no recorded frame:`, String(e))
  }
  return new Response("Live feed unavailable", { status: 503, headers: { "cache-control": "no-store" } })
}

export const config: Config = {
  path: "/api/live/:code",
  rateLimit: { action: "rate_limit", windowLimit: 40, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
