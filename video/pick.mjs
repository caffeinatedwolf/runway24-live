// Which Shorts are due right now? Prints one line per Short: CODE DAY KEY [PUBLISH_AT], or nothing.
// Two a day from 9 Dec 2026: an NZ airport (rotation) and the international "story of the day" (CODE = STORY,
// resolved by video/story.mjs in the workflow). Christmas has its own block below.
// usage: node video/pick.mjs            -> due lines, or ""
//        node video/pick.mjs AKL        -> that airport now, last 24 hours
//        node video/pick.mjs STORY      -> the story of the day now
import { readFileSync } from "node:fs"
import { loadAirports, localParts } from "./lib.mjs"
import { XMAS_ORDER, XMAS_YEAR, PUBLISH_FROM_HOUR, PUBLISH_GAP_MIN } from "./christmas.mjs"

// Auckland (1 Dec) and Palmerston North (2 Dec) were the first Shorts, so the rotation starts with Sydney
const ROTATION = ["SYD", "LAX", "WLG", "MEL", "SFO", "CHC", "BNE", "PER", "AKL", "PMR"]
const EPOCH = Date.UTC(2026, 11, 2) // UTC 2 Dec 2026 = Sydney (its 1-7 am on 3 Dec falls on that UTC day)
const root = new URL("..", import.meta.url).pathname
const airports = loadAirports(root)
const now = Date.now() / 1000

// One-off swaps, by the UTC date of the run: that day's airport is replaced (the rotation then carries on as normal).
// 7 Dec 2026: Heathrow instead of Christchurch, for an Airline battle (British Airways vs the rest).
const SWAPS = { "2026-12-07": "LHR" }

const forced = process.argv[2]
const utcDay = new Date(now * 1000).toISOString().slice(0, 10)

// ---------- Christmas: every airport's Christmas Eve, made between 1 and 6:59 am local on the 25th ----------
// Prints one line per airport due now: CODE DAY KEY PUBLISH_AT (when YouTube should make it public).
// Skips airports already in uploads.log for Christmas, so a later run in the same night doesn't repeat them.
// The normal rotation pauses on 25 and 26 Dec (UTC) so Christmas has the channel to itself.
if (!forced) {
  const xmasDay = `${XMAS_YEAR}-12-25`
  let log = ""
  try { log = readFileSync(new URL("./uploads.log", import.meta.url), "utf8") } catch {}
  const doneXmas = new Set(log.split("\n").filter((l) => /^\d{4}-12-2[5-7] /.test(l) && l.startsWith(String(XMAS_YEAR))).map((l) => l.split(" ")[1]))
  // the moment it's 7 am on Christmas Day at an airport, as a unix time
  const sevenAm = (tz) => {
    for (let o = -14; o <= 14; o++) { const t = Date.UTC(XMAS_YEAR, 11, 25, PUBLISH_FROM_HOUR) / 1000 - o * 3600; const p = localParts(t, tz); if (p.day === xmasDay && p.hour === PUBLISH_FROM_HOUR && p.minute === 0) return t }
    return null
  }
  const groups = {}
  for (const c of XMAS_ORDER) { const k = sevenAm(airports[c].tz); (groups[k] ||= []).push(c) }
  const due = XMAS_ORDER.filter((c) => { const p = localParts(now, airports[c].tz); return p.day === xmasDay && p.hour >= 1 && p.hour <= 6 && !doneXmas.has(c) })
  for (const c of due) {
    const k = sevenAm(airports[c].tz), i = groups[k].indexOf(c)
    const at = new Date((k + i * PUBLISH_GAP_MIN * 60) * 1000).toISOString().replace(/\.\d+Z$/, "Z")
    console.log(`${c} ${XMAS_YEAR}-12-24 xmas-${c}-${XMAS_YEAR} ${at}`)
  }
  if (due.length || utcDay === `${XMAS_YEAR}-12-25` || utcDay === `${XMAS_YEAR}-12-26`) process.exit(0)
}
// ---------- two Shorts a day (from 9 Dec 2026, NZ) ----------
// NZ slot: Auckland, Wellington, Christchurch and Palmerston North take turns. Made 1-7 am NZ, public 7 pm NZ.
// Story slot: whichever international airport had the best story yesterday (video/story.mjs picks it).
//   Made 9-12 UTC, once every international airport's yesterday has finished; public 22:00 UTC
//   (2 pm Los Angeles, 5 pm New York, 10 pm London, 11 am NZ next day).
const NZ_ROTATION = ["WLG", "CHC", "AKL", "PMR"]
const NZ_EPOCH = "2026-12-09" // first NZ-slot day (NZ date of the run)
const at = (day, hour, tz) => { // the unix time it's hour:00 on day in tz, as ISO
  for (let o = -14; o <= 14; o++) { const t = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`) / 1000 - o * 3600; const p = localParts(t, tz); if (p.day === day && p.hour === hour && p.minute === 0) return new Date(t * 1000).toISOString().replace(/\.\d+Z$/, "Z") }
  return ""
}
if (forced === "STORY") { console.log(`STORY auto manual-${Date.now()}`); process.exit(0) }
if (forced) { console.log(`${forced} last24 manual-${Date.now()}`); process.exit(0) }

const nz = localParts(now, "Pacific/Auckland")
const nzN = Math.round((Date.parse(nz.day) - Date.parse(NZ_EPOCH)) / 86400000)
if (nzN >= 0 && nz.hour >= 1 && nz.hour <= 6) {
  const code = NZ_ROTATION[nzN % NZ_ROTATION.length]
  const day = localParts(now - 86400, "Pacific/Auckland").day
  console.log(`${code} ${day} ${code}-${day} ${at(nz.day, 19, "Pacific/Auckland")}`)
}
const utcHour = new Date(now * 1000).getUTCHours()
if (utcDay >= "2026-12-09" && utcHour >= 9 && utcHour <= 11) {
  console.log(`STORY yesterday STORY-${utcDay} ${utcDay}T22:00:00Z`)
}
// Before 9 Dec 2026 (and the night before NZ's first slot): the old one-airport-a-day rotation
if (utcDay < "2026-12-09" && !(nzN >= 0)) {
  const ROTATION2 = ["BNE", "DFW", "PER", "JFK", "AKL", "MAN", "PMR", "ATL", "SYD", "DEN", "LAX", "AMS", "WLG", "SAN", "MEL", "BUR", "SFO", "LHR", "CHC"]
  const code = SWAPS[utcDay] || ROTATION2[((Math.floor((now * 1000 - Date.UTC(2026, 11, 8)) / 86400000) % 19) + 19) % 19]
  const local = localParts(now, airports[code].tz)
  if (local.hour >= 1 && local.hour <= 6) { const day = localParts(now - 86400, airports[code].tz).day; console.log(`${code} ${day} ${code}-${day}`) }
}
