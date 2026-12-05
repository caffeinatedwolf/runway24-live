import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { approxRow, approxKind } from "../lib/adsb.mts"

// Air Force One watch: /api/af1 -> is Air Force One flying right now?
// "Air Force One" is the callsign of whichever US Air Force aircraft the President is aboard, so we watch
// the callsign. The jet doesn't broadcast its own GPS position and its callsign only comes through now and
// then, so once we've seen an aircraft as AF1 we remember it for 6 hours and keep following it by its
// transponder id while it's still airborne. Cached for a minute at the CDN.
const UA = { "user-agent": "runway24-live (info@runway24.live)" }
const REMEMBER_S = 6 * 3600
// seen as AF1 on adsb.lol at 16:15 NZT on 5 Dec 2026, before this watch went live (expires with REMEMBER_S)
const SEED = { hex: "af83f3", t: 1796439313 }
const get = async (path: string) => {
  const res = await fetch(`https://api.adsb.lol/v2/${path}`, { headers: UA, signal: AbortSignal.timeout(6000) })
  if (!res.ok) throw new Error(`adsb.lol ${res.status}`)
  return res.json()
}

export default async () => {
  const cache = { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=60, stale-while-revalidate=60" }
  const store = getStore("af1")
  try {
    const now = Math.round(Date.now() / 1000)
    let a = ((await get("callsign/AF1")).ac ?? []).find((x: any) => approxRow(x))
    if (a) await store.setJSON("last", { hex: a.hex, t: now })
    else {
      const last = ((await store.get("last", { type: "json" })) as { hex: string; t: number } | null) ?? SEED
      if (last && now - last.t < REMEMBER_S) a = ((await get(`hex/${last.hex}`)).ac ?? []).find((x: any) => approxRow(x))
    }
    if (!a) return Response.json({ up: false, t: now }, { headers: cache })
    const [hex, , lat, lon, alt, gs, trk] = approxRow(a)!
    return Response.json({ up: true, t: now, hex, cs: "AF1", reg: a.r || null, lat, lon, alt, gs, trk, approx: a.lat == null ? approxKind(a) : false }, { headers: cache })
  } catch (e) {
    console.warn("af1:", String(e))
    return Response.json({ up: false, error: true }, { headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/af1" }
