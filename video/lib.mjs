// Shared helpers for the daily YouTube Short.
import { readFileSync } from "node:fs"
import vm from "node:vm"

export const W = 1080, H = 1920
export const TILE = 512 // MapLibre tile size

// The airport list (with runway thresholds) lives in public/app.js; read it from there so the two never drift apart.
export function loadAirports(root) {
  const src = readFileSync(`${root}/public/app.js`, "utf8")
  const start = src.indexOf("const AIRPORTS = {")
  const end = src.indexOf("\n  };", start)
  const list = vm.runInNewContext("(" + src.slice(start + "const AIRPORTS = ".length, end + 4).replace(/;\s*$/, "") + ")")
  // NZ airports carry no tz in the site's list (the site assumes NZ). Without this they ran on UTC:
  // wrong run times, wrong day and UTC clocks in the Short (fixed 4 Dec 2026).
  for (const ap of Object.values(list)) ap.tz ||= "Pacific/Auckland"
  return list
}

// The video shows about 14 nm either side of the airport.
export const HALF_WIDTH_NM = 14
export function zoomFor(ap) {
  const metresPerPx = (HALF_WIDTH_NM * 2 * 1852) / W
  return Math.log2((40075016.686 * Math.cos((ap.lat * Math.PI) / 180)) / (TILE * metresPerPx))
}

// Web Mercator: lat/lon -> pixel on the 1080x1920 frame, centred on the airport
export function projector(ap, zoom) {
  const world = TILE * 2 ** zoom
  const mx = (lon) => ((lon + 180) / 360) * world
  const my = (lat) => {
    const s = Math.sin((lat * Math.PI) / 180)
    return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world
  }
  const cx = mx(ap.lon), cy = my(ap.lat)
  return (lat, lon) => [W / 2 + mx(lon) - cx, H / 2 + my(lat) - cy]
}

export function localParts(t, tz) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(t * 1000))
  const g = (k) => p.find((x) => x.type === k).value
  return { day: `${g("year")}-${g("month")}-${g("day")}`, hour: Number(g("hour")), minute: Number(g("minute")) }
}

export function distNm(lat1, lon1, lat2, lon2) {
  const r = (d) => (d * Math.PI) / 180
  const dLat = r(lat2 - lat1), dLon = r(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * 3440.065 * Math.asin(Math.sqrt(a))
}
