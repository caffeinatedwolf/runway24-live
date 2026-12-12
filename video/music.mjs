// "This is what LAX sounds like": an airport's busiest hour as music. Season 2 prototype (Dec 2026).
// Every note is a real landing or take-off: its runway picks the note (each runway is a "string"), arrivals ring
// high like bells, departures pluck lower, heavy jets play an octave down and last longer.
// usage: R24_DUMP=/tmp/LAX.json node video/render.mjs LAX last24 /dev/null   (writes the day's movements)
//        node video/music.mjs /tmp/LAX.json video/out/LAX-music.mp4
import { readFileSync, writeFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"

const [, , dumpFile, out = "video/out/music.mp4"] = process.argv
const root = new URL("..", import.meta.url).pathname
const D = JSON.parse(readFileSync(dumpFile, "utf8"))
const ap = D.ap
GlobalFonts.registerFromPath(`${root}video/fonts/DMSans.ttf`, "DM Sans")
const logo = await loadImage(`${root}public/logo.png`)

// Options (for trying styles): R24_SOUND bell|piano|synth|chimes, R24_SCALE bright|moody|dramatic,
// R24_COLOURS classic|runways|season, R24_LENGTH total seconds (15 or 20)
const SOUND = process.env.R24_SOUND || "bell", SCALE = process.env.R24_SCALE || "bright", COLOURS = process.env.R24_COLOURS || "classic"
const W = 1080, H = 1920, FPS = 30
const TOTAL_S = Number(process.env.R24_LENGTH) || 20, OUTRO_S = TOTAL_S <= 15 ? 2 : 2.5, MUSIC_S = TOTAL_S - OUTRO_S, LOOP_S = 0.5
const SR = 44100
const TWILIGHT = { accent: "#c79bff", tint: "#5a2fc2", bg: "#0c0624", glow: "#9a5bff" } // the current season colour
const COL = COLOURS === "season"
  ? { bg: TWILIGHT.bg, arr: TWILIGHT.accent, dep: "#ff8fd0", text: "#f3ecff", muted: "#9c8fbf", string: "#3a2a6a", glow: "rgba(110,60,200,0.30)" }
  : { bg: "#03070f", arr: "#4fd8ff", dep: "#ffb347", text: "#eef4fb", muted: "#7f8fa8", string: "#2a4a6a", glow: "rgba(40,90,140,0.25)" }
const RW_COL = ["#4fd8ff", "#ff5fa2", "#9dff6a", "#ffb347", "#b78cff", "#ffe36b"] // "runways": each string its own colour
const noteCol = (n) => (COLOURS === "runways" ? RW_COL[n.rw % RW_COL.length] : n.kind === "arr" ? COL.arr : COL.dep)

// ---------- the busiest local hour ----------
const hourOf = (t) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: ap.tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(t * 1000)))
const counts = new Map()
for (const e of D.events) { const h0 = Math.floor(e.t / 60) * 60 - Number(new Intl.DateTimeFormat("en-GB", { timeZone: ap.tz, minute: "2-digit" }).format(new Date(e.t * 1000))) * 60; counts.set(h0, (counts.get(h0) || 0) + 1) }
const [H0, N] = [...counts].sort((a, b) => b[1] - a[1])[0]
const H1 = H0 + 3600
const evs = D.events.filter((e) => e.t >= H0 && e.t < H1)
const hourName = (h) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`
const hLocal = hourOf(H0 + 60)
console.log(`${ap.code} busiest hour ${hourName(hLocal)}: ${evs.length} movements`)

// ---------- geometry: runways fill the middle of the screen ----------
const cosL = Math.cos((ap.lat * Math.PI) / 180)
const rwMid = ap.runways.flatMap((r) => [r.a, r.b]).reduce((s, p) => [s[0] + p[0] / (ap.runways.length * 2), s[1] + p[1] / (ap.runways.length * 2)], [0, 0])
const S = 300 // px per nautical mile
const CY = 880
const P = (lat, lon) => [W / 2 + (lon - rwMid[1]) * cosL * 60 * S, CY - (lat - rwMid[0]) * 60 * S]
const runways = ap.runways.map((r, i) => ({ ...r, i, A: P(...r.a), B: P(...r.b) }))

// which runway a movement used: where the track was lowest near the field around that moment
const segDist = (p, a, b) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return [Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy), u] }
const HEAVY = /^(A38|A35|A34|A33|B74|B77|B78|B76|MD11|A30|C17|C5|AN12|A124)/
for (const e of evs) {
  const pts = (D.tracks[e.hex] || []).filter((p) => Math.abs(p[0] - e.t) < 240 && (p[3] == null || p[3] < 800))
  const at = pts.length ? pts.reduce((a, b) => ((a[3] ?? 0) < (b[3] ?? 0) ? a : b)) : [e.t, e.lat, e.lon, 0]
  const xy = P(at[1], at[2])
  let best = null
  for (const r of runways) { const [d, u] = segDist(xy, r.A, r.B); if (!best || d < best.d) best = { d, u, r } }
  e.rw = best.r.i; e.u = best.u
  e.heavy = HEAVY.test(e.type || "")
}

// ---------- music: 16th-note grid, D major pentatonic ----------
const SCALES = { bright: [0, 2, 4, 7, 9], moody: [0, 3, 5, 7, 10], dramatic: [0, 1, 5, 7, 8] } // D major pent · D minor pent · D Phrygian-ish
const BPM = { bright: 100, moody: 84, dramatic: 112 }[SCALE], STEP = 60 / BPM / 4
const PENTA = SCALES[SCALE], OCT_SHIFT = SCALE === "bright" ? 0 : -0.5 // moody and dramatic sit a little lower
const noteFreq = (deg, oct) => 146.83 * 2 ** (oct + OCT_SHIFT * 0 + (PENTA[((deg % 5) + 5) % 5] + 12 * Math.floor(deg / 5)) / 12) * (SCALE === "bright" ? 1 : 0.75)
const RW_DEG = [0, 2, 3, 4, 1, 5] // each runway its own chord tone
const hash = (s) => [...(s || "x")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const notes = evs.map((e) => {
  const v = ((e.t - H0) / 3600) * MUSIC_S
  const q = Math.round(v / STEP) * STEP
  const deg = RW_DEG[e.rw % RW_DEG.length] + (hash(e.cs.slice(0, 3)) % 3) // the airline nudges the melody
  const oct = e.kind === "arr" ? 1 : 0
  const ring = SOUND === "chimes" ? 1.6 : SOUND === "synth" ? 0.8 : 1
  return { ...e, v: q, f: noteFreq(deg, oct - (e.heavy ? 1 : 0)), dur: (e.heavy ? 2.6 : e.kind === "arr" ? 1.6 : 0.9) * ring }
})

// ---------- audio ----------
const NS = Math.round(TOTAL_S * SR), L = new Float32Array(NS), R = new Float32Array(NS)
const add = (i, l, r) => { if (i >= 0 && i < NS) { L[i] += l; R[i] += r } }
for (const n of notes) {
  const i0 = Math.round(n.v * SR), len = Math.round(n.dur * SR), pan = 0.5 + (n.rw / Math.max(1, runways.length - 1) - 0.5) * 0.6
  const amp = (n.heavy ? 0.22 : 0.15) * (n.kind === "arr" ? 1 : 0.9)
  for (let k = 0; k < len; k++) {
    const t = k / SR, env = Math.min(1, t / 0.004) * Math.exp(-t / (n.dur * 0.35))
    const ph = 2 * Math.PI * n.f * t
    let s
    if (SOUND === "piano") { // hammered string: bright attack, harmonics fade fast, slight stretch
      s = 0; for (let h = 1; h <= 7; h++) s += Math.sin(ph * h * (1 + 0.0004 * h * h)) * Math.exp(-t * (1.2 + h * 1.6)) / h
      s *= n.kind === "arr" ? 1 : 0.8
    } else if (SOUND === "synth") { // two detuned saws, closing filter
      s = 0; for (let h = 1; h <= 9; h++) { const f = Math.exp(-t * h * (n.kind === "arr" ? 0.9 : 2.2)); s += (Math.sin(ph * h) + Math.sin(ph * h * 1.006)) * f / h }
      s *= 0.6
    } else if (SOUND === "chimes") { // tubular bell partials, long ring
      s = Math.sin(ph) + 0.5 * Math.sin(ph * 2.76) * Math.exp(-t * 1.5) + 0.3 * Math.sin(ph * 5.4) * Math.exp(-t * 3) + 0.15 * Math.sin(ph * 8.93) * Math.exp(-t * 5)
      s *= n.kind === "arr" ? 1 : 0.75
    } else s = n.kind === "arr"
      ? Math.sin(ph) + 0.35 * Math.sin(2.01 * ph) * Math.exp(-t * 3) + 0.12 * Math.sin(3.98 * ph) * Math.exp(-t * 6) // bell
      : Math.sin(ph) + 0.5 * Math.sin(ph * 2) * Math.exp(-t * 8) + 0.25 * Math.sin(ph * 3) * Math.exp(-t * 12) // pluck
    add(i0 + k, s * env * amp * (1 - pan) * 2, s * env * amp * pan * 2)
  }
}
// soft pad (D + A) and a heartbeat on every beat that swells with traffic
for (let i = 0; i < NS; i++) {
  const t = i / SR, fade = Math.min(1, t / 1.5, (TOTAL_S - t) / 1.5)
  const third = SCALE === "bright" ? 0 : SCALE === "moody" ? 87.31 : 77.78 // F (minor) or Eb (dark)
  const p = (Math.sin(2 * Math.PI * 73.42 * t) + 0.7 * Math.sin(2 * Math.PI * 110 * t + Math.sin(t * 0.7)) + 0.4 * Math.sin(2 * Math.PI * 146.83 * t)
    + (third ? 0.5 * Math.sin(2 * Math.PI * third * t) : 0) + (SCALE === "dramatic" ? 0.9 * Math.sin(2 * Math.PI * 36.71 * t) : 0)) * 0.035 * fade
  L[i] += p; R[i] += p
}
const density = (v) => notes.filter((n) => Math.abs(n.v - v) < 1.2).length
for (let b = 0; b * (60 / BPM) < MUSIC_S; b++) {
  const v = b * (60 / BPM), i0 = Math.round(v * SR), g = Math.min(SCALE === "dramatic" ? 0.45 : 0.32, (SCALE === "dramatic" ? 0.12 : 0.06) + density(v) * 0.025) * (SCALE === "moody" && b % 2 ? 0.4 : 1)
  for (let k = 0; k < SR * 0.25; k++) { const t = k / SR; const s = Math.sin(2 * Math.PI * (45 + 70 * Math.exp(-t * 30)) * t) * Math.exp(-t * 14) * g; add(i0 + k, s, s) }
}
// a little room: three feedback delays
for (const [d, fb] of [[0.137, 0.35], [0.211, 0.3], [0.293, 0.25]]) {
  const n = Math.round(d * SR)
  for (let i = n; i < NS; i++) { L[i] += L[i - n] * fb * 0.5; R[i] += R[i - n - 7 < 0 ? 0 : i - n - 7] * fb * 0.5 }
}
let peak = 0; for (let i = 0; i < NS; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
const wav = Buffer.alloc(44 + NS * 4)
wav.write("RIFF", 0); wav.writeUInt32LE(36 + NS * 4, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22)
wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(NS * 4, 40)
for (let i = 0; i < NS; i++) { wav.writeInt16LE(Math.round((L[i] / peak) * 0.9 * 32767), 44 + i * 4); wav.writeInt16LE(Math.round((R[i] / peak) * 0.9 * 32767), 46 + i * 4) }
const wavFile = out.replace(/\.mp4$/, ".wav")
writeFileSync(wavFile, wav)

// ---------- picture ----------
const posAt = (pts, t) => {
  for (let i = 1; i < pts.length; i++) if (pts[i][0] >= t) {
    const a = pts[i - 1], b = pts[i]; if (b[0] - a[0] > 180 || t < a[0]) return null
    const u = (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
  }
  return null
}
const near = Object.entries(D.tracks).filter(([, pts]) => pts.some((p) => p[0] >= H0 - 300 && p[0] <= H1 + 300))
const cv = createCanvas(W, H), g = cv.getContext("2d")
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-", "-i", wavFile,
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] })
const frame = () => new Promise((res) => (ff.stdin.write(Buffer.from(g.getImageData(0, 0, W, H).data.buffer)) ? res() : ff.stdin.once("drain", res)))
const ROLL_Y = 1430, ROLL_H = 300, PLAYX = 220, PX_PER_S = 260
const laneY = (rw) => ROLL_Y + 30 + (rw + 0.5) * ((ROLL_H - 60) / runways.length)
const clock = (t) => new Intl.DateTimeFormat("en-US", { timeZone: ap.tz, hour: "numeric", minute: "2-digit" }).format(new Date(t * 1000)).toLowerCase().replace(" ", "")

function drawMusic(v) {
  const t = H0 + (v / MUSIC_S) * 3600
  g.fillStyle = COL.bg; g.fillRect(0, 0, W, H)
  // faint glow behind the strings
  const gr = g.createRadialGradient(W / 2, CY, 50, W / 2, CY, 700); gr.addColorStop(0, COL.glow); gr.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = gr; g.fillRect(0, 0, W, H)
  // aircraft: short light trails
  for (const [, pts] of near) {
    g.beginPath(); let started = false
    for (let k = 0; k <= 8; k++) { const p = posAt(pts, t - k * 6); if (!p) break; const [x, y] = P(...p); if (!started) { g.moveTo(x, y); started = true } else g.lineTo(x, y) }
    if (!started) continue
    g.strokeStyle = "rgba(170,200,235,0.35)"; g.lineWidth = 2.5; g.stroke()
    const p = posAt(pts, t); if (p) { const [x, y] = P(...p); g.fillStyle = "rgba(230,240,255,0.9)"; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill() }
  }
  // the strings, plucked by each note
  for (const r of runways) {
    const hits = notes.filter((n) => n.rw === r.i && v >= n.v && v - n.v < 1.4)
    const [dx, dy] = [r.B[0] - r.A[0], r.B[1] - r.A[1]], len = Math.hypot(dx, dy), [nx, ny] = [-dy / len, dx / len]
    g.beginPath()
    for (let k = 0; k <= 80; k++) {
      const u = k / 80; let off = 0
      for (const n of hits) { const age = v - n.v; off += Math.sin(Math.PI * u) * Math.cos(age * 40) * Math.exp(-age * 3.2) * (n.heavy ? 26 : 14) }
      const x = r.A[0] + dx * u + nx * off, y = r.A[1] + dy * u + ny * off; k ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    const lit = hits.length ? Math.max(...hits.map((n) => Math.exp(-(v - n.v) * 2))) : 0
    const own = COLOURS === "runways" ? RW_COL[r.i % RW_COL.length] : null
    g.strokeStyle = lit > 0.05 ? (own || `rgba(255,255,255,${0.35 + 0.65 * lit})`) : own ? own + "55" : COL.string
    g.globalAlpha = own && lit > 0.05 ? 0.5 + 0.5 * lit : 1
    g.lineWidth = 5 + lit * 5; g.shadowColor = own || (hits.at(-1)?.kind === "dep" ? COL.dep : COL.arr); g.shadowBlur = 30 * lit; g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1
    g.fillStyle = COL.muted; g.font = "500 22px 'DM Sans'"; g.textAlign = "center"
    g.fillText(r.ends[0], r.A[0] - nx * 26 - dx / len * 30, r.A[1] - ny * 26 - dy / len * 30 + 8)
  }
  // a ring where each plane touched down or lifted off, with its type
  for (const n of notes) {
    const age = v - n.v; if (age < 0 || age > 1.2) continue
    const r = runways[n.rw], x = r.A[0] + (r.B[0] - r.A[0]) * n.u, y = r.A[1] + (r.B[1] - r.A[1]) * n.u
    const col = noteCol(n)
    g.strokeStyle = col; g.globalAlpha = 1 - age / 1.2; g.lineWidth = n.heavy ? 6 : 4
    g.setLineDash(COLOURS === "runways" && n.kind === "dep" ? [14, 10] : [])
    g.beginPath(); g.arc(x, y, 10 + age * (n.heavy ? 160 : 90), 0, 7); g.stroke()
    g.setLineDash([])
    if (age < 0.8 && n.type) { g.fillStyle = col; g.font = `700 ${n.heavy ? 38 : 28}px 'DM Sans'`; g.textAlign = "center"; g.fillText(n.type, x, y - 40 - age * 40) }
    g.globalAlpha = 1
  }
  // the score: notes scroll towards the playhead, so you can see what's coming
  g.fillStyle = "rgba(255,255,255,0.03)"; g.fillRect(40, ROLL_Y, W - 80, ROLL_H)
  for (const r of runways) { g.strokeStyle = "rgba(255,255,255,0.06)"; g.lineWidth = 1; g.beginPath(); g.moveTo(40, laneY(r.i)); g.lineTo(W - 40, laneY(r.i)); g.stroke() }
  for (const n of notes) {
    const x = PLAYX + (n.v - v) * PX_PER_S; if (x < 40 || x > W - 40) continue
    const w = Math.max(10, n.dur * 40), played = n.v <= v
    g.fillStyle = noteCol(n); g.globalAlpha = played ? 0.35 : (COLOURS === "runways" && n.kind === "dep" ? 0.6 : 0.95)
    g.beginPath(); g.roundRect(x, laneY(n.rw) - (n.heavy ? 14 : 9), Math.min(w, W - 40 - x), n.heavy ? 28 : 18, 6); g.fill(); g.globalAlpha = 1
  }
  g.fillStyle = "#ffffff"; g.fillRect(PLAYX - 2, ROLL_Y + 10, 4, ROLL_H - 20)
  // words
  const played = notes.filter((n) => n.v <= v).length
  g.textAlign = "left"; g.fillStyle = COL.muted; g.font = "500 44px 'DM Sans'"; g.fillText("This is what", 60, 190)
  g.fillStyle = COL.text; g.font = "700 104px 'DM Sans'"; g.fillText(`${ap.code} sounds like`, 60, 300)
  g.fillStyle = COL.arr; g.font = "600 36px 'DM Sans'"; g.fillText("Every note is a real plane", 60, 365)
  g.fillStyle = COL.muted; g.font = "500 32px 'DM Sans'"; g.fillText(`${ap.name}'s busiest hour, ${clock(H0 + 60).replace(/:\d\d/, "")}–${clock(H1 + 60).replace(/:\d\d/, "")}`, 60, 415)
  g.textAlign = "right"; g.fillStyle = COL.text; g.font = "700 64px 'DM Sans'"; g.fillText(clock(t), W - 60, 1300)
  g.fillStyle = COL.muted; g.font = "500 30px 'DM Sans'"; g.fillText(`plane ${Math.max(1, played)} of ${notes.length}`, W - 60, 1345)
  g.textAlign = "left"
  const [w1, w2] = { piano: ["high piano", "low piano"], synth: ["long synth", "short synth"], chimes: ["chime", "soft chime"], bell: ["bell", "pluck"] }[SOUND]
  if (COLOURS === "runways") {
    g.fillStyle = COL.muted; g.font = "500 30px 'DM Sans'"; g.fillText(`each runway its own note · ring = landing`, 60, 1300); g.fillText(`dashed ring = take-off`, 60, 1345)
  } else {
    g.fillStyle = COL.arr; g.beginPath(); g.arc(70, 1300 - 12, 10, 0, 7); g.fill(); g.fillStyle = COL.muted; g.font = "500 30px 'DM Sans'"; g.fillText(`landing · ${w1}`, 92, 1300)
    g.fillStyle = COL.dep; g.beginPath(); g.arc(70, 1345 - 12, 10, 0, 7); g.fill(); g.fillStyle = COL.muted; g.fillText(`take-off · ${w2}`, 92, 1345)
  }
  g.globalAlpha = 0.9; g.drawImage(logo, 60, H - 140, 356 * 0.75, 88 * 0.75); g.globalAlpha = 1
  g.textAlign = "right"; g.fillStyle = COL.muted; g.font = "500 30px 'DM Sans'"; g.fillText("runway24.live", W - 60, H - 88)
}
const first = createCanvas(W, H)
for (let k = 0; k < Math.round(MUSIC_S * FPS); k++) {
  drawMusic(k / FPS)
  if (k === 0) first.getContext("2d").drawImage(cv, 0, 0)
  await frame()
}
const nOut = Math.round(OUTRO_S * FPS), nLoop = Math.round(LOOP_S * FPS)
for (let k = 0; k < nOut; k++) {
  drawMusic(MUSIC_S - 0.01)
  g.fillStyle = COL.bg + "d0"; g.fillRect(0, 560, W, 620)
  g.textAlign = "center"; g.fillStyle = COL.text; g.font = "700 76px 'DM Sans'"; g.fillText(`${notes.length} planes. One hour.`, W / 2, 760)
  g.fillStyle = COL.arr; g.font = "600 48px 'DM Sans'"; g.fillText("What does your airport sound like?", W / 2, 860)
  g.fillStyle = COL.muted; g.font = "500 40px 'DM Sans'"; g.fillText("Comment below · runway24.live", W / 2, 940)
  const into = k - (nOut - nLoop); if (into >= 0) { g.globalAlpha = (into + 1) / nLoop; g.drawImage(first, 0, 0); g.globalAlpha = 1 }
  await frame()
}
ff.stdin.end()
await new Promise((res) => ff.on("close", res))
console.log(`wrote ${out}: ${notes.length} notes, ${TOTAL_S}s`)
