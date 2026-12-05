import { readFileSync, writeFileSync } from "node:fs"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"
GlobalFonts.registerFromPath("/home/claude/fonts-b612/B612-Bold.ttf", "B612 Bold")
GlobalFonts.registerFromPath("/home/claude/fonts-b612/B612-Regular.ttf", "B612")
const [src, out, code, name, date, stats] = process.argv.slice(2)
const globe = await loadImage(readFileSync(src))
const S = 4000, cv = createCanvas(S, S), g = cv.getContext("2d")
g.drawImage(globe, 0, 0, S, S)
const lines = [
  { t: code, font: '300px "B612 Bold"', color: "#ffffff", gap: 0 },
  { t: name.toUpperCase(), font: '104px "B612 Bold"', color: "#00e5f5", gap: 40 },
  { t: date.toUpperCase(), font: '96px "B612"', color: "#ffffff", gap: 70 },
  { t: stats.toUpperCase(), font: '96px "B612"', color: "#ffffff", gap: 30 },
]
const right = S - 40
let y = S - 40
const placed = []
for (const l of [...lines].reverse()) { g.font = l.font; const m = g.measureText(l.t); placed.push({ ...l, y, w: m.width, h: m.actualBoundingBoxAscent }); y -= m.actualBoundingBoxAscent + l.gap }
// clear the globe behind the words, with a soft margin, so the text reads cleanly
g.save(); g.globalCompositeOperation = "destination-out"
for (const p of placed) g.fillRect(right - p.w - 50, p.y - p.h - 34, p.w + 90, p.h + 68)
g.restore()
g.textAlign = "right"; g.textBaseline = "alphabetic"
for (const p of placed) { g.font = p.font; g.fillStyle = p.color; g.fillText(p.t, right, p.y) }
writeFileSync(out, await cv.encode("png"))
console.log("ok", out)
