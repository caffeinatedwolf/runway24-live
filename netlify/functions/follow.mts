import type { Config } from "@netlify/functions"
import { compact, approxRow, approxKind } from "../lib/adsb.mts"

// Follow this flight: /api/follow/7c6b2d -> where one aircraft is now, anywhere in the world.
// adsb.lol's by-hex lookup, cached at the CDN for a few seconds so everyone following the same flight
// shares one request. Aircraft that have asked not to be tracked (PIA / LADD) are dropped by compact().

const UA = { "user-agent": "runway24-live (info@runway24.live)" }

export default async (req: Request) => {
  const url = new URL(req.url)
  if (url.search) return new Response("No query parameters", { status: 400 })
  const hex = url.pathname.split("/").pop()!.toLowerCase()
  if (!/^[0-9a-f]{6}$/.test(hex)) return new Response("Bad aircraft id", { status: 400 })
  const cache = { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=8, stale-while-revalidate=10" }
  try {
    const res = await fetch(`https://api.adsb.lol/v2/hex/${hex}`, { headers: UA, signal: AbortSignal.timeout(6000) })
    if (!res.ok) throw new Error(`adsb.lol ${res.status}`)
    const raw = await res.json()
    const snap = compact(raw)
    const row = snap.rows.find((r) => r[0] === hex)
    if (row) return Response.json({ t: snap.t, found: true, row, meta: snap.meta[hex] }, { headers: cache })
    // no fresh position: still heard? then an estimated one (Air Force One and other military jets)
    const a = (raw.ac ?? []).find((x: any) => x.hex === hex)
    const approx = approxRow(a)
    if (!approx) return Response.json({ t: snap.t, found: false }, { headers: cache })
    return Response.json({ t: snap.t, found: true, approx: approxKind(a), row: approx, meta: [a.t ?? "", a.r ?? "", a.category ?? "", (a.dbFlags ?? 0) & 1] }, { headers: cache })
  } catch (e) {
    console.warn(`follow ${hex}:`, String(e))
    return Response.json({ error: "Flight data is unavailable for a moment" }, { status: 502, headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/follow/:hex" }
