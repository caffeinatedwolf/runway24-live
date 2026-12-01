import type { Config } from "@netlify/functions"

// /api/feed-status: is each aircraft data source answering right now?
// Asks both sources for a small area around Auckland. Cached for 10 minutes,
// so it costs almost nothing however often it's opened. Never shows the key.

async function probe(url: string, headers: Record<string, string> = {}) {
  const start = Date.now()
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) })
    const ms = Date.now() - start
    if (!r.ok) return { ok: false, status: r.status, ms }
    const d = await r.json()
    const ac = d.ac ?? d.aircraft ?? d.results ?? (Array.isArray(d) ? d : [])
    // does the record carry the fields lib/adsb.mts reads?
    const need = ["hex", "lat", "lon", "alt_baro", "gs", "track", "flight", "t", "r"]
    const have = new Set(ac.flatMap((a: any) => Object.keys(a)))
    return { ok: true, status: r.status, ms, aircraft: ac.length, missingFields: need.filter((f) => !have.has(f)) }
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 120), ms: Date.now() - start }
  }
}

export default async () => {
  const key = process.env.FLYITALY_API_KEY
  const [main, backup] = await Promise.all([
    probe("https://api.adsb.lol/v2/lat/-37.008/lon/174.792/dist/25"),
    key
      ? probe("https://api.flyitalyadsb.com/v2/lat/-37.008/lon/174.792/dist/46", { "X-Api-Key": key })
      : Promise.resolve({ ok: false, error: "FLYITALY_API_KEY not set" }),
  ])
  return Response.json(
    { checked: new Date().toISOString(), "adsb.lol": main, flyitalyadsb: backup },
    { headers: { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=600" } },
  )
}

export const config: Config = { path: "/api/feed-status" }
