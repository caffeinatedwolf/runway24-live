// Which airport's Short is due right now?
// One airport a day, in rotation. Its video is made at about 1:40 am local time,
// once the previous local day is complete (the recorder keeps 26 hours).
// Prints the airport code and the local date to render, or nothing.
// usage: node video/pick.mjs            -> "AKL 2026-12-01" or ""
//        node video/pick.mjs AKL        -> force that airport (yesterday, local)
import { loadAirports, localParts } from "./lib.mjs"

const ROTATION = ["AKL", "SYD", "LAX", "WLG", "MEL", "SFO", "CHC", "BNE", "PER", "PMR"]
const EPOCH = Date.UTC(2026, 11, 2) // 2 Dec 2026 = first in the rotation
const root = new URL("..", import.meta.url).pathname
const airports = loadAirports(root)
const now = Date.now() / 1000

const forced = process.argv[2]
const code = forced || ROTATION[((Math.floor((now * 1000 - EPOCH) / 86400000) % ROTATION.length) + ROTATION.length) % ROTATION.length]
const ap = airports[code]
const local = localParts(now, ap.tz)
if (!forced && local.hour !== 1) process.exit(0) // not 1 am there yet (or already past)
// a manual run (airport given) uses the last 24 hours, so it works at any time of day
console.log(forced ? `${code} last24` : `${code} ${localParts(now - 86400, ap.tz).day}`)
