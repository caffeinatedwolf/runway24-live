// Which airport's Short is due right now?
// One airport a day, in rotation. Its video is made at about 1:40 am local time,
// once the previous local day is complete (the recorder keeps 26 hours).
// Prints the airport code and the local date to render, or nothing.
// usage: node video/pick.mjs            -> "AKL 2026-12-01" or ""
//        node video/pick.mjs AKL        -> force that airport (yesterday, local)
import { loadAirports, localParts } from "./lib.mjs"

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
// From UTC 8 Dec 2026 all 19 airports take turns, NZ/AU mixed with the newer US/UK/EU ones. It starts with
// Brisbane, which the old rotation had due that day, so nothing repeats or gets skipped at the switch.
const ROTATION2 = ["BNE", "DFW", "PER", "JFK", "AKL", "MAN", "PMR", "ATL", "SYD", "DEN", "LAX", "AMS", "WLG", "SAN", "MEL", "BUR", "SFO", "LHR", "CHC"]
const EPOCH2 = Date.UTC(2026, 11, 8)
const turn = (list, epoch) => list[((Math.floor((now * 1000 - epoch) / 86400000) % list.length) + list.length) % list.length]
const code = forced || SWAPS[utcDay] || (now * 1000 >= EPOCH2 ? turn(ROTATION2, EPOCH2) : turn(ROTATION, EPOCH))
const ap = airports[code]
const local = localParts(now, ap.tz)
// due from 1 am to 6:59 am local: GitHub often starts scheduled jobs late, so allow a few hours.
// The workflow remembers which days are done, so a later run the same night doesn't upload twice.
if (!forced && (local.hour < 1 || local.hour > 6)) process.exit(0)
// a manual run (airport given) uses the last 24 hours, so it works at any time of day
// prints: airport, what to render, and a key for "already done" (manual runs never count as done)
const day = localParts(now - 86400, ap.tz).day
console.log(forced ? `${code} last24 manual-${Date.now()}` : `${code} ${day} ${code}-${day}`)
