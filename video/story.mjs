// Story of the day: which international airport had the best story yesterday?
// Scores every airport's last complete local day with render.mjs in score mode (no video drawn):
//   go-around (100+) · first-ever or locally rare visitor (rarity score + bonus) · record day (90) · guess the airport (35)
// then adds a freshness bonus so the channel isn't LAX every day, and a big penalty for airports shown in the
// last 3 days, and rotates the series (see variety).
// usage: node video/story.mjs            -> prints "CODE DAY KIND" (KIND: goaround | none | records | guess)
// Run between 9 and 12 UTC, when every international airport's yesterday has finished (the recorder keeps
// 48 hours, enough to still have Sydney's whole day then).
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { loadAirports, localParts } from "./lib.mjs"

export const STORY_AIRPORTS = ["LAX", "SFO", "SAN", "BUR", "DEN", "DFW", "ATL", "JFK", "LHR", "MAN", "AMS", "SYD", "MEL", "BNE", "PER"]
const root = new URL("..", import.meta.url).pathname
const airports = loadAirports(root)
const now = Date.now() / 1000

// how many days since each airport last had a Short (uploads.log: "2026-12-07 LHR videoId")
let log = ""
try { log = readFileSync(new URL("./uploads.log", import.meta.url), "utf8") } catch {}
const last = {}, kinds = [] // kinds: the story slot's recent series, newest last ("story:goaround" on its log lines)
for (const line of log.split("\n")) {
  const [d, c, , tag] = line.split(" ")
  if (/^\d{4}-\d\d-\d\d$/.test(d) && c) last[c] = d
  if (tag?.startsWith("story:")) kinds.push(tag.slice(6))
}
// Variety: big airports have go-arounds most days, so the same series twice running loses points,
// and Guess the airport gets a boost once it hasn't run for 5 story Shorts (roughly weekly).
const recent = kinds.slice(-5)
const variety = (kind) => (kinds.at(-1) === kind ? -45 : 0) + (kinds.at(-2) === kind ? -25 : 0) + (kind === "guess" && !recent.includes("guess") && kinds.length >= 3 ? 50 : 0)
const today = localParts(now, "Pacific/Auckland").day
const daysSince = (c) => (last[c] ? Math.round((Date.parse(today) - Date.parse(last[c])) / 86400000) : 30)

const results = []
for (const code of STORY_AIRPORTS) {
  if (!airports[code]) continue
  const day = process.env.R24_STORY_DAY || localParts(now - 86400, airports[code].tz).day // R24_STORY_DAY=last24 to test any time
  const r = spawnSync("node", [`${root}video/render.mjs`, code, day, "/dev/null"], { encoding: "utf8", env: { ...process.env, R24_SCORE: "1" }, timeout: 240000 })
  const line = (r.stdout || "").split("\n").find((l) => l.startsWith("SCORE "))
  if (!line) { console.error(`story: ${code} ${day} could not be scored`); continue }
  const s = JSON.parse(line.slice(6))
  const ago = daysSince(code)
  const fresh = ago < 3 ? -60 : Math.min(ago, 20) * 2
  // every story this day could tell, each with its own variety adjustment; keep the best
  for (const o of s.options) results.push({ ...s, kind: o.kind, score: o.score, day, ago, total: o.score + fresh + variety(o.kind) })
  console.error(`story: ${code} ${day} ${s.options.map((o) => `${o.kind} ${o.score}`).join(", ")} (fresh ${fresh}) ${s.star || ""}${s.goArounds ? ` · ${s.goArounds} go-around(s)` : ""}`)
}
if (!results.length) throw new Error("story: no airport could be scored")
results.sort((a, b) => b.total - a.total)
const best = results[0]
// Guess the airport only on a busy airport (a quiet one is too hard and too dull)
const pick = best.kind === "guess" && best.flights < 300 ? results.find((r) => r.kind !== "guess") || best : best
console.log(`${pick.code} ${pick.day} ${pick.kind}`)
