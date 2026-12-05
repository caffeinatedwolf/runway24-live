import type { Config } from "@netlify/functions"
import { compact } from "../lib/adsb.mts"

// Air Force One watch: /api/af1 -> is anything flying with the callsign AF1 right now?
// "Air Force One" is the callsign of whichever US Air Force aircraft the President is aboard, so we watch
// the callsign, not particular airframes. Positions are often multilateration (worked out by receivers),
// as on every public tracker. Cached for a minute at the CDN: one adsb.lol request a minute however many look.
const UA = { "user-agent": "runway24-live (info@runway24.live)" }

export default async () => {
  const cache = { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=60, stale-while-revalidate=60" }
  try {
    const res = await fetch("https://api.adsb.lol/v2/callsign/AF1", { headers: UA, signal: AbortSignal.timeout(6000) })
    if (!res.ok) throw new Error(`adsb.lol ${res.status}`)
    const snap = compact(await res.json())
    const row = snap.rows.find((r) => r[1].trim().toUpperCase() === "AF1" && r[4] != null) // airborne only
    if (!row) return Response.json({ up: false, t: snap.t }, { headers: cache })
    const [hex, cs, lat, lon, alt, gs, trk] = row
    return Response.json({ up: true, t: snap.t, hex, cs, lat, lon, alt, gs, trk }, { headers: cache })
  } catch (e) {
    console.warn("af1:", String(e))
    return Response.json({ up: false, error: true }, { status: 200, headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/af1" }
