// Builds public/data/navaids.json for the Follow this flight page: VORs and NDBs worldwide from OurAirports
// (public domain). Compact rows: [ident, kind ("V" VOR family, "N" NDB), lat, lon]. Run: node video/navaids.mjs
import { writeFileSync, mkdirSync } from "node:fs"
const root = new URL("..", import.meta.url).pathname
const csv = await (await fetch("https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/navaids.csv")).text()
const lines = csv.trim().split("\n")
const head = lines[0].split(",").map((h) => h.replace(/"/g, ""))
const col = (n) => head.indexOf(n)
const [cI, cT, cLa, cLo, cU] = ["ident", "type", "latitude_deg", "longitude_deg", "usageType"].map(col)
const rows = []
for (const l of lines.slice(1)) {
  const f = [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1])
  const t = f[cT]
  const kind = /^VOR/.test(t) ? "V" : /^NDB/.test(t) ? "N" : null
  if (!kind || !f[cI]) continue
  const lat = Number(f[cLa]), lon = Number(f[cLo])
  if (!isFinite(lat) || !isFinite(lon)) continue
  rows.push([f[cI], kind, Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000])
}
mkdirSync(`${root}public/data`, { recursive: true })
writeFileSync(`${root}public/data/navaids.json`, JSON.stringify(rows))
console.log(rows.length, "navaids")
