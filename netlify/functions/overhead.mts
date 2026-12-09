import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { fetchNearby, compact } from "../lib/adsb.mts"

// What just flew over me? /api/overhead/-40.35/175.61
// The phone's position, rounded to about 1 km so the CDN can share answers between neighbours and nobody's exact
// spot is ever sent. Nothing is stored or logged. Returns the aircraft nearest to straight overhead (highest
// elevation angle) within 20 nm, plus which of our airports' areas this spot is in (so "I saw it" can be checked).

const NM = 1852

function dist(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000, p = Math.PI / 180
  const a = Math.sin(((lat2 - lat1) * p) / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(((lon2 - lon1) * p) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
function bearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const p = Math.PI / 180, y = Math.sin((lon2 - lon1) * p) * Math.cos(lat2 * p)
  const x = Math.cos(lat1 * p) * Math.sin(lat2 * p) - Math.sin(lat1 * p) * Math.cos(lat2 * p) * Math.cos((lon2 - lon1) * p)
  return (Math.atan2(y, x) / p + 360) % 360
}

export default async (req: Request) => {
  const url = new URL(req.url)
  if (url.search) return new Response("No query parameters", { status: 400 })
  const [lat, lon] = url.pathname.split("/").slice(-2).map(Number)
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return new Response("Bad position", { status: 400 })
  const la = Math.round(lat * 100) / 100, lo = Math.round(lon * 100) / 100
  if (la !== lat || lo !== lon) return Response.redirect(new URL(`/api/overhead/${la.toFixed(2)}/${lo.toFixed(2)}`, url), 302)

  // which of our airports' areas is this spot inside? (for "I saw it")
  let airport: string | null = null, best = Infinity
  for (const [code, ap] of Object.entries(AIRPORTS)) {
    const d = dist(la, lo, ap.lat, ap.lon)
    if (d <= ap.radiusNm * NM && d < best) { best = d; airport = code }
  }
  const cache = { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=5, stale-while-revalidate=10" }
  try {
    const { data } = await fetchNearby(la, lo, 20, 6000)
    const snap = compact(data)
    const planes = snap.rows
      .filter((r) => r[4] != null)
      .map((r) => {
        const d = dist(la, lo, r[2], r[3]), altM = (r[4] as number) * 0.3048
        const m = snap.meta[r[0]] || ["", "", "", 0]
        return {
          hex: r[0], cs: (r[1] || "").trim(), lat: r[2], lon: r[3], alt: r[4], gs: r[5], track: r[6], vrate: r[7],
          type: m[0], reg: m[1], cat: m[2], mil: !!m[3],
          km: Math.round(d / 100) / 10, bearing: Math.round(bearing(la, lo, r[2], r[3])),
          elev: Math.round((Math.atan2(altM, Math.max(d, 1)) * 180) / Math.PI),
        }
      })
      .sort((a, b) => b.elev - a.elev || a.km - b.km)
      .slice(0, 8)
    return Response.json({ t: snap.t, lat: la, lon: lo, airport, planes }, { headers: cache })
  } catch (e) {
    console.warn("overhead:", String(e))
    return Response.json({ error: "Flight data is unavailable for a moment" }, { status: 502, headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/overhead/:lat/:lon" }
