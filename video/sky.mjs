// "Sky drawings": one aircraft's loops, drawn as light. Season 2 prototype (Dec 2026).
// usage: node video/sky.mjs DUMP.json HEX T0 T1 out.mp4 "Hook line" "Reveal line" "Small print"
//   (DUMP from: R24_DUMP=/tmp/X.json node video/render.mjs X last24 /dev/null)
import { readFileSync, writeFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"

const [, , dumpFile, hex, T0s, T1s, out, HOOK = "What is this plane doing?", REVEAL = "", SMALL = ""] = process.argv
const root = new URL("..", import.meta.url).pathname
const D = JSON.parse(readFileSync(dumpFile, "utf8")), ap = D.ap
GlobalFonts.registerFromPath(`${root}video/fonts/DMSans.ttf`, "DM Sans")
const logo = await loadImage(`${root}public/logo.png`)
const W = 1080, H = 1920, FPS = 30, SR = 44100
const TOTAL_S = 15, DRAW_S = 12, BPM = 112

// ---------- the path, smoothed (Catmull-Rom through the one-a-minute positions) ----------
const T0 = Number(T0s), T1 = Number(T1s)
const raw = D.tracks[hex].filter((p) => p[0] >= T0 && p[0] <= T1)
const cosL = Math.cos((ap.lat * Math.PI) / 180)
const nm = raw.map(([t, lat, lon, alt]) => ({ t, x: (lon - ap.lon) * cosL * 60, y: -(lat - ap.lat) * 60, alt }))
const pts = []
for (let i = 0; i < nm.length - 1; i++) {
  const p0 = nm[Math.max(0, i - 1)], p1 = nm[i], p2 = nm[i + 1], p3 = nm[Math.min(nm.length - 1, i + 2)]
  for (let k = 0; k < 12; k++) {
    const u = k / 12, u2 = u * u, u3 = u2 * u
    const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3)
    pts.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), t: p1.t + (p2.t - p1.t) * u, alt: p1.alt })
  }
}
pts.push(nm.at(-1))
// laps: cumulative turning / 360
let acc = 0
for (let i = 0; i < pts.length; i++) {
  if (i >= 2) {
    const h1 = Math.atan2(pts[i - 1].x - pts[i - 2].x, pts[i - 1].y - pts[i - 2].y), h2 = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    acc += ((h2 - h1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
  }
  pts[i].lap = Math.abs(acc) / (2 * Math.PI)
}
const LAPS = Math.floor(pts.at(-1).lap)
// fit to screen
const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
const [mnx, mxx, mny, mxy] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
const S = Math.min(900 / (mxx - mnx || 1), 860 / (mxy - mny || 1)), CX = W / 2, CY = 1000
const sp = pts.map((p) => ({ ...p, X: CX + (p.x - (mnx + mxx) / 2) * S, Y: CY + (p.y - (mny + mxy) / 2) * S }))
const m = D.meta[hex] || []
const type = m[0] || "", reg = m[1] || ""
const mins = Math.round((T1 - T0) / 60)
console.log(`${ap.code} ${hex} ${type} ${reg}: ${LAPS} laps in ${mins} min`)
const fill = (x) => x.replaceAll("{laps}", LAPS).replaceAll("{mins}", mins).replaceAll("{type}", type)

// ---------- music: our own upbeat pop loop (I–V–vi–IV in D), a chime on every finished lap ----------
const NS = TOTAL_S * SR, L = new Float32Array(NS), R = new Float32Array(NS)
const add = (i, v, pan = 0.5) => { if (i >= 0 && i < NS) { L[i] += v * (1 - pan) * 2; R[i] += v * pan * 2 } }
const beat = 60 / BPM, hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
const CHORDS = [[50, 54, 57], [57, 61, 64], [59, 62, 66], [55, 59, 62]] // D A Bm G
for (let b = 0; b * beat < TOTAL_S; b++) {
  const t0 = b * beat, i0 = Math.round(t0 * SR), bar = Math.floor(b / 4), ch = CHORDS[bar % 4]
  const fadeIn = Math.min(1, t0 / 0.8)
  for (let k = 0; k < SR * 0.3; k++) { const t = k / SR; add(i0 + k, Math.sin(2 * Math.PI * (48 + 90 * Math.exp(-t * 35)) * t) * Math.exp(-t * 11) * 0.5 * fadeIn) } // kick
  if (b % 2 === 1) for (let k = 0; k < SR * 0.18; k++) { const t = k / SR; add(i0 + k, (Math.random() * 2 - 1) * Math.exp(-t * 22) * 0.22 * fadeIn, 0.45) } // snare
  for (const off of [0, 0.5]) { const j0 = Math.round((t0 + off * beat) * SR); for (let k = 0; k < SR * 0.04; k++) add(j0 + k, (Math.random() * 2 - 1) * Math.exp(-k / SR * 90) * 0.07 * fadeIn, 0.62) } // hats
  // bass on every beat, chord stabs on the off-beats
  const bf = hz(ch[0] - 12); for (let k = 0; k < SR * beat * 0.9; k++) { const t = k / SR; add(i0 + k, Math.sin(2 * Math.PI * bf * t) * Math.exp(-t * 3) * 0.28 * fadeIn) }
  const j0 = Math.round((t0 + beat / 2) * SR)
  for (const n of ch) { const f = hz(n + 12); for (let k = 0; k < SR * 0.22; k++) { const t = k / SR; let s = 0; for (let h = 1; h <= 5; h++) s += Math.sin(2 * Math.PI * f * h * t) / h; add(j0 + k, s * Math.exp(-t * 10) * 0.045 * fadeIn, 0.35 + (n % 3) * 0.15) } }
}
// chimes as each lap completes on screen
const vAt = (p) => (p.t - T0) / (T1 - T0) * DRAW_S
for (let l = 1; l <= LAPS; l++) {
  const p = sp.find((q) => q.lap >= l); if (!p) continue
  const i0 = Math.round(vAt(p) * SR), f = hz(74 + [0, 2, 4, 7, 9, 12][l % 6])
  for (let k = 0; k < SR * 1.2; k++) { const t = k / SR; add(i0 + k, (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 3)) * Math.exp(-t * 2.5) * 0.18, 0.5) }
}
for (let i = NS - SR; i < NS; i++) { const g = (NS - i) / SR; L[i] *= g; R[i] *= g }
let peak = 0; for (let i = 0; i < NS; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
const wav = Buffer.alloc(44 + NS * 4)
wav.write("RIFF", 0); wav.writeUInt32LE(36 + NS * 4, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22)
wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(NS * 4, 40)
for (let i = 0; i < NS; i++) { wav.writeInt16LE(Math.round((L[i] / peak) * 0.9 * 32767), 44 + i * 4); wav.writeInt16LE(Math.round((R[i] / peak) * 0.9 * 32767), 46 + i * 4) }
const wavFile = out.replace(/\.mp4$/, ".wav"); writeFileSync(wavFile, wav)

// ---------- picture: light painting ----------
const lapCol = (lap) => `hsl(${(190 + lap * 38) % 360} 100% 62%)`
const cv = createCanvas(W, H), g = cv.getContext("2d")
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-", "-i", wavFile,
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] })
const frame = () => new Promise((res) => (ff.stdin.write(Buffer.from(g.getImageData(0, 0, W, H).data.buffer)) ? res() : ff.stdin.once("drain", res)))
const clock = (t) => new Intl.DateTimeFormat("en-US", { timeZone: ap.tz, hour: "numeric", minute: "2-digit" }).format(new Date(t * 1000)).toLowerCase().replace(" ", "")
const stars = Array.from({ length: 140 }, (_, i) => [((i * 7919) % 1000) / 1000 * W, ((i * 104729) % 1000) / 1000 * H, ((i * 31) % 10) / 10])

function draw(v) {
  const drawn = Math.min(1, v / DRAW_S), upto = Math.floor(drawn * (sp.length - 1))
  g.fillStyle = "#04030c"; g.fillRect(0, 0, W, H)
  for (const [x, y, b] of stars) { g.fillStyle = `rgba(255,255,255,${0.08 + b * 0.18})`; g.fillRect(x, y, 2, 2) }
  // the finished drawing, faint, from frame one (the payoff up front)
  g.globalAlpha = 0.13; g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.beginPath(); sp.forEach((p, i) => (i ? g.lineTo(p.X, p.Y) : g.moveTo(p.X, p.Y))); g.stroke(); g.globalAlpha = 1
  // the light pen, one colour per lap
  g.lineCap = "round"; g.lineJoin = "round"
  for (let i = 1; i <= upto; i++) {
    const p = sp[i], q = sp[i - 1], age = (upto - i) / sp.length
    g.strokeStyle = lapCol(Math.floor(p.lap)); g.lineWidth = 7; g.globalAlpha = Math.max(0.55, 1 - age * 1.5)
    g.shadowColor = g.strokeStyle; g.shadowBlur = i > upto - 25 ? 28 : 10
    g.beginPath(); g.moveTo(q.X, q.Y); g.lineTo(p.X, p.Y); g.stroke()
  }
  g.shadowBlur = 0; g.globalAlpha = 1
  const head = sp[upto]
  if (drawn < 1) { const r = 16 + 4 * Math.sin(v * 20); g.fillStyle = "#ffffff"; g.shadowColor = "#ffffff"; g.shadowBlur = 40; g.beginPath(); g.arc(head.X, head.Y, r, 0, 7); g.fill(); g.shadowBlur = 0 }
  // words
  g.textAlign = "center"; g.fillStyle = "#ffffff"; let hp = 84; do { g.font = `700 ${hp}px 'DM Sans'`; hp -= 4 } while (g.measureText(HOOK).width > W - 100 && hp > 40); g.fillText(HOOK, W / 2, 240)
  g.fillStyle = "#9fb0d0"; g.font = "500 38px 'DM Sans'"; g.fillText(`Near ${ap.name} Airport · ${type ? type + " · " : ""}${clock(T0)}`, W / 2, 305)
  const lap = Math.min(LAPS, Math.floor(head.lap))
  g.fillStyle = lapCol(lap); g.font = "700 120px 'DM Sans'"; g.fillText(drawn < 1 ? `LAP ${lap + 1}` : `${LAPS} LAPS`, W / 2, 1640)
  g.fillStyle = "#9fb0d0"; g.font = "500 36px 'DM Sans'"; g.fillText(`${clock(head.t)}${head.alt ? ` · ${Math.round(head.alt / 100) * 100} ft` : ""}`, W / 2, 1700)
  g.globalAlpha = 0.9; g.drawImage(logo, 60, H - 140, 356 * 0.75, 88 * 0.75); g.globalAlpha = 1
  g.textAlign = "right"; g.fillStyle = "#9fb0d0"; g.font = "500 30px 'DM Sans'"; g.fillText("runway24.live", W - 60, H - 88)
}
let first = null
for (let k = 0; k < DRAW_S * FPS; k++) { draw(k / FPS); if (!k) { first = createCanvas(W, H); first.getContext("2d").drawImage(cv, 0, 0) } await frame() }
const nEnd = (TOTAL_S - DRAW_S) * FPS
for (let k = 0; k < nEnd; k++) {
  draw(DRAW_S)
  g.fillStyle = "rgba(4,3,12,0.82)"; g.fillRect(0, 380, W, 300)
  g.textAlign = "center"; g.fillStyle = "#ffd84d"; g.font = "700 58px 'DM Sans'"; g.fillText(fill(REVEAL), W / 2, 470)
  g.fillStyle = "#ffffff"; g.font = "500 38px 'DM Sans'"; g.fillText(fill(SMALL), W / 2, 540)
  g.fillStyle = "#9fb0d0"; g.font = "500 36px 'DM Sans'"; g.fillText("Seen one like this? Comment below", W / 2, 610)
  const into = k - (nEnd - 15); if (into >= 0) { g.globalAlpha = (into + 1) / 15; g.drawImage(first, 0, 0); g.globalAlpha = 1 }
  await frame()
}
ff.stdin.end(); await new Promise((res) => ff.on("close", res))
console.log(`wrote ${out}`)
