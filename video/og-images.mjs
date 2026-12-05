// Link-preview pictures (1200x630) for each airport's share page, runway24.live/bne etc.
// Draws a real day of traffic from our recordings: every flight's trail, the runways and range rings,
// with the airport's name. Saved to public/og/<code>.png; scripts/share-pages.mjs uses it when it exists.
//
//   cd video && node og-images.mjs            (all airports)
//   cd video && node og-images.mjs BNE AKL    (just these)
//
// Re-run after adding an airport (once it has a day of recordings), then commit public/og.
import { mkdirSync, writeFileSync } from "node:fs"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"
import { loadAirports } from "./lib.mjs"

const root = new URL("..", import.meta.url).pathname
GlobalFonts.registerFromPath(`${root}video/fonts/DMSans.ttf`, "DM Sans")
const AIRPORTS = loadAirports(root)
const W = 1200, H = 630
const SITE = process.env.R24_SITE || "https://runway24.live"
const FULL = { LAX: "Los Angeles", SFO: "San Francisco", PMR: "Palmerston North", LHR: "Heathrow", AMS: "Schiphol", DFW: "Dallas/Fort Worth", JFK: "New York JFK" }
const codes = process.argv.slice(2).map((c) => c.toUpperCase())
const logo = await loadImage(`${root}public/logo.png`)
const OUT = process.env.R24_OG_OUT || `${root}public/og`
mkdirSync(OUT, { recursive: true })

const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)

for (const code of codes.length ? codes : Object.keys(AIRPORTS)) {
  const ap = AIRPORTS[code]
  if (!ap) { console.log(`${code}: unknown airport`); continue }
  const idx = await getJson(`${SITE}/api/replay/${code}`)
  const hours = (idx?.hours || []).slice(-24)
  const blobs = (await Promise.all(hours.map((h) => getJson(`${SITE}/api/replay/${code}/${h}`)))).filter(Boolean)

  // tracks: hex -> [[lat, lon, alt]]
  const tracks = new Map()
  for (const b of blobs) for (const [, rows] of b.frames) for (const r of rows) {
    if (!tracks.has(r[0])) tracks.set(r[0], [])
    tracks.get(r[0]).push([r[2], r[3], r[4]])
  }

  // the airport sits right of centre; the whole recorded circle fits the picture's height (Heathrow's 15 nm
  // circle is what makes its picture look like a planet), so every airport gets the same round "globe"
  const cx = W * 0.66, cy = H * 0.5
  const R = ap.radiusNm || 15
  const pxPerNm = H / (2 * R + 4)
  // quieter airports draw brighter, so a 150-flight day fills its circle like a 1,100-flight one
  const flightsAll = [...tracks.values()].filter((p) => p.length >= 3).length
  const boost = Math.min(3, Math.max(1, Math.sqrt(900 / Math.max(1, flightsAll))))
  const kLon = Math.cos((ap.lat * Math.PI) / 180)
  const P = (lat, lon) => [cx + (lon - ap.lon) * 60 * kLon * pxPerNm, cy - (lat - ap.lat) * 60 * pxPerNm]

  const cv = createCanvas(W, H), g = cv.getContext("2d")
  const bg = g.createRadialGradient(cx, cy, 40, cx, cy, W * 0.8)
  bg.addColorStop(0, "#0a2550"); bg.addColorStop(1, "#010c24")
  g.fillStyle = bg; g.fillRect(0, 0, W, H)

  // range rings every 5 nm
  g.strokeStyle = "rgba(0,229,245,0.14)"; g.lineWidth = 1.5
  for (let nm = 5; nm <= 40; nm += 5) { g.beginPath(); g.arc(cx, cy, nm * pxPerNm, 0, Math.PI * 2); g.stroke() }

  // trails: brighter and thicker near the ground, kept inside the recorded circle
  g.save(); g.beginPath(); g.arc(cx, cy, R * pxPerNm, 0, Math.PI * 2); g.clip()
  g.lineCap = "round"; g.lineJoin = "round"
  let flights = 0
  for (const pts of tracks.values()) {
    if (pts.length < 3) continue
    flights++
    for (let i = 1; i < pts.length; i++) {
      const [la0, lo0, a0] = pts[i - 1], [la1, lo1, a1] = pts[i]
      const alt = Math.min(a0 ?? 0, a1 ?? 0)
      const low = 1 - Math.min(1, alt / 12000)
      const [x0, y0] = P(la0, lo0), [x1, y1] = P(la1, lo1)
      if (Math.hypot(x1 - x0, y1 - y0) > 220) continue // a gap in the recording, not a real line
      g.strokeStyle = `rgba(${Math.round(60 + 60 * low)},${Math.round(170 + 60 * low)},255,${Math.min(0.9, (0.12 + 0.42 * low) * boost).toFixed(2)})`
      g.lineWidth = (1 + 1.6 * low) * Math.sqrt(boost)
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
    }
  }

  g.restore()

  // runways
  g.strokeStyle = "#ffffff"; g.lineWidth = 5
  for (const rw of ap.runways || []) {
    const [x0, y0] = P(rw.a[0], rw.a[1]), [x1, y1] = P(rw.b[0], rw.b[1])
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
  }

  // fade the left side for the words
  const fade = g.createLinearGradient(0, 0, W * 0.62, 0)
  fade.addColorStop(0, "rgba(1,12,36,0.96)"); fade.addColorStop(0.7, "rgba(1,12,36,0.75)"); fade.addColorStop(1, "rgba(1,12,36,0)")
  g.fillStyle = fade; g.fillRect(0, 0, W * 0.62, H)

  const lw = 300, lh = (logo.height / logo.width) * lw
  g.drawImage(logo, 64, 64, lw, lh)
  const name = FULL[code] ?? ap.name
  g.fillStyle = "#ffffff"
  let size = 84
  g.font = `700 ${size}px "DM Sans"`
  while (g.measureText(name).width > 560 && size > 50) g.font = `700 ${(size -= 4)}px "DM Sans"`
  g.fillText(name, 64, 300)
  g.font = `600 40px "DM Sans"`; g.fillStyle = "#00e5f5"
  g.fillText(`Airport · ${code}`, 66, 356)
  g.font = `500 30px "DM Sans"`; g.fillStyle = "rgba(255,255,255,0.85)"
  g.fillText("Every arrival and departure, live", 66, 450)
  g.fillText("+ a 24-hour replay", 66, 492)
  g.font = `500 22px "DM Sans"`; g.fillStyle = "rgba(255,255,255,0.5)"
  g.fillText("Free · no sign-up · built for plane spotters", 66, 566)

  writeFileSync(`${OUT}/${code.toLowerCase()}.png`, await cv.encode("png"))
  console.log(`${code}: ${flights} flights drawn -> ${OUT}/${code.toLowerCase()}.png`)
}
