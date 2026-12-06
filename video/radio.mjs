// Builds public/data/radio.json: tower, ground, approach and ATIS frequencies for each of our airports,
// from OurAirports (community-maintained, public domain). Run again when airports are added:
//   node video/radio.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"

const root = new URL("..", import.meta.url).pathname
const icaos = [...readFileSync(`${root}netlify/lib/airports.mts`, "utf8").matchAll(/code: "([A-Z]{3})"[^}]*?icao: "([A-Z]{4})"/g)].map((m) => [m[1], m[2]])
const csv = await (await fetch("https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airport-frequencies.csv")).text()

// minimal CSV: quoted fields without embedded quotes, which is what this file uses
const rows = csv.trim().split("\n").slice(1).map((l) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]))
// which role a frequency plays, in the order spotters usually want them
const ROLE = [
  [/^(TWR)$/, "Tower"], [/^(GND|SMC)$/, "Ground"], [/^(CLD|DEL|ACD|Delivery)$/, "Delivery"],
  [/^(APP|ARR|DIR|A\/D|APP\/DEP)$/, "Approach"], [/^(DEP)$/, "Departure"], [/^(ATIS)$/, "ATIS"], [/^(CTAF)$/, "CTAF"],
]
const out = {}
for (const [code, icao] of icaos) {
  const list = []
  for (const r of rows) {
    if (r[2] !== icao) continue
    const mhz = Number(r[5])
    if (!(mhz >= 108 && mhz <= 137)) continue // civil airband only; the file has a few military and typo entries
    const role = ROLE.find(([re]) => re.test(r[3]))?.[1]
    if (!role) continue
    // keep the name only when it adds something ("Departures (to north)", "SOCAL A/D WEST"), not "Brisbane Tower"
    let name = (r[4] || "").trim()
    if (!name.includes("(") && /(tower|twr|ground|gnd|delivery|clnc del|approach|app|departures?|dep|atis|director|arrival|planner|ctaf)$/i.test(name)) name = ""
    list.push({ role, name: name && name.toUpperCase() !== r[3].toUpperCase() ? name : "", mhz: mhz.toFixed(3).replace(/0{1,2}$/, "") })
  }
  const order = ROLE.map((x) => x[1])
  list.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || Number(a.mhz) - Number(b.mhz))
  // no more than three per role (Schiphol lists every runway's ground frequency)
  const per = {}
  out[code] = { icao, freqs: list.filter((f) => (per[f.role] = (per[f.role] || 0) + 1) <= 3) }
}
// airports checked by hand against the official AIP replace the community list (video/radio-checked.json)
const checked = JSON.parse(readFileSync(`${root}video/radio-checked.json`, "utf8"))
for (const [code, c] of Object.entries(checked)) if (out[code]) out[code] = { icao: out[code].icao, freqs: c.freqs, checked: c.checked, source: c.source }
mkdirSync(`${root}public/data`, { recursive: true })
writeFileSync(`${root}public/data/radio.json`, JSON.stringify({ source: "OurAirports", built: new Date().toISOString().slice(0, 10), airports: out }))
for (const [c, v] of Object.entries(out)) console.log(c, v.freqs.length, v.freqs.map((f) => `${f.role} ${f.mhz}`).join(", "))
