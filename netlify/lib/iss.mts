import { getStore } from "@netlify/blobs"
import * as sat from "satellite.js"

// Server-side check for the Space Station badge: is the ISS visibly passing over this airport right now?
// Same rules as the live map's card (public/iss.js): at least 10° up, sky dark (sun below -6°), station in sunlight.
// Orbit lines from CelesTrak, kept in Blobs for 6 hours.

const rad = Math.PI / 180, RE = 6371

export async function getTle(): Promise<[string, string]> {
  const s = getStore({ name: "iss" })
  const have = (await s.get("tle", { type: "json" })) as { tle: [string, string]; at: number } | null
  if (have && Date.now() - have.at < 6 * 3600e3) return have.tle
  try {
    const res = await fetch("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE", {
      headers: { "user-agent": "runway24-live (info@runway24.live)" }, signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`celestrak ${res.status}`)
    const lines = (await res.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    const i = lines.findIndex((l) => l.startsWith("1 25544"))
    if (i < 0 || !lines[i + 1]?.startsWith("2 25544")) throw new Error("no ISS lines")
    const tle: [string, string] = [lines[i], lines[i + 1]]
    await s.setJSON("tle", { tle, at: Date.now() })
    return tle
  } catch (e) {
    if (have) return have.tle // a day-old orbit is still good to a few seconds
    throw e
  }
}

function sunEl(date: Date, lat: number, lon: number) {
  const d = date.valueOf() / 864e5 - 10957.5, e = rad * 23.4397
  const M = rad * (357.5291 + 0.98560028 * d)
  const L = M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad * 102.9372 + Math.PI
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L))
  const H = rad * (280.16 + 360.9856235 * d) + rad * lon - ra, phi = rad * lat
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / rad
}
function sunlit(p: { x: number; y: number; z: number }, date: Date) {
  const d = date.valueOf() / 864e5 - 10957.5, g = rad * (357.529 + 0.98560028 * d), q = 280.459 + 0.98564736 * d
  const L = rad * (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)), e = rad * (23.439 - 0.00000036 * d)
  const s = [Math.cos(L), Math.cos(e) * Math.sin(L), Math.sin(e) * Math.sin(L)]
  const dot = p.x * s[0] + p.y * s[1] + p.z * s[2]
  if (dot > 0) return true
  return Math.sqrt(Math.max(0, p.x * p.x + p.y * p.y + p.z * p.z - dot * dot)) > RE
}

// true if a visible pass is happening at this airport now (or ended in the last 3 minutes, for slow tappers)
export async function visiblePassNow(ap: { lat: number; lon: number; elev?: number }, now = new Date()) {
  const rec = sat.twoline2satrec(...(await getTle()))
  const obs = { latitude: ap.lat * rad, longitude: ap.lon * rad, height: (ap.elev || 0) * 0.0003048 }
  for (let t = now.getTime(); t >= now.getTime() - 3 * 60e3; t -= 20e3) {
    const d = new Date(t), pv = sat.propagate(rec, d)
    if (!pv.position || typeof pv.position === "boolean") continue
    const gmst = sat.gstime(d)
    const el = sat.ecfToLookAngles(obs, sat.eciToEcf(pv.position, gmst)).elevation / rad
    if (el >= 10 && sunEl(d, ap.lat, ap.lon) < -6 && sunlit(pv.position, d)) return true
  }
  return false
}
