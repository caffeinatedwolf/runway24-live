import type { Config } from "@netlify/functions"
import { approxRow } from "../lib/adsb.mts"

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
    const raw = await res.json()
    const t = Math.round(Number(raw.now ?? Date.now()) / 1000)
    // airborne and heard in the last minute; its position is often estimated, as it doesn't broadcast one
    const a = (raw.ac ?? []).find((x: any) => (x.flight ?? "").trim().toUpperCase() === "AF1" && approxRow(x))
    if (!a) return Response.json({ up: false, t }, { headers: cache })
    const [hex, cs, lat, lon, alt, gs, trk] = approxRow(a)!
    return Response.json({ up: true, t, hex, cs, lat, lon, alt, gs, trk, approx: a.lat == null }, { headers: cache })
  } catch (e) {
    console.warn("af1:", String(e))
    return Response.json({ up: false, error: true }, { status: 200, headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/af1" }
