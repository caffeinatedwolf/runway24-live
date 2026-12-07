// Which airport's Short is due right now?
// One airport a day, in rotation. Its video is made at about 1:40 am local time,
// once the previous local day is complete (the recorder keeps 26 hours).
// Prints the airport code and the local date to render, or nothing.
// usage: node video/pick.mjs            -> "AKL 2026-12-01" or ""
//        node video/pick.mjs AKL        -> force that airport (yesterday, local)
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
// a manual round-up: node video/pick.mjs ROUNDUP
if (forced === "ROUNDUP") { console.log(`ROUNDUP last24 manual-${Date.now()}`); process.exit(0) }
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
// From UTC 8 Dec 2026 all 19 airports take turns, NZ/AU mixed with the newer US/UK/EU ones. It starts with
// Brisbane, which the old rotation had due that day, so nothing repeats or gets skipped at the switch.
// The smaller airports (PMR, BUR, WLG, CHC: under ~210 flights a day) left on 8 Dec 2026; bigger airports get far
// more views. They share a weekly round-up Short instead (video/roundup.mjs), below.
const ROTATION2 = ["BNE", "DFW", "PER", "JFK", "AKL", "MAN", "ATL", "SYD", "DEN", "LAX", "AMS", "SAN", "MEL", "SFO", "LHR"]
const EPOCH2 = Date.UTC(2026, 11, 8)
const turn = (list, epoch) => list[((Math.floor((now * 1000 - epoch) / 86400000) % list.length) + list.length) % list.length]
// ---------- weekly round-up of the smaller airports: made early Sunday NZ time, public 7 pm Sunday NZ (Auckland or Sydney often go up at 5 pm the same day) ----------
// An extra Short on top of the daily one. uploads.log stops a later run the same night from making it twice.
if (!forced) {
  const nz = localParts(now, "Pacific/Auckland")
  const sunday = new Date(`${nz.day}T12:00:00Z`).getUTCDay() === 0
  let log = ""
  try { log = readFileSync(new URL("./uploads.log", import.meta.url), "utf8") } catch {}
  if (sunday && nz.hour >= 1 && nz.hour <= 6 && !log.includes(`${nz.day} ROUNDUP `)) {
    let at = ""
    for (let o = 11; o <= 14; o++) { const t = Date.parse(`${nz.day}T19:00:00Z`) / 1000 - o * 3600; const p = localParts(t, "Pacific/Auckland"); if (p.day === nz.day && p.hour === 19) { at = new Date(t * 1000).toISOString().replace(/\.\d+Z$/, "Z"); break } }
    console.log(`ROUNDUP last24 ROUNDUP-${nz.day} ${at}`)
  }
}
const code = forced || SWAPS[utcDay] || (now * 1000 >= EPOCH2 ? turn(ROTATION2, EPOCH2) : turn(ROTATION, EPOCH))
const ap = airports[code]
const local = localParts(now, ap.tz)
// due from 1 am to 6:59 am local: GitHub often starts scheduled jobs late, so allow a few hours.
// The workflow remembers which days are done, so a later run the same night doesn't upload twice.
if (!forced && (local.hour < 1 || local.hour > 6)) process.exit(0)
// a manual run (airport given) uses the last 24 hours, so it works at any time of day
// prints: airport, what to render, and a key for "already done" (manual runs never count as done)
const day = localParts(now - 86400, ap.tz).day
// Scheduled Shorts go public at a set time, 5 pm local at the airport (made overnight, so always hours ahead).
// The colour count isn't affected: uploads.log still gets its line as soon as the upload finishes.
const PUBLISH_LOCAL_HOUR = 17
const publishAt = () => {
  const today = local.day
  for (let o = -14; o <= 14; o++) {
    const t = Date.parse(`${today}T${String(PUBLISH_LOCAL_HOUR).padStart(2, "0")}:00:00Z`) / 1000 - o * 3600
    const p = localParts(t, ap.tz)
    if (p.day === today && p.hour === PUBLISH_LOCAL_HOUR && p.minute === 0) return new Date(t * 1000).toISOString().replace(/\.\d+Z$/, "Z")
  }
  return ""
}
console.log(forced ? `${code} last24 manual-${Date.now()}` : `${code} ${day} ${code}-${day} ${publishAt()}`)
