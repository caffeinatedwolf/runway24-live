import type { Config, Context } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"

// GET /api/weather/AKL -> the airport's latest METAR (official airport weather report), from the
// US Aviation Weather Center (aviationweather.gov, public domain). Cached at the CDN for 10 minutes,
// so it costs one call per airport per 10 minutes however many people are watching.
export default async (_req: Request, context: Context) => {
  const ap = AIRPORTS[String(context.params.code || "").toUpperCase()]
  if (!ap) return Response.json({ error: "unknown airport" }, { status: 404 })
  try {
    const r = await fetch(`https://aviationweather.gov/api/data/metar?ids=${ap.icao}&format=json`, {
      headers: { "user-agent": "runway24.live (weather panel)" }, signal: AbortSignal.timeout(6000),
    })
    const [m] = r.ok ? ((await r.json()) as any[]) : []
    const body = m
      ? { icao: ap.icao, raw: m.rawOb, time: m.reportTime, wdir: m.wdir, wspd: m.wspd, wgst: m.wgst ?? null, visib: m.visib,
          temp: m.temp, qnh: m.altim, clouds: m.clouds || [], cat: m.fltCat || null, wx: m.wxString || null }
      : { icao: ap.icao, missing: true }
    return Response.json(body, { headers: { "cache-control": "public, max-age=120", "netlify-cdn-cache-control": "public, s-maxage=600, stale-while-revalidate=300" } })
  } catch {
    return Response.json({ icao: ap.icao, missing: true }, { headers: { "netlify-cdn-cache-control": "public, s-maxage=120" } })
  }
}

export const config: Config = { path: "/api/weather/:code" }
