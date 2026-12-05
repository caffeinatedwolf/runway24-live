// Print artwork: one airport's last 24 hours as a round "globe" of every flight path, on a transparent
// background, big enough for a t-shirt or poster. Same drawing as the airport cards (og-images.mjs).
//   node video/globe-print.mjs LHR [size=4000] [out.png]
import { writeFileSync } from "node:fs"
import { createCanvas } from "@napi-rs/canvas"
import { loadAirports } from "./lib.mjs"

const root = new URL("..", import.meta.url).pathname
const AIRPORTS = loadAirports(root)
const SITE = process.env.R24_SITE || "https://runway24.live"
const code = (process.argv[2] || "LHR").toUpperCase(), S = Number(process.argv[3] || 4000)
const out = process.argv[4] || `/tmp/${code.toLowerCase()}-globe-${S}.png`
const ap = AIRPORTS[code]
const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)
const idx = await getJson(`${SITE}/api/replay/${code}`)
const blobs = (await Promise.all((idx?.hours || []).slice(-Number(process.env.R24_HOURS || 24)).map((h) => getJson(`${SITE}/api/replay/${code}/${h}`)))).filter(Boolean)
const tracks = new Map()
for (const b of blobs) for (const [, rows] of b.frames) for (const r of rows) {
  if (!tracks.has(r[0])) tracks.set(r[0], [])
  tracks.get(r[0]).push([r[2], r[3], r[4]])
}
const R = ap.radiusNm || 15, cx = S / 2, cy = S / 2, pxPerNm = (S * 0.48) / R
const kLon = Math.cos((ap.lat * Math.PI) / 180)
const P = (lat, lon) => [cx + (lon - ap.lon) * 60 * kLon * pxPerNm, cy - (lat - ap.lat) * 60 * pxPerNm]
const k = S / 630 * 0.55 // line widths: the card's, scaled up a little less than the picture so detail stays fine
const flightsAll = [...tracks.values()].filter((p) => p.length >= 3).length
const boost = Math.min(3, Math.max(1, Math.sqrt(900 / Math.max(1, flightsAll))))

const cv = createCanvas(S, S), g = cv.getContext("2d")
g.save(); g.beginPath(); g.arc(cx, cy, R * pxPerNm, 0, Math.PI * 2); g.clip()
g.lineCap = "round"; g.lineJoin = "round"
let n = 0
for (const pts of tracks.values()) {
  if (pts.length < 3) continue
  n++
  for (let i = 1; i < pts.length; i++) {
    const [la0, lo0, a0] = pts[i - 1], [la1, lo1, a1] = pts[i]
    const low = 1 - Math.min(1, Math.min(a0 ?? 0, a1 ?? 0) / 12000)
    const [x0, y0] = P(la0, lo0), [x1, y1] = P(la1, lo1)
    if (Math.hypot(x1 - x0, y1 - y0) > S * 0.35) continue
    g.strokeStyle = `rgba(${Math.round(60 + 60 * low)},${Math.round(170 + 60 * low)},255,${Math.min(0.9, (0.12 + 0.42 * low) * boost).toFixed(2)})`
    g.lineWidth = (0.8 + 1.4 * low) * k // fine lines for print, whatever the traffic
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
  }
}
g.restore()
g.strokeStyle = "#ffffff"; g.lineWidth = 5 * k * 1.4; g.lineCap = "butt"
for (const rw of ap.runways || []) { const [x0, y0] = P(rw.a[0], rw.a[1]), [x1, y1] = P(rw.b[0], rw.b[1]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke() }
writeFileSync(out, await cv.encode("png"))
console.log(`${code}: ${n} flights, ${S}px -> ${out}`)
