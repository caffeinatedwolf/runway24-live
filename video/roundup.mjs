// Weekly round-up Short: the smaller airports, one after another, in 38 seconds. Each shows its last 24 hours
// (works whatever time GitHub starts the job; a full local day would need the run inside a narrow window).
// Smaller airports left the daily rotation on 8 Dec 2026 (bigger airports get far more views); they share
// this one Short a week instead. Plus each airport's week's total.
//
// usage: node video/roundup.mjs [out.mp4]      (default video/out/ROUNDUP.mp4)
// Writes out.mp4 and out.json (title, description) for upload.mjs, like render.mjs.
import { spawnSync, spawn } from "node:child_process"
import { readFileSync, writeFileSync, unlinkSync, existsSync } from "node:fs"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"
import { makeSoundtrack } from "./sound.mjs"
import { W, H } from "./lib.mjs"

// smallest first by flights a day (week to 7 Dec 2026: PMR 44, BUR 83, WLG 184, CHC 207); shown busiest first
export const ROUNDUP = ["WLG", "CHC", "PMR", "BUR"]
const root = new URL("..", import.meta.url).pathname
const BASE = process.env.R24_BASE || "https://runway24.live"
const out = process.argv[2] || `${root}video/out/ROUNDUP.mp4`
const dir = out.replace(/\/[^/]+$/, "")
const FPS = 30, TOTAL_S = 38, HOOK_S = 1.6, OUTRO_S = 3.6, LOOP_S = 0.5

GlobalFonts.registerFromPath(`${root}video/fonts/DMSans.ttf`, "DM Sans")
const logo = await loadImage(`${root}public/logo.png`)
const run = (cmd, args, env = {}) => { const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }); return r.status === 0 }
const ffmpeg = (args) => { if (!run("ffmpeg", ["-y", "-loglevel", "error", ...args])) throw new Error("ffmpeg failed: " + args.join(" ")) }

// ---------- segments ----------
const SEG_S = Math.round(((TOTAL_S - HOOK_S - OUTRO_S) / ROUNDUP.length) * FPS) / FPS
const segs = []
for (const code of ROUNDUP) {
  const mp4 = `${dir}/RU-${code}.mp4`
  const ok = run("node", [`${root}video/backdrop.mjs`, code, `${dir}/${code}-map.png`]) &&
    run("node", ["--expose-gc", `${root}video/render.mjs`, code, "last24", mp4], { R24_SEGMENT_S: String(SEG_S), R24_SPECIAL: "none" })
  if (!ok) { console.warn(`round-up: skipping ${code}`); continue }
  const info = JSON.parse(readFileSync(mp4.replace(/\.mp4$/, ".json"), "utf8"))
  // the week: the last 7 complete days we recorded
  let week = null, perDay = null
  try {
    const { days } = await fetch(`${BASE}/api/history/${code}`).then((r) => r.json())
    const full = days.filter((d) => d.hours >= 20).slice(-7)
    const sum = full.reduce((n, d) => n + d.arrivals + d.departures, 0)
    if (full.length >= 7) week = sum // a full week; newer airports show a daily average until they have one
    else if (full.length) perDay = Math.round(sum / full.length)
  } catch {}
  segs.push({ code, mp4, info, week, perDay, flights: info.arrivals + info.departures })
}
if (segs.length < 2) throw new Error("round-up needs at least 2 airports")
const TH = segs[0].info.theme
const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`
const C = { text: "#eef4fb", muted: "#8a9bb5", cyan: TH.accent, gold: "#ffd84d" }
const g0 = createCanvas(W, H).getContext("2d")
function fit(g, text, weight, px, maxW) { g.font = `${weight} ${px}px 'DM Sans'`; while (g.measureText(text).width > maxW && px > 26) { px -= 4; g.font = `${weight} ${px}px 'DM Sans'` } return px }
const frameAt = async (mp4, t) => { const png = `${dir}/ru-frame.png`; ffmpeg(["-ss", String(t), "-i", mp4, "-frames:v", "1", png]); return loadImage(png) }

// ---------- cold open: the busiest airport's map, headline on top ----------
const hook = createCanvas(W, H), hg = hook.getContext("2d")
const busiestSeg = segs.reduce((a, b) => (b.flights > a.flights ? b : a))
hg.drawImage(await frameAt(busiestSeg.mp4, SEG_S * 0.5), 0, 0)
hg.fillStyle = TH.bg; hg.fillRect(0, 0, W, 560)
let gr = hg.createLinearGradient(0, 560, 0, 800); gr.addColorStop(0, TH.bg); gr.addColorStop(1, hexA(TH.bg, 0)); hg.fillStyle = gr; hg.fillRect(0, 560, W, 240)
hg.fillStyle = TH.bg; hg.fillRect(0, H - 470, W, 470)
hg.textAlign = "center"
hg.font = "700 34px 'DM Sans'"; const badge = "WEEKLY ROUND-UP"; const bw = hg.measureText(badge).width + 48
hg.fillStyle = C.gold; hg.fillRect(W / 2 - bw / 2, 96, bw, 58); hg.fillStyle = "#1a1300"; hg.fillText(badge, W / 2, 137)
hg.fillStyle = C.cyan; hg.font = `700 ${fit(hg, `${segs.length} airports`, 700, 150, W - 100)}px 'DM Sans'`; hg.fillText(`${segs.length} airports`, W / 2, 330)
hg.fillStyle = C.text; hg.font = "700 84px 'DM Sans'"; hg.fillText(`in ${TOTAL_S} seconds`, W / 2, 434)
const names = segs.map((s) => s.info.name).join(" · ")
hg.fillStyle = C.muted; hg.font = `500 ${fit(hg, names, 500, 40, W - 80)}px 'DM Sans'`; hg.fillText(names, W / 2, 520)
hg.drawImage(logo, W / 2 - 222, H - 320, 356 * 1.25, 88 * 1.25)
writeFileSync(`${dir}/ru-hook.png`, hook.toBuffer("image/png"))

// ---------- end card: the week at each airport ----------
const outro = createCanvas(W, H), og = outro.getContext("2d")
og.fillStyle = TH.bg; og.fillRect(0, 0, W, H)
og.drawImage(logo, 50, 280, 356 * 2, 88 * 2)
og.textAlign = "left"; og.fillStyle = C.text; og.font = "700 72px 'DM Sans'"; og.fillText("This week", 60, 560)
let y = 700
for (const s of segs) {
  const big = (s.week ?? s.perDay ?? s.flights).toLocaleString("en-NZ")
  og.fillStyle = C.cyan; og.font = "700 84px 'DM Sans'"; og.fillText(big, 60, y)
  og.fillStyle = C.text; og.font = "500 38px 'DM Sans'"; og.fillText(s.week != null ? `flights at ${s.info.name}` : s.perDay != null ? `flights a day at ${s.info.name}` : `flights at ${s.info.name} (last 24 hours)`, 60, y + 48)
  y += 170
}
const q = "Which airport should we add? Comment below"
og.fillStyle = C.gold; og.font = `700 ${fit(og, q, 700, 44, W - 120)}px 'DM Sans'`; og.fillText(q, 60, Math.max(y + 10, 1430))
og.fillStyle = C.cyan; og.font = "700 56px 'DM Sans'"; og.fillText("Watch it live:", 60, 1580)
og.fillStyle = C.text; og.font = "700 72px 'DM Sans'"; og.fillText("runway24.live", 60, 1665)
og.fillStyle = C.muted; og.font = "500 26px 'DM Sans'"; og.fillText("Aircraft data: adsb.lol (ODbL) · Map © OpenStreetMap contributors, OpenFreeMap", 60, H - 70)
writeFileSync(`${dir}/ru-outro.png`, outro.toBuffer("image/png"))

// ---------- put it together: hook, segments, end card fading back into the hook (so it loops) ----------
const silent = `${dir}/ru-silent.mp4`
const inputs = ["-loop", "1", "-t", String(HOOK_S), "-r", String(FPS), "-i", `${dir}/ru-hook.png`]
for (const s of segs) inputs.push("-i", s.mp4)
inputs.push("-loop", "1", "-t", String(OUTRO_S), "-r", String(FPS), "-i", `${dir}/ru-outro.png`, "-loop", "1", "-t", String(OUTRO_S), "-r", String(FPS), "-i", `${dir}/ru-hook.png`)
const n = segs.length, iOut = n + 1, iLoop = n + 2
const fc = [
  `[${iLoop}:v]format=rgba,fade=in:st=${OUTRO_S - LOOP_S}:d=${LOOP_S}:alpha=1[lp]`,
  `[${iOut}:v][lp]overlay=format=auto[end]`,
  `[0:v]${segs.map((_, i) => `[${i + 1}:v]`).join("")}[end]concat=n=${n + 2}:v=1:a=0,format=yuv420p[v]`,
].join(";")
ffmpeg([...inputs, "-filter_complex", fc, "-map", "[v]", "-r", String(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", silent])
const duration = HOOK_S + n * SEG_S + OUTRO_S
const wav = `${dir}/ru.wav`
makeSoundtrack({ duration, blips: [], slow: null, outro: duration - OUTRO_S, out: wav, seedText: `roundup ${segs.map((s) => s.info.label).join(" ")}` })
await new Promise((res, rej) => spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", silent, "-i", wav, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out], { stdio: "inherit" })
  .on("close", (c) => (c ? rej(new Error("ffmpeg mux " + c)) : res())))
for (const f of [silent, wav, `${dir}/ru-frame.png`]) if (existsSync(f)) unlinkSync(f)

// ---------- title and description ----------
const list = segs.map((s) => s.info.name)
const nameList = list.length > 1 ? list.slice(0, -1).join(", ") + " & " + list.at(-1) : list[0]
const total = segs.reduce((t, s) => t + s.flights, 0)
const title = `Weekly round-up: ${nameList} ✈️ ${segs.length} airports in ${TOTAL_S} seconds`
const tag = (s) => "#" + s.replace(/[^\p{L}\p{N}]/gu, "")
const description = [
  `${nameList}: ${total.toLocaleString("en-NZ")} flights between them in the last 24 hours, sped up into ${TOTAL_S} seconds.`,
  ``,
  ...segs.map((s) => `✈️ ${s.info.name} (${s.code}): ${s.week != null ? s.week.toLocaleString("en-NZ") + " flights this week. " : s.perDay != null ? "About " + s.perDay + " flights a day. " : ""}Shown: ${s.info.label}, ${s.flights} flights${s.info.rarestText ? ", rarest " + s.info.rarestText : ""}. https://runway24.live/${s.code.toLowerCase()}`),
  ``,
  `💬 Which airport should we add next? Tell us in the comments.`,
  `🎮 Play today's Squawk aviation quiz: https://runway24.live/squawk`,
  ``,
  `Green = arriving, orange = departing, white = passing through.`,
  `Aircraft data from adsb.lol (Open Database License). Map © OpenStreetMap contributors, OpenFreeMap.`,
  ``,
  ["#planespotting", "#avgeek", ...segs.map((s) => tag(s.info.name + "Airport")), "#aviationlovers", "#flighttracking", "#shorts"].join(" "),
].join("\n")
writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({ airport: "ROUNDUP", airports: segs.map((s) => s.code), title: title.slice(0, 100), description }, null, 2))
console.log(`wrote ${out} (${duration.toFixed(1)} s): ${title}`)
