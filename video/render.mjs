import { readFileSync } from "node:fs"
// Makes the daily YouTube Short: 24 hours at one airport in about 45 seconds, 1080x1920.
//
// usage: node video/render.mjs AKL [YYYY-MM-DD | last24] [out.mp4]
//   YYYY-MM-DD = that local day at the airport (default: yesterday, local time)
//   last24     = the most recent 24 hours recorded
// Needs video/out/<CODE>-map.png from backdrop.mjs, and ffmpeg on the PATH.
// Writes out.mp4 and out.json (title, description, stats for the upload step).
import { spawn } from "node:child_process"
import { writeFileSync, existsSync, unlinkSync } from "node:fs"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"
import { makeSoundtrack } from "./sound.mjs"
import { W, H, loadAirports, zoomFor, projector, localParts, distNm } from "./lib.mjs"

const root = new URL("..", import.meta.url).pathname
const BASE = process.env.R24_BASE || "https://runway24.live"
// "Your own Short" (Runway 24 Plus): R24_FOR puts the member's name on the title card and the end card.
// Letters, numbers, spaces and a little punctuation only, so nothing odd lands on screen.
const BIRTHDAY = process.env.R24_BIRTHDAY === "1"
const FOR_NAME = (process.env.R24_FOR || "").replace(/[^\p{L}\p{N} '.&-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24)
const [code = "AKL", dayArg, outArg] = process.argv.slice(2)
const ap = loadAirports(root)[code]
if (!ap) throw new Error(`unknown airport ${code}`)
const out = outArg || `${root}video/out/${code}.mp4`

GlobalFonts.registerFromPath(`${root}video/fonts/DMSans.ttf`, "DM Sans")
globalThis.window = {}
await import(`${root}public/airlines.js`)
const R24 = globalThis.window.R24
const { rarity } = await import(`${root}public/rarity.mjs`)

// Colour themes: navy base with a different accent and map tint, changing every 5 videos.
// Arrival green and departure orange never change, so the map always reads the same way.
const THEMES = [
  { name: "Runway blue", accent: "#00e5f5", tint: "#0a4fa8", lift: "#0a1f45", bg: "#010c24", glow: "#00b4ff" },
  { name: "Golden hour", accent: "#ffc53d", tint: "#a8640a", lift: "#3a2208", bg: "#1a0f04", glow: "#ff9a1f" },
  { name: "Aurora", accent: "#3dffd0", tint: "#0a8a78", lift: "#06302c", bg: "#021613", glow: "#19ffb0" },
  { name: "Twilight", accent: "#c79bff", tint: "#5a2fc2", lift: "#1d1048", bg: "#0c0624", glow: "#9a5bff" },
  { name: "Rose", accent: "#ff6fb8", tint: "#b02a74", lift: "#3d0f2a", bg: "#1c0613", glow: "#ff4fa0" },
  { name: "Arctic", accent: "#9fe8ff", tint: "#2f7fb8", lift: "#123a58", bg: "#061827", glow: "#7fd8ff" },
]
// 5 videos (days) per theme. Blue covers the first four Shorts plus LAX on 3 Dec; Golden hour starts with Wellington
const THEME_EPOCH = Date.UTC(2026, 10, 29)
// The colour changes every 5 uploaded Shorts, counted in video/uploads.log, so the channel shows rows of 5.
// (Without the log, it falls back to every 5 days from THEME_EPOCH.)
const UPLOADS_LOG = new URL("./uploads.log", import.meta.url)
const uploadsSoFar = () => {
  try { return readFileSync(UPLOADS_LOG, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).length } catch { return null }
}
const pickTheme = (t) => {
  if (process.env.R24_THEME != null) return THEMES[Number(process.env.R24_THEME) % THEMES.length]
  const n = uploadsSoFar()
  const block = n != null ? Math.floor(n / 5) : Math.max(0, Math.floor((t * 1000 - THEME_EPOCH) / 86400000 / 5))
  return THEMES[block % THEMES.length]
}
const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`
let TH = THEMES[0]
const C = { bg: TH.bg, cyan: TH.accent, arr: "#3ddc84", dep: "#ff9a3c", oth: "#e9edf1", gnd: "#6c7580", text: "#eef4fb", muted: "#8a9bb5" }
// The whole Short is TOTAL_S long (cold open + main run + slow motion + end card), so "in 38 seconds" is true.
// The last LOOP_S of the end card fades back into the first frame, so the Short loops seamlessly.
// R24_SEGMENT_S=8 makes a plain segment that long (used by roundup.mjs): no cold open, slow motion or end card.
const SEGMENT_S = Number(process.env.R24_SEGMENT_S) || 0
const FPS = 30, TOTAL_S = SEGMENT_S || 38, HOOK_S = SEGMENT_S ? 0 : 1.6, OUTRO_S = SEGMENT_S ? 0 : 3.4, LOOP_S = SEGMENT_S ? 0 : 0.5, FADE_S = 0.6
const MAIN_S = TOTAL_S // what titles and cards call it
const TRAIL_S = 25 * 60

// ---------- data ----------
const getJSON = async (p) => { const r = await fetch(BASE + p); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.json() }
const { hours } = await getJSON(`/api/replay/${code}`)
const blobs = (await Promise.all(hours.map((h) => getJSON(`/api/replay/${code}/${h}`).catch(() => null)))).filter(Boolean)
const stats = await getJSON(`/api/rarity/${code}`).catch(() => ({}))
const meta = {}
const allFrames = []
for (const b of blobs) { Object.assign(meta, b.meta); allFrames.push(...b.frames) }
allFrames.sort((a, b) => a[0] - b[0])
if (!allFrames.length) throw new Error("no recorded frames")

let from, to, label
const latest = allFrames.at(-1)[0]
if (dayArg === "last24") {
  to = latest; from = latest - 86400
  const d = (t) => new Date(t * 1000).toLocaleDateString("en-NZ", { day: "numeric", month: "short", timeZone: ap.tz })
  label = `${d(from)} – ${d(to)} ${new Date(to * 1000).toLocaleDateString("en-NZ", { year: "numeric", timeZone: ap.tz })}`
} else {
  const day = dayArg || localParts(latest - 86400 + 3600 * 2, ap.tz).day
  const inDay = allFrames.filter((f) => localParts(f[0], ap.tz).day === day)
  if (!inDay.length) throw new Error(`nothing recorded on ${day}`)
  from = inDay[0][0]; to = inDay.at(-1)[0]
  label = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-NZ", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
  // the day has to be (nearly) complete, or the video would end early
  if (to - from < 22 * 3600) throw new Error(`only ${((to - from) / 3600).toFixed(1)} h recorded on ${day}`)
}
TH = pickTheme(to); C.bg = TH.bg; C.cyan = TH.accent
// Christmas Eve look (24 Dec local, or R24_XMAS=1 to test): midnight-blue map with pine-green land,
// frosty white accent, gold Santa, and a candy-cane border round the frame and the cards.
const XMAS = process.env.R24_XMAS === "1" || localParts(to - 3600, ap.tz).day.endsWith("-12-24")
// Five Christmas colourways, handed out in release order (video/christmas.mjs) so Shorts that go up next to each
// other never look the same. R24_XMAS_SCHEME=0..4 picks one by hand.
const XMAS_SCHEMES = [
  { name: "Christmas: Midnight", accent: "#e8f6ff", tint: "#0b3d91", lift: "#04204a", bg: "#03102a", glow: "#16a35a" },
  { name: "Christmas: Pine", accent: "#fff3c4", tint: "#0e5a3a", lift: "#05301f", bg: "#021a10", glow: "#2fbf71" },
  { name: "Christmas: Holly", accent: "#ffe08a", tint: "#7a1426", lift: "#3a0812", bg: "#1a0308", glow: "#c42a3c" },
  { name: "Christmas: Gold star", accent: "#fff6d8", tint: "#7a5a10", lift: "#3a2a06", bg: "#171003", glow: "#e0a91f" },
  { name: "Christmas: Frost", accent: "#ffffff", tint: "#3d7fb0", lift: "#16405e", bg: "#06182a", glow: "#9fdcff" },
]
if (XMAS) {
  const { XMAS_SCHEME } = await import("./christmas.mjs")
  const i = process.env.R24_XMAS_SCHEME != null ? Number(process.env.R24_XMAS_SCHEME) : (XMAS_SCHEME[code] ?? 0)
  TH = XMAS_SCHEMES[i % XMAS_SCHEMES.length]; C.bg = TH.bg; C.cyan = TH.accent
}
console.log(`theme: ${TH.name}`)
const frames = allFrames.filter((f) => f[0] >= from && f[0] <= to)

// tracks per aircraft: [t, cs, lat, lon, alt, gs, trk, vr]
const tracks = new Map()
for (const [t, rows] of frames) for (const r of rows) {
  if (!tracks.has(r[0])) tracks.set(r[0], [])
  const row = r.slice(1)
  if (typeof row[0] === "string" && !row[0].replace(/@/g, "").trim()) row[0] = (meta[r[0]]?.[1] || "").replace("-", "") || r[0].toUpperCase()
  tracks.get(r[0]).push([t, ...row])
}

// ---------- Christmas: SANTA1 drops in ----------
// On the Short for 24 December (local), Santa makes a low NE -> SW pass over the field late in the evening and
// is the day's SUPER RARE visitor, shown in slow motion. Just for fun, and said so in the description.
// R24_SANTA=1 forces it on any day, for testing.
const SANTA_HEX = "5a17a0"
let santa = null
{
  const last = localParts(to - 3600, ap.tz)
  if (process.env.R24_SANTA === "1" || last.day.endsWith("-12-24")) {
    const start = to - 22 * 60, len = 16 * 60 // ~23:38 to 23:54 on a full day
    const R = 7 / 60, k = Math.cos((ap.lat * Math.PI) / 180)
    const pts = []
    for (let t = start; t <= start + len; t += 20) {
      const f = (t - start) / len
      pts.push([t, "SANTA1", ap.lat + R * (0.75 - 1.5 * f), ap.lon + (R * (0.75 - 1.5 * f) * 1.1) / k, 2412, 120, 225, 0])
    }
    tracks.set(SANTA_HEX, pts)
    meta[SANTA_HEX] = ["SLEI", "NP-HOHO", "", false]
    santa = { hex: SANTA_HEX, cs: "SANTA1", type: "SLEI", reg: "NP-HOHO", mil: false, score: 9999, label: "SUPER RARE", santa: true }
    console.log("Santa is on the radar tonight")
  }
}

// arrivals and departures: same rule as the site (high -> low near the field = arrival, low -> high = departure)
const NEAR_NM = 3, LOW_FT = 400, HIGH_FT = 1500, GAP_S = 900
const HELI = new Set(["R22", "R44", "R66", "EC20", "EC30", "EC35", "EC45", "EC55", "AS50", "AS55", "AS65", "B06", "B407", "B412", "B429", "H125", "H130"])
const events = []
const perHour = new Array(24).fill(0)
const scored = []
for (const [hex, pts] of tracks) {
  const m = meta[hex] || []
  const type = m[0] || "", reg = m[1] || "", cat = m[2] || "", mil = !!m[3]
  const cs = pts.find((p) => p[1])?.[1] || ""
  if (hex === SANTA_HEX) continue
  const r = rarity({ hex, cs, type, reg, cat, mil }, stats, to)
  if (r.score >= 30) scored.push({ hex, cs, type, reg, mil, score: r.score, label: r.label })
  if (cat === "A7" || HELI.has(type)) continue
  let phase = null, prevT = -Infinity
  for (const [t, , lat, lon, alt] of pts) {
    if (t - prevT > GAP_S) phase = null
    prevT = t
    const low = distNm(lat, lon, ap.lat, ap.lon) < NEAR_NM && (alt == null || alt < LOW_FT)
    const high = alt != null && alt > HIGH_FT
    const push = (kind) => { events.push({ t, kind, lat, lon, cs, hex, type }); perHour[localParts(t, ap.tz).hour]++ }
    if (low) { if (phase === "high") push("arr"); phase = "low" }
    else if (high) { if (phase === "low") push("dep"); phase = "high" }
  }
}
events.sort((a, b) => a.t - b.t)
scored.sort((a, b) => b.score - a.score)
// R24_DUMP=file.json: write the day's movements, tracks and runways for other video formats (music.mjs) and stop
if (process.env.R24_DUMP) {
  const { writeFileSync } = await import("node:fs")
  writeFileSync(process.env.R24_DUMP, JSON.stringify({ ap: { code: ap.code, name: ap.name, lat: ap.lat, lon: ap.lon, tz: ap.tz, runways: ap.runways },
    from, to, label, events, meta, tracks: Object.fromEntries([...tracks].map(([h, pts]) => [h, pts.map(([t, , lat, lon, alt]) => [t, lat, lon, alt])])) }))
  console.log("dumped", events.length, "movements to", process.env.R24_DUMP); process.exit(0)
}
const rarest = santa || scored[0] || null
const arrivals = events.filter((e) => e.kind === "arr").length
const departures = events.length - arrivals
const busiest = perHour.indexOf(Math.max(...perHour))
const airlineCount = {}
for (const e of events) { const a = R24.airline(e.cs); if (a) airlineCount[a.name] = (airlineCount[a.name] || 0) + 1 }
const topAirline = Object.entries(airlineCount).sort((x, y) => y[1] - x[1])[0]?.[0]
const hourName = (h) => `${((h + 11) % 12) + 1}${h < 12 ? "am" : "pm"}`
const describe = (p) => {
  if (p.santa) return "Santa's sleigh (SANTA1)"
  const name = R24.typeName(p.type) || "unknown type"
  const who = R24.operator(p.cs, p.reg, p.mil)
  return who ? `${who} ${name}` : name
}
// "First one we've seen at LAX" / "Only 3 seen here in 9 days", from the airport's rarity counts
const sinceDays = stats.since ? Math.max(1, Math.round((to - stats.since) / 86400)) : null
const whyRare = (p) => {
  if (!p || p.santa) return p?.santa ? "Only seen once a year" : ""
  const v = stats.types?.[p.type]?.v
  if (v && sinceDays && v <= 1) return `First one we've seen at ${ap.code}`
  if (v && sinceDays && v < sinceDays) return `Only ${v} seen here in ${sinceDays} days`
  // common enough here, so say why the type itself is special
  const t = p.type
  if (["B741", "B742", "B743", "B744", "B748", "B74S", "B74R"].includes(t)) return "One of the last 4-engine jumbo jets"
  if (t.startsWith("A34")) return "A rare 4-engine Airbus"
  if (t === "A388") return "The world's biggest airliner"
  if (["MD11", "DC10", "L101"].includes(t)) return "A classic 3-engine jet"
  if (["A124", "A225", "IL76", "AN12"].includes(t)) return "A rare heavy freighter"
  return p.mil ? "Military" : ""
}
console.log(`${code} ${label}: ${arrivals} arrivals, ${departures} departures, ${tracks.size} aircraft, busiest ${hourName(busiest)}, rarest ${rarest ? describe(rarest) + " (" + rarest.score + ")" : "-"}`)

// ---------- drawing ----------
const zoom = zoomFor(ap)
const P = projector(ap, zoom)

// ---------- specials: two nights in three ----------
// Spot the plane (find a wide-body; revealed in slow motion), Airline battle (the day's top two airlines race),
// Records (yesterday against every day we've recorded). If tonight's special can't be made (no wide-body,
// no clear rival, no record), the next one in the list is tried; if none fits, it's a normal video.
const SPECIAL_EPOCH = Date.UTC(2026, 10, 29)
const dayN = Math.floor((to * 1000 - SPECIAL_EPOCH) / 86400000)
const ORDER = ["spot", "battle", "records"]
// two nights in three since 8 Dec 2026 (battles and challenges got the most views); before that, one in three
const SPECIALS2 = Date.UTC(2026, 11, 8)
const wanted = santa || process.env.R24_SPECIAL === "none" ? null : process.env.R24_SPECIAL || (
  to * 1000 >= SPECIALS2 ? (dayN % 3 !== 0 ? ORDER[Math.floor((dayN * 2) / 3) % 3] : null)
  : dayN % 3 === 2 ? ORDER[(Math.floor(dayN / 3) + 2) % 3] : null)
// "Boeing 777-300ER" -> "Boeing 777", but keep military names whole: "Lockheed P-3", "Boeing C-17"
const shortType = (type) => (R24.typeName(type) || type).split(/\s+/).slice(0, 2).join(" ").replace(/(\d{3})-\w+$/, "$1")
const SLOW_SIM_S = 8 * 60, SLOW_VIDEO_S = 4
// when is this aircraft best shown in slow motion: on screen, flying, close to the airport
function findSlowAt(hex) {
  let best = Infinity, at = null
  for (const p of tracks.get(hex) || []) {
    const [x, y] = P(p[2], p[3])
    if (x < 60 || x > W - 60 || y < 200 || y > H - 600) continue
    const d = distNm(p[2], p[3], ap.lat, ap.lon) + (p[4] == null ? 100 : 0)
    if (d < best && p[0] - from > SLOW_SIM_S && to - p[0] > SLOW_SIM_S) { best = d; at = p[0] }
  }
  return at
}
// Go-arounds the site detected on this day (netlify/lib/events.mts), with a proper track to show
let goArounds = []
try {
  const ev = await getJSON(`/api/events/${code}`)
  goArounds = (ev.goarounds || []).filter((g) => g.t >= from && g.t <= to && (tracks.get(g.hex) || []).length >= 4)
    // a recognisable airline first (worth ~300 ft), then the lowest, most dramatic one
    .sort((a, b) => (a.low - (R24.airline(a.cs) ? 300 : 0)) - (b.low - (R24.airline(b.cs) ? 300 : 0)))
} catch (e) { console.warn("events unavailable:", String(e)) }
// The rare aircraft the video follows: the rarest one with a proper track on screen (at least 6 one-minute
// positions and a good slow-motion moment). A one-blip fly-over can still be the day's rarest in the description.
const star = santa || scored.find((p) => (tracks.get(p.hex) || []).length >= 6 && findSlowAt(p.hex) != null) || null
if (process.env.R24_SCORE) {
  const st = stats.types?.[star?.type]?.v, sinceD = stats.since ? (to - stats.since) / 86400 : 0
  let rec = null
  try {
    const { days } = await getJSON(`/api/history/${code}`)
    const thisDay = localParts(to - 3600, ap.tz).day, past = days.filter((d) => d.day !== thisDay && d.hours >= 20)
    if (past.length >= 5) rec = 1 + past.filter((d) => d.arrivals + d.departures > arrivals + departures).length
  } catch {}
  const options = [{ kind: "guess", score: 35 }]
  if (goArounds.length) options.push({ kind: "goaround", score: 100 + 10 * Math.min(goArounds.length - 1, 4) + (goArounds[0].low <= 300 ? 10 : 0) })
  if (star && !star.santa) options.push({ kind: "none", score: star.score + (st && st <= 1 ? 40 : st && st < sinceD ? 20 : 0) })
  if (rec === 1) options.push({ kind: "records", score: 90 })
  options.sort((a, b) => b.score - a.score)
  console.log("SCORE " + JSON.stringify({ code, options, flights: arrivals + departures, goArounds: goArounds.length, star: star ? describe(star) : null }))
  process.exit(0)
}
const BIG = ["A388", "B748", "B744", "B77W", "B773", "B772", "B77L", "B78X", "B789", "B788", "A35K", "A359", "A339", "A333", "A332", "B764", "B763"]
let special = null, spot = null, battle = null, record = null, goAround = null, guess = false
// A go-around makes the night's Short whenever there was one (unless a special was asked for by name)
const want = !santa && !process.env.R24_SPECIAL && goArounds.length ? "goaround" : wanted
if (want === "goaround" && goArounds.length) {
  const ga = goArounds[0], m = meta[ga.hex] || []
  goAround = { ...ga, n: goArounds.length, type: ga.type || m[0] || "", reg: ga.reg || m[1] || "", mil: !!m[3] }
  special = "goaround"
} else if (want === "guess") { guess = true; special = "guess" }
for (const kind of !special && ORDER.includes(want) ? [...ORDER.slice(ORDER.indexOf(want)), ...ORDER.slice(0, ORDER.indexOf(want))] : []) {
  if (kind === "spot") {
    for (const t of BIG) {
      for (const [hex, pts] of tracks) {
        const m = meta[hex] || []
        if (m[0] !== t) continue
        const at = findSlowAt(hex)
        if (at) { spot = { hex, type: t, reg: m[1] || "", mil: !!m[3], cs: pts.find((p) => p[1])?.[1] || "", at }; break }
      }
      if (spot) break
    }
  } else if (kind === "battle") {
    const cnt = {}
    for (const e of events) { const a = R24.airline(e.cs); if (a) (cnt[a.icao] ??= { a, n: 0 }).n++ }
    const top = Object.values(cnt).sort((x, y) => y.n - x.n)
    if (top.length >= 2 && top[1].n >= 8) battle = { A: top[0].a, B: top[1].a, nA: top[0].n, nB: top[1].n }
  } else if (kind === "records") {
    try {
      const { days } = await getJSON(`/api/history/${code}`)
      const thisDay = localParts(to - 3600, ap.tz).day
      const past = days.filter((d) => d.day !== thisDay && d.hours >= 20)
      const total = arrivals + departures
      const rank = 1 + past.filter((d) => d.arrivals + d.departures > total).length
      if (past.length >= 3 && rank <= 3) record = { rank, n: past.length + 1, total, best: Math.max(...past.map((d) => d.arrivals + d.departures)) }
    } catch (e) { console.warn("history unavailable:", String(e)) }
  }
  if (spot || battle || record) { special = kind; break }
}
if (santa) special = "santa"
// the aircraft shown in slow motion: the one to spot, or the rarest visitor
const focus = guess ? null : spot || goAround || star
console.log("special:", special || "none", goAround ? `go-around ${goAround.cs} rwy ${goAround.rwy} ${goAround.low} ft` : "", spot ? shortType(spot.type) : battle ? `${battle.A.name} ${battle.nA} v ${battle.B.name} ${battle.nB}` : record ? `#${record.rank} of ${record.n}` : "")
const SPECIAL_BADGE = { goaround: "GO-AROUND OF THE DAY", guess: "GUESS THE AIRPORT", rare: "RARE VISITOR", spot: "SPECIAL · SPOT THE PLANE", battle: "SPECIAL · AIRLINE BATTLE", records: "SPECIAL · RECORD CHECK", santa: "CHRISTMAS EVE SPECIAL" }
const lum = (hex) => { const n = parseInt(String(hex || "#000").slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 }
let inHook = false
let chipFocus = null, chipUntilK = -1, panelY = 1180 // set once the slow-motion moment is known
const colDist = (a, b) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return Math.abs((x >> 16) - (y >> 16)) + Math.abs(((x >> 8) & 255) - ((y >> 8) & 255)) + Math.abs((x & 255) - (y & 255)) }
const brandCol = (a) => (lum(a.bg) < 0.22 ? (lum(a.fg) > 0.5 ? a.fg : "#ffffff") : a.bg)
function fitFont(text, weight, px, maxW) { g.font = `${weight} ${px}px 'DM Sans'`; while (g.measureText(text).width > maxW && px > 30) { px -= 4; g.font = `${weight} ${px}px 'DM Sans'` } return px }
const mapImg = await loadImage(`${root}video/out/${code}-map.png`)
// Dave's sleigh (public/santa/sleigh.svg, 1600x1000, facing left: the way the pass goes)
const SANTA_ART = { img: await loadImage(readFileSync(`${root}public/santa/sleigh.svg`)), facesLeft: true }
const SANTA_FACE = await loadImage(readFileSync(`${root}public/santa/portrait.svg`))
const logo = await loadImage(`${root}public/logo.png`) // 356x88, the site's radar wordmark
const cv = createCanvas(W, H)
const g = cv.getContext("2d")

// tint the map once: brand navy, a touch brighter so land and water read on a phone
const bg = createCanvas(W, H), bgc = bg.getContext("2d")
bgc.drawImage(mapImg, 0, 0)
bgc.globalCompositeOperation = "color"; bgc.fillStyle = TH.tint; bgc.fillRect(0, 0, W, H)
bgc.globalCompositeOperation = "screen"; bgc.fillStyle = TH.lift; bgc.fillRect(0, 0, W, H)
bgc.globalCompositeOperation = "soft-light"; bgc.fillStyle = TH.tint; bgc.fillRect(0, 0, W, H)
bgc.globalCompositeOperation = "source-over"
// a wash of the theme colour, strongest at the top, so each theme reads at a glance
{ const wash = bgc.createLinearGradient(0, 0, 0, H); wash.addColorStop(0, hexA(TH.glow, 0.30)); wash.addColorStop(0.45, hexA(TH.glow, 0.06)); wash.addColorStop(0.8, hexA(TH.glow, 0.10)); wash.addColorStop(1, hexA(TH.glow, 0.22))
  bgc.fillStyle = wash; bgc.fillRect(0, 0, W, H) }
// range rings every 5 nm
const pxPerNm = W / (2 * 14)
bgc.strokeStyle = hexA(TH.accent, 0.30); bgc.lineWidth = 3; bgc.setLineDash([10, 14])
for (const nm of [5, 10, 15, 20, 25]) { bgc.beginPath(); bgc.arc(W / 2, H / 2, nm * pxPerNm, 0, Math.PI * 2); bgc.stroke() }
bgc.setLineDash([])
bgc.fillStyle = hexA(TH.accent, 0.45); bgc.font = "500 24px 'DM Sans'"; bgc.textAlign = "left"
for (const nm of [5, 10, 15]) bgc.fillText(`${nm} nm`, W / 2 + 8, H / 2 - nm * pxPerNm - 8)
// runways
bgc.strokeStyle = "#dfe8f5"; bgc.lineCap = "round"; bgc.lineWidth = 7
for (const rw of ap.runways) { const [ax, ay] = P(...rw.a), [bx, by] = P(...rw.b); bgc.beginPath(); bgc.moveTo(ax, ay); bgc.lineTo(bx, by); bgc.stroke() }
// darken behind the top and bottom panels
let gr = bgc.createLinearGradient(0, 0, 0, 520); gr.addColorStop(0, hexA(TH.bg, 0.95)); gr.addColorStop(1, hexA(TH.bg, 0))
bgc.fillStyle = gr; bgc.fillRect(0, 0, W, 520)
gr = bgc.createLinearGradient(0, H - 560, 0, H); gr.addColorStop(0, hexA(TH.bg, 0)); gr.addColorStop(0.35, hexA(TH.bg, 0.9)); gr.addColorStop(1, hexA(TH.bg, 1))
bgc.fillStyle = gr; bgc.fillRect(0, H - 560, W, 560)

// ---------- day and night ----------
// Sun height at the airport (degrees above the horizon), from the date, time and position.
function sunElevation(t) {
  const d = new Date(t * 1000)
  const doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000
  const decl = (-23.44 * Math.cos(((2 * Math.PI) / 365) * (doy + 10)) * Math.PI) / 180
  const utcH = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600
  const hourAngle = ((utcH + ap.lon / 15 - 12) * 15 * Math.PI) / 180
  const lat = (ap.lat * Math.PI) / 180
  return (Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle)) * 180) / Math.PI
}
// daytime version of the map: the same map, lifted and washed with the theme colour (panels stay dark for the text)
const dayBg = createCanvas(W, H), dbc = dayBg.getContext("2d")
dbc.drawImage(bg, 0, 0)
dbc.globalCompositeOperation = "screen"
{ const lift = dbc.createLinearGradient(0, 0, 0, H)
  lift.addColorStop(0, hexA(TH.glow, 0)); lift.addColorStop(0.24, hexA(TH.glow, 0.34)); lift.addColorStop(0.7, hexA(TH.glow, 0.34)); lift.addColorStop(0.86, hexA(TH.glow, 0))
  dbc.fillStyle = lift; dbc.fillRect(0, 0, W, H)
  const white = dbc.createLinearGradient(0, 0, 0, H)
  white.addColorStop(0, "rgba(255,255,255,0)"); white.addColorStop(0.26, "rgba(255,255,255,0.07)"); white.addColorStop(0.68, "rgba(255,255,255,0.07)"); white.addColorStop(0.84, "rgba(255,255,255,0)")
  dbc.fillStyle = white; dbc.fillRect(0, 0, W, H) }
dbc.globalCompositeOperation = "source-over"
// night version: a little darker than the theme's own
const nightBg = createCanvas(W, H), nbc = nightBg.getContext("2d")
nbc.drawImage(bg, 0, 0); nbc.fillStyle = "rgba(0,4,14,0.35)"; nbc.fillRect(0, 0, W, H)
function drawSky(T) {
  const e = sunElevation(T)
  const day = Math.max(0, Math.min(1, (e + 6) / 14)) // fully dark below -6 deg (end of twilight), full day above 8 deg
  g.drawImage(nightBg, 0, 0)
  if (day > 0) { g.globalAlpha = day; g.drawImage(dayBg, 0, 0); g.globalAlpha = 1 }
  // sunrise and sunset: a warm glow while the sun is near the horizon
  const glow = Math.max(0, 1 - Math.abs(e - 1) / 8)
  if (glow > 0) {
    const sg = g.createLinearGradient(0, 200, 0, H - 450)
    sg.addColorStop(0, "rgba(255,140,70,0)"); sg.addColorStop(0.2, `rgba(255,140,70,${0.32 * glow})`); sg.addColorStop(0.6, `rgba(255,90,120,${0.14 * glow})`); sg.addColorStop(1, "rgba(255,90,120,0)")
    g.globalCompositeOperation = "screen"; g.fillStyle = sg; g.fillRect(0, 200, W, H - 650); g.globalCompositeOperation = "source-over"
  }
}

function colourOf(alt, vr, lat, lon) {
  if (alt == null) return C.gnd
  const near = distNm(lat, lon, ap.lat, ap.lon) < 15
  if (near && alt < 12000 && vr < -300) return C.arr
  if (near && alt < 12000 && vr > 300) return C.dep
  return C.oth
}

// position of an aircraft at time T (linear between one-minute samples), with its trail
function stateAt(pts, T) {
  let lo = 0, hi = pts.length - 1
  if (T < pts[0][0] || T > pts[hi][0] + 120) return null
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pts[mid][0] <= T) lo = mid; else hi = mid - 1 }
  const a = pts[lo], b = pts[lo + 1]
  let lat = a[2], lon = a[3]
  if (b && b[0] - a[0] <= 420) { /* bridges minutes the recorder missed */ const f = (T - a[0]) / (b[0] - a[0]); lat += (b[2] - a[2]) * f; lon += (b[3] - a[3]) * f }
  else if (T - a[0] > 150) return null
  return { i: lo, lat, lon, alt: a[4], gs: a[5], trk: a[6], vr: a[7] }
}

const tracksArr = [...tracks.entries()]
const brandPill = (x, y, s = 1) => { g.drawImage(logo, x, y - 20 * s, 356 * 1.25 * s, 88 * 1.25 * s) }
// candy-cane stripes round the edge of the frame (Christmas only); thin enough not to touch the panels' text
function candyFrame(alpha = 1) {
  if (!XMAS) return
  const B = 26
  g.save(); g.globalAlpha = alpha
  g.beginPath(); g.rect(0, 0, W, H); g.rect(B, B, W - 2 * B, H - 2 * B); g.clip("evenodd")
  g.fillStyle = "#fbfbf6"; g.fillRect(0, 0, W, H)
  g.fillStyle = "#d61f2c"
  for (let x = -H; x < W + H; x += 56) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 28, 0); g.lineTo(x + 28 + H, H); g.lineTo(x + H, H); g.closePath(); g.fill() }
  g.restore()
  g.save(); g.globalAlpha = alpha; g.strokeStyle = "#1f9e5a"; g.lineWidth = 5; g.strokeRect(B + 2, B + 2, W - 2 * B - 4, H - 2 * B - 4); g.restore()
}
// a few soft snowflakes drifting down (title card and end card)
const FLAKES = Array.from({ length: 70 }, (_, i) => ({ x: (i * 397) % W, y: (i * 911) % H, r: 3 + (i % 5) * 1.6, v: 1.2 + (i % 7) * 0.35, w: (i % 3) - 1 }))
function snow(k, alpha = 1) {
  if (!XMAS) return
  g.save(); g.fillStyle = "#ffffff"
  for (const f of FLAKES) { const y = (f.y + k * f.v * 4) % H, x = (f.x + Math.sin((k + f.y) / 20) * 12 + W) % W; g.globalAlpha = alpha * (0.35 + f.r / 20); g.beginPath(); g.arc(x, y, f.r, 0, Math.PI * 2); g.fill() }
  g.restore()
}
const fmtClock = (t) => { const p = localParts(t, ap.tz); return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}` }

function drawMain(T, k, speed = 1) {
  const slow = speed < 0.5
  drawSky(T)
  // trails then aircraft
  const live = []
  for (const [hex, pts] of tracksArr) {
    const s = stateAt(pts, T)
    if (!s) continue
    const col = hex === SANTA_HEX ? "#ffd84d" : colourOf(s.alt, s.vr, s.lat, s.lon)
    // trail: the last 12 minutes, fading out
    let j = s.i, prev = P(s.lat, s.lon)
    g.lineWidth = 4; g.lineCap = "round"
    while (j >= 0 && T - pts[j][0] < TRAIL_S) {
      const p = P(pts[j][2], pts[j][3])
      const fade = 1 - (T - pts[j][0]) / TRAIL_S
      // dark outline first, so the trail stands out on any theme colour
      g.strokeStyle = "#000814"; g.globalAlpha = 0.55 * fade; g.lineWidth = 9
      g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke()
      g.strokeStyle = col; g.globalAlpha = 0.9 * fade; g.lineWidth = 4
      g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke()
      prev = p; j--
    }
    g.globalAlpha = 1
    live.push({ hex, s, col })
  }
  for (const { hex, s, col } of live) {
    const [x, y] = P(s.lat, s.lon)
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue
    if (hex === SANTA_HEX) {
      // heading south-west, so the sleigh faces left; 300 px wide, a gentle bob
      const w = 300, h = w * SANTA_ART.img.height / SANTA_ART.img.width
      g.save(); g.translate(x, y + 6 * Math.sin(k / 5))
      if (!SANTA_ART.facesLeft) g.scale(-1, 1)
      g.shadowColor = "#ffd84d"; g.shadowBlur = 24
      g.drawImage(SANTA_ART.img, -w / 2, -h / 2, w, h); g.restore()
      continue
    }
    const r = s.alt == null ? 5 : 9
    g.fillStyle = "#000814"; g.beginPath(); g.arc(x, y, r + 3, 0, Math.PI * 2); g.fill()
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
    if (focus && hex === focus.hex && slow) {
      const pulse = 26 + 8 * Math.sin(k / 4)
      g.strokeStyle = "#ffd84d"; g.lineWidth = 5; g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.stroke()
    }
  }
  // the rare visitor gets a ring and a name tag wherever it is, so viewers can follow it
  if (!inHook && focus && !spot && !focus.santa && !slow) {
    const f = live.find((l) => l.hex === focus.hex)
    if (f) {
      const [x, y] = P(f.s.lat, f.s.lon)
      if (x > 0 && x < W && y > 480 && y < H - 420) {
        const pulse = 22 + 5 * Math.sin(k / 4)
        g.strokeStyle = "#ffd84d"; g.lineWidth = 5; g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.stroke()
        const t1 = R24.typeName(focus.type) || focus.type, t2 = [R24.operator(focus.cs, focus.reg, focus.mil), focus.reg].filter(Boolean).join(" · ")
        g.font = "700 34px 'DM Sans'"; const w1 = g.measureText(t1).width
        g.font = "500 28px 'DM Sans'"; const w2 = g.measureText(t2).width
        const bw = Math.max(w1, w2) + 36, bh = t2 ? 96 : 58
        const bx = x + 40 + bw < W - 20 ? x + 40 : x - 40 - bw, by = Math.max(490, Math.min(H - 430 - bh, y - bh / 2))
        g.fillStyle = hexA(TH.bg, 0.9); g.fillRect(bx, by, bw, bh)
        g.strokeStyle = "#ffd84d"; g.lineWidth = 3; g.strokeRect(bx, by, bw, bh)
        g.beginPath(); g.moveTo(x + (bx > x ? pulse : -pulse), y); g.lineTo(bx > x ? bx : bx + bw, by + bh / 2); g.stroke()
        g.textAlign = "left"; g.fillStyle = "#ffd84d"; g.font = "700 34px 'DM Sans'"; g.fillText(t1, bx + 18, by + 42)
        if (t2) { g.fillStyle = C.text; g.font = "500 28px 'DM Sans'"; g.fillText(t2, bx + 18, by + 80) }
      }
    }
  }
  // a flash on the runway for each movement in the last few minutes
  for (const e of events) {
    if (e.t > T) break
    const age = (T - e.t) / 300
    if (age > 1) continue
    const [x, y] = P(e.lat, e.lon)
    g.strokeStyle = e.kind === "arr" ? C.arr : C.dep; g.globalAlpha = 1 - age; g.lineWidth = 4
    g.beginPath(); g.arc(x, y, 14 + 50 * age, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1
  }

  if (slow && focus) {
    const a = Math.min(1, (1 - speed) * 1.6)
    g.globalAlpha = a
    const py = panelY, dy = py - 1180 // the panel sits low unless the aircraft is down there, then it moves to the top
    g.fillStyle = hexA(TH.bg, 0.88); g.fillRect(40, py, W - 80, 230)
    g.strokeStyle = "#ffd84d"; g.lineWidth = 4; g.strokeRect(40, py, W - 80, 230)
    g.textAlign = "left"; g.fillStyle = "#ffd84d"; g.font = "700 40px 'DM Sans'"; g.fillText(spot ? "THERE IT IS! · SLOW MOTION" : goAround ? "SLOW MOTION · GO-AROUND" : focus.santa ? "SLOW MOTION · SUPER RARE" : "SLOW MOTION · RARE VISITOR", 80, 1250 + dy)
    g.fillStyle = C.text; g.font = "700 46px 'DM Sans'"
    const who = focus.santa ? "SANTA1 · North Pole" : R24.operator(focus.cs, focus.reg, focus.mil), what = focus.santa ? "R9 reindeer sleigh" : R24.typeName(focus.type) || focus.type
    g.fillText(what, 80, 1316 + dy)
    const sub = goAround ? [who, goAround.cs, goAround.landed ? `went around at ${goAround.low} ft · landed ${fmtClock(goAround.landed)}` : `down to ${goAround.low} ft, then climbs away`].filter(Boolean).join(" · ")
      : [who, focus.reg, spot ? "" : whyRare(focus)].filter(Boolean).join(" · ")
    g.fillStyle = C.muted; g.font = `500 ${fitFont(sub, 500, 36, W - 160)}px 'DM Sans'`; g.fillText(sub, 80, 1370 + dy)
    g.globalAlpha = 1
  }
  // top panel
  brandPill(60, 70)
  g.textAlign = "left"; g.fillStyle = C.text; g.font = "700 76px 'DM Sans'"
  g.fillText(guess ? "Guess the airport" : `${ap.name} Airport`, 60, 250)
  g.fillStyle = C.muted; g.font = "500 38px 'DM Sans'"
  g.fillText(label, 60, 306)
  g.textAlign = "right"; g.fillStyle = C.cyan; g.font = "700 96px 'DM Sans'"
  g.fillText(fmtClock(T), W - 60, 430)
  g.textAlign = "left"; g.fillStyle = C.muted; g.font = "500 30px 'DM Sans'"
  g.fillText("local time", 60, 430)
  if (FOR_NAME) { g.textAlign = "right"; g.fillStyle = "#ffd84d"; g.font = `700 ${fitFont(`for ${FOR_NAME}`, 700, 36, 460)}px 'DM Sans'`; g.fillText(`for ${FOR_NAME}`, W - 60, 120) }

  if (!inHook && guess) {
    const third = Math.min(2, Math.floor((k / normalFrames) * 3))
    const clues = [`CLUE 1: ${(arrivals + departures).toLocaleString("en-NZ")} FLIGHTS A DAY`, `CLUE 2: BUSIEST HOUR ${hourName(busiest).toUpperCase()}–${hourName((busiest + 1) % 24).toUpperCase()}`,
      topAirline ? `CLUE 3: TOP AIRLINE ${topAirline.toUpperCase()}` : `CLUE 3: ${ap.code[0]}_ _`]
    const txt = clues[third]
    g.textAlign = "center"; g.font = `700 ${fitFont(txt, 700, 38, W - 160)}px 'DM Sans'`
    const cw = g.measureText(txt).width + 56
    g.fillStyle = "#ffd84d"; g.fillRect(W / 2 - cw / 2, 480, cw, 64); g.fillStyle = "#1a1300"; g.fillText(txt, W / 2, 526)
  }
  if (!inHook && !battle && chipFocus && k < chipUntilK) {
    const txt = goAround ? `WATCH FOR: GO-AROUND AT ${fmtClock(goAround.t)} · RWY ${goAround.rwy}` : chipFocus.santa ? "WATCH FOR: SANTA'S SLEIGH" : spot ? `FIND THE ${shortType(spot.type).toUpperCase()} · REVEAL COMING` : `WATCH FOR: RARE ${shortType(chipFocus.type).toUpperCase()}`
    g.textAlign = "center"; g.font = `700 ${fitFont(txt, 700, 38, W - 160)}px 'DM Sans'`
    const cw = g.measureText(txt).width + 56, a = 0.85 + 0.15 * Math.sin(k / 6)
    g.globalAlpha = a; g.fillStyle = "#ffd84d"; g.fillRect(W / 2 - cw / 2, 480, cw, 64)
    g.fillStyle = "#1a1300"; g.fillText(txt, W / 2, 526); g.globalAlpha = 1
  }
  if (battle && !inHook) {
    // two airlines racing: bars grow with each one's landings + take-offs so far
    const sofar = (icao) => events.filter((e) => e.t <= T && R24.airline(e.cs)?.icao === icao).length
    const rows = [[battle.A, sofar(battle.A.icao)], [battle.B, sofar(battle.B.icao)]]
    const maxN = Math.max(battle.nA, battle.nB)
    g.fillStyle = hexA(TH.bg, 0.82); g.fillRect(40, 470, W - 80, 170)
    rows.forEach(([a, n], i) => {
      const y = 500 + i * 72, cA = brandCol(battle.A), col = i === 0 ? cA : colDist(brandCol(a), cA) < 120 ? C.cyan : brandCol(a)
      g.textAlign = "left"; g.fillStyle = C.text; g.font = `700 ${fitFont(a.name, 700, 34, 300)}px 'DM Sans'`; g.fillText(a.name, 60, y + 32)
      g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(380, y + 6, W - 380 - 150, 34)
      g.fillStyle = col; g.fillRect(380, y + 6, ((W - 380 - 150) * n) / maxN, 34)
      g.textAlign = "right"; g.fillStyle = C.text; g.font = "700 40px 'DM Sans'"; g.fillText(String(n), W - 60, y + 36)
    })
  }

  // bottom panel: counters and the hour-by-hour chart filling up
  const done = events.filter((e) => e.t <= T)
  const nArr = done.filter((e) => e.kind === "arr").length, nDep = done.length - nArr
  const counter = (x, n, word, col) => {
    g.textAlign = "left"; g.fillStyle = col; g.font = "700 92px 'DM Sans'"; g.fillText(String(n), x, H - 330)
    g.fillStyle = C.text; g.font = "500 34px 'DM Sans'"; g.fillText(word, x, H - 282)
  }
  counter(60, nArr, "landings", C.arr)
  counter(W / 2 + 20, nDep, "take-offs", C.dep)
  const hoursSoFar = new Array(24).fill(0)
  for (const e of done) hoursSoFar[localParts(e.t, ap.tz).hour]++
  const maxH = Math.max(4, ...perHour), bw = (W - 120) / 24
  const nowH = localParts(T, ap.tz).hour
  for (let h = 0; h < 24; h++) {
    const bh = (hoursSoFar[h] / maxH) * 130
    g.fillStyle = h === nowH ? C.cyan : XMAS ? (h % 2 ? "#1f9e5a" : "#d61f2c") : hexA(TH.accent, 0.45)
    g.fillRect(60 + h * bw + 3, H - 90 - bh, bw - 6, bh)
  }
  g.fillStyle = C.muted; g.font = "500 24px 'DM Sans'"
  for (const [h, txt] of [[0, "midnight"], [6, "6am"], [12, "noon"], [18, "6pm"]]) { g.textAlign = "left"; g.fillText(txt, 60 + h * bw + 3, H - 52) }
  g.textAlign = "right"; g.fillText("runway24.live", W - 60, H - 52)
  candyFrame()
}

const QUESTION = guess ? "Did you get it? Comment below" : goAround ? "Ever been on a go-around? Comment below" : battle ? "Who should we race next? Comment below" : santa ? "Where did you see Santa? Comment below" : "Which airport next? Comment below"
function drawOutro(k) {
  const a = Math.min(1, k / (FPS * 0.5))
  g.fillStyle = hexA(TH.bg, a); g.fillRect(0, 0, W, H)
  g.globalAlpha = a
  brandPill(50, 300, 1.6)
  g.textAlign = "left"; g.fillStyle = C.text; g.font = "700 72px 'DM Sans'"
  if (guess) { g.fillStyle = "#ffd84d"; g.font = "700 40px 'DM Sans'"; g.fillText("The answer:", 60, 495); g.fillStyle = C.text; g.font = `700 ${fitFont(`${ap.name} Airport`, 700, 72, W - 120)}px 'DM Sans'`; g.fillText(`${ap.name} Airport`, 60, 570); g.fillStyle = C.muted; g.font = "500 36px 'DM Sans'"; g.fillText(label, 60, 620) }
  else { g.fillText(`${ap.name} Airport`, 60, 500); g.fillStyle = C.muted; g.font = "500 40px 'DM Sans'"; g.fillText(label, 60, 560) }
  const row = (y, big, col, small) => { g.fillStyle = col; g.font = "700 88px 'DM Sans'"; g.fillText(big, 60, y); g.fillStyle = C.text; g.font = "500 38px 'DM Sans'"; g.fillText(small, 60, y + 50) }
  row(740, String(arrivals), C.arr, "landings")
  row(920, String(departures), C.dep, "take-offs")
  if (battle) row(1100, `${battle.nA}–${battle.nB}`, C.cyan, `${battle.A.name} beat ${battle.B.name}`)
  else if (goAround) row(1100, "Go-around", C.cyan, `${fmtClock(goAround.t)} · runway ${goAround.rwy}${goAround.n > 1 ? ` · ${goAround.n} go-arounds that day` : ""}`)
  else if (record) row(1100, record.rank === 1 ? "New record" : `#${record.rank} of ${record.n}`, C.cyan, record.rank === 1 ? `busiest day we've recorded (was ${record.best})` : `busiest days we've recorded (record ${record.best})`)
  else row(1100, hourName(busiest) + "–" + hourName((busiest + 1) % 24), C.cyan, `busiest hour (${perHour[busiest]} movements)`)
  if (spot) { g.fillStyle = "#ffd84d"; g.font = "700 46px 'DM Sans'"; g.fillText("Did you spot it?", 60, 1280); g.fillStyle = C.text; g.font = "500 40px 'DM Sans'"; g.fillText("Tell us in the comments", 60, 1336) }
  else if (goAround) { g.fillStyle = "#ffd84d"; g.font = "700 46px 'DM Sans'"; g.fillText("Went around:", 60, 1280); g.fillStyle = C.text; const d = `${describe(goAround)} · ${goAround.cs}`; g.font = `500 ${fitFont(d, 500, 40, W - 120)}px 'DM Sans'`; g.fillText(d, 60, 1336) }
  else if (star && star !== rarest) { const rv = "Rare visitor" + (whyRare(star) ? " · " + whyRare(star).replace(/^First one/, "first one").replace(/^Only/, "only") : ""); g.fillStyle = "#ffd84d"; g.font = `700 ${fitFont(rv, 700, 46, W - 120)}px 'DM Sans'`; g.fillText(rv, 60, 1280); g.fillStyle = C.text; g.font = "500 40px 'DM Sans'"; g.fillText(describe(star), 60, 1336) }
  else if (rarest) { const rv = "Rarest visitor" + (whyRare(rarest) ? " · " + whyRare(rarest).replace(/^First one/, "first one").replace(/^Only/, "only") : ""); g.fillStyle = "#ffd84d"; g.font = `700 ${fitFont(rv, 700, 46, W - 120)}px 'DM Sans'`; g.fillText(rv, 60, 1280); g.fillStyle = C.text; g.font = "500 40px 'DM Sans'"; g.fillText(describe(rarest), 60, 1336) }
  if (rarest?.santa && !spot) g.drawImage(SANTA_FACE, W - 60 - 170, 1190, 170, 170)
  if (!FOR_NAME && !spot) { g.fillStyle = "#ffd84d"; g.font = `700 ${fitFont(QUESTION, 700, 44, W - 120)}px 'DM Sans'`; g.fillText(QUESTION, 60, 1450) }
  if (FOR_NAME) { const t = BIRTHDAY ? `Happy Birthday, ${FOR_NAME}!` : `Made for ${FOR_NAME}`; g.fillStyle = "#ffd84d"; g.font = `700 ${fitFont(t, 700, 46, W - 120)}px 'DM Sans'`; g.fillText(t, 60, 1450) }
  g.fillStyle = C.cyan; g.font = "700 56px 'DM Sans'"; g.fillText("Watch it live:", 60, 1560)
  g.fillStyle = C.text; g.font = "700 72px 'DM Sans'"; g.fillText("runway24.live", 60, 1645)
  g.fillStyle = C.muted; g.font = "500 38px 'DM Sans'"; g.fillText("Play today's Squawk quiz: runway24.live/squawk", 60, 1720)
  g.fillStyle = C.muted; g.font = "500 26px 'DM Sans'"; g.fillText("Aircraft data: adsb.lol (ODbL) · Map © OpenStreetMap contributors, OpenFreeMap", 60, H - 70)
  g.globalAlpha = 1
  snow(k, a); candyFrame(a)
}

// ---------- preview: one still frame (R24_STILL=fraction of the day) ----------
if (process.env.R24_STILL) {
  const { writeFileSync: wf } = await import("node:fs")
  if (process.env.R24_STILL === "outro") drawOutro(FPS * 2)
  else drawMain(from + Number(process.env.R24_STILL) * (to - from), 999, 1)
  wf(out.replace(/\.mp4$/, ".png"), cv.toBuffer("image/png"))
  console.log("still", out.replace(/\.mp4$/, ".png")); process.exit(0)
}

// ---------- encode ----------
const silentOut = out.replace(/\.mp4$/, ".silent.mp4"), wavOut = out.replace(/\.mp4$/, ".wav")
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
  "-c:v", "libx264", "-preset", "veryfast", "-crf", process.env.R24_CRF || "20", "-pix_fmt", "yuv420p", silentOut], { stdio: ["pipe", "inherit", "inherit"] })
const write = (buf) => new Promise((res) => (ff.stdin.write(buf) ? res() : ff.stdin.once("drain", res)))
// raw pixels without a fresh 8 MB copy each frame; collect garbage now and then (run with --expose-gc)
const pixels = () => (typeof cv.data === "function" ? Buffer.from(cv.data()) : g.getImageData(0, 0, W, H).data)
let written = 0
const frame = async () => { await write(pixels()); if (++written % 30 === 0) globalThis.gc?.() }
const nOut = Math.round(OUTRO_S * FPS), nLoop = Math.round(LOOP_S * FPS)
const span = to - from

// Slow motion for the focus aircraft (the one to spot, or the rarest visitor): 8 minutes around its best
// on-screen moment over 4 seconds, then speed back up.
const slowAt = focus && !SEGMENT_S ? (spot ? spot.at : goAround ? Math.min(to - SLOW_SIM_S - 60, Math.max(from + SLOW_SIM_S + 60, goAround.t)) : findSlowAt(focus.hex)) : null
// The slow-motion window. Normally 8 minutes around the moment, in 4 s of video. A go-around stays in slow motion
// from 2 minutes before it until the same flight lands again (up to 9 s of video), so you see the whole circuit.
let SLOW_A = null, SLOW_B = null, SLOW_V = SLOW_VIDEO_S
if (slowAt != null) {
  SLOW_A = slowAt - SLOW_SIM_S / 2; SLOW_B = slowAt + SLOW_SIM_S / 2
  if (goAround) {
    const cs = (goAround.cs || "").trim()
    const land = events.find((e) => e.kind === "arr" && (e.cs || "").trim() === cs && e.t > goAround.t + 120 && e.t < goAround.t + 45 * 60)
    goAround.landed = land ? land.t : null
    SLOW_A = Math.max(from + 60, goAround.t - 120)
    SLOW_B = Math.min(to - 60, land ? land.t + 45 : goAround.t + 6 * 60)
    SLOW_V = Math.min(9, Math.max(4, Math.round((SLOW_B - SLOW_A) / 120)))
  }
}
console.log("slow motion at", slowAt ? fmtClock(slowAt) : "none")
// put the slow-motion panel low (y 1180) or high (y 520), wherever the aircraft spends less of the slow motion
if (slowAt) {
  let low = 0, high = 0
  for (let t = SLOW_A; t <= SLOW_B; t += 20) {
    const st = stateAt(tracks.get(focus.hex), t); if (!st) continue
    const y = P(st.lat, st.lon)[1]
    if (y > 1140 && y < 1450) low++
    if (y > 480 && y < 790) high++
  }
  if (low > high) panelY = 520
}
// Busy hours play slower and quiet hours (night curfews) race past: the clock speed follows how many
// aircraft are in view, in 10-minute buckets. "weight" is how much screen time each bucket earns.
const BUCKET = 600
const nB = Math.ceil(span / BUCKET) + 1
const load = new Array(nB).fill(0), seen = new Array(nB).fill(0)
for (const [t, rows] of frames) { const b = Math.floor((t - from) / BUCKET); load[b] += rows.filter((r) => r[4] != null).length; seen[b]++ }
const avg = load.map((l, i) => (seen[i] ? l / seen[i] : 0))
const peak = Math.max(1, ...avg)
// 8 Dec 2026: quiet hours race past much faster (floor 0.06, was 0.25), so the night isn't dead air
const weight = avg.map((a) => 0.06 + a / peak) // never fully stops; an empty hour gets ~1/16 the screen time of the busiest
const cum = [0]; for (let i = 0; i < nB; i++) cum.push(cum[i] + weight[i])
const W_at = (t) => { const x = (t - from) / BUCKET, i = Math.min(nB - 1, Math.max(0, Math.floor(x))); return cum[i] + (x - i) * weight[i] }
const t_at = (w) => { let i = 0; while (i < nB - 1 && cum[i + 1] < w) i++; return from + (i + (w - cum[i]) / weight[i]) * BUCKET }
const warp = (t0, t1, f) => t_at(W_at(t0) + f * (W_at(t1) - W_at(t0)))

const times = []
const normalFrames = Math.round((TOTAL_S - HOOK_S - OUTRO_S - (slowAt == null ? 0 : SLOW_V)) * FPS)
if (slowAt == null) {
  for (let k = 0; k < normalFrames; k++) times.push(warp(from, to, k / (normalFrames - 1)))
} else {
  const a = SLOW_A, b = SLOW_B
  const nSlow = SLOW_V * FPS
  const wBefore = W_at(a) - W_at(from), wAfter = W_at(to) - W_at(b)
  const n1 = Math.round((normalFrames * wBefore) / (wBefore + wAfter)), n2 = normalFrames - n1
  for (let k = 0; k < n1; k++) times.push(warp(from, a, k / n1))
  // ease in and out of the slow part so it doesn't jolt
  for (let k = 0; k < nSlow; k++) { const u = k / nSlow; times.push(a + (b - a) * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI) * 0.6)) }
  for (let k = 0; k < n2; k++) times.push(warp(b, to, k / (n2 - 1)))
}
const slowVideo = slowAt == null ? null : (() => { const k0 = times.findIndex((t) => t >= SLOW_A); return { start: k0 / FPS, end: (k0 + SLOW_V * FPS) / FPS } })()
const slowStartK = slowAt == null ? -1 : times.findIndex((t) => t >= SLOW_A)
if (slowStartK >= 0) { chipFocus = focus; chipUntilK = slowStartK }
const slowness = (k) => (slowStartK >= 0 && k >= slowStartK && k < slowStartK + SLOW_V * FPS ? Math.min(1, 0.15 + 2 * Math.abs((k - slowStartK) / (SLOW_V * FPS) - 0.5) ** 2) : 1)
// ---------- cold open: 1.6 s of the busiest hour with the headline, so the first frame stops the scroll ----------
const HOOK_N = Math.round(HOOK_S * FPS)
const busyEvent = events.find((e) => localParts(e.t, ap.tz).hour === busiest) || events[0]
const hookFrom = santa ? to - 22 * 60 + 180 : busyEvent ? busyEvent.t - 300 : from + span / 2 // on Christmas Eve, open on the sleigh
const firstFrame = createCanvas(W, H)
inHook = true
for (let k = 0; k < HOOK_N; k++) {
  drawMain(hookFrom + (k / HOOK_N) * (santa ? 600 : 1800), k, 1)
  // cover the clock and counters (they belong to the main run) and put the headline on top
  g.fillStyle = C.bg; g.fillRect(0, 0, W, 470)
  let gr = g.createLinearGradient(0, 470, 0, 720); gr.addColorStop(0, C.bg); gr.addColorStop(1, hexA(TH.bg, 0))
  g.fillStyle = gr; g.fillRect(0, 470, W, 250)
  g.fillStyle = C.bg; g.fillRect(0, H - 470, W, 470)
  const pop = Math.min(1, k / 6) // headline pops in over the first 0.2 s
  if (special || FOR_NAME || (star && !BIRTHDAY)) {
    g.textAlign = "center"; g.font = "700 34px 'DM Sans'"
    const badge = FOR_NAME && BIRTHDAY ? `🎂 FOR ${FOR_NAME.toUpperCase()}'S BIRTHDAY`.replace("🎂 ", "") : FOR_NAME ? [`MADE FOR ${FOR_NAME.toUpperCase()}`, special && SPECIAL_BADGE[special].replace("SPECIAL · ", "")].filter(Boolean).join(" · ") : SPECIAL_BADGE[special || "rare"]
    g.font = `700 ${fitFont(badge, 700, 34, W - 120)}px 'DM Sans'`
    const bwid = g.measureText(badge).width + 48
    g.fillStyle = "#ffd84d"; g.fillRect(W / 2 - bwid / 2, 96, bwid, 58); g.fillStyle = "#1a1300"; g.fillText(badge, W / 2, 137)
  }
  const [line1, line2] = BIRTHDAY ? ["Happy Birthday!", `${arrivals + departures} flights on your day`]
    : santa ? ["Santa's on", "our radar!"]
    : goAround ? ["Go-around!", `at ${ap.name}`]
    : guess ? ["Guess the", "airport?"]
    : spot ? ["Can you spot", `the ${shortType(spot.type)}?`]
    : battle ? [`${battle.A.name}`, `vs ${battle.B.name}`]
    : record ? [record.rank === 1 ? "Record day!" : `#${record.rank} busiest day`, `${record.total} flights`]
    : star ? ["Spot the rare", shortType(star.type)]
    : [`${arrivals + departures} flights`, `in ${MAIN_S} seconds`]
  g.save(); g.translate(W / 2, 330); g.scale(0.85 + 0.15 * pop, 0.85 + 0.15 * pop)
  const big = special || (star && !BIRTHDAY) // two-line headlines get the bigger second line
  g.textAlign = "center"; g.fillStyle = C.cyan; g.font = `700 ${fitFont(line1, 700, big ? 128 : 168, W - 100)}px 'DM Sans'`; g.fillText(line1, 0, 0)
  g.fillStyle = C.text; g.font = `700 ${fitFont(line2, 700, big ? 92 : 74, W - 100)}px 'DM Sans'`; g.fillText(line2, 0, 104)
  g.restore()
  const sub = goAround ? [R24.operator(goAround.cs, goAround.reg, goAround.mil), shortType(goAround.type), `runway ${goAround.rwy}`].filter(Boolean).join(" · ")
    : guess ? `${(arrivals + departures).toLocaleString("en-NZ")} flights in 24 hours · answer at the end`
    : record ? `${ap.name} Airport · of ${record.n} days we've recorded`
    : !special && !BIRTHDAY && !FOR_NAME && star ? `${arrivals + departures} flights · ${ap.name} Airport · 24 hours in ${MAIN_S} seconds`
    : `${ap.name} Airport · ${label}`
  g.textAlign = "center"; g.fillStyle = C.muted; g.font = `500 ${fitFont(sub, 500, 40, W - 80)}px 'DM Sans'`; g.fillText(sub, W / 2, 540)
  brandPill(W / 2 - 222, H - 300)
  snow(k); candyFrame()
  if (k === 0) firstFrame.getContext("2d").drawImage(cv, 0, 0)
  await frame()
}

inHook = false
const blips = []
let ei = 0
for (let k = 0; k < times.length; k++) {
  while (ei < events.length && events[ei].t <= times[k]) {
    if (events[ei].t >= times[0]) { const [x] = P(events[ei].lat, events[ei].lon); blips.push({ t: (HOOK_N + k) / FPS, kind: events[ei].kind, pan: Math.max(-0.7, Math.min(0.7, (x / W) * 2 - 1)) }) }
    ei++
  }
  drawMain(times[k], k, slowness(k))
  await frame()
  if (k % 150 === 0) process.stdout.write(`\rframe ${k}/${times.length + nOut}`)
}
const lastFrame = createCanvas(W, H); lastFrame.getContext("2d").drawImage(cv, 0, 0)
for (let k = 0; k < nOut; k++) {
  g.drawImage(lastFrame, 0, 0)
  drawOutro(k)
  // loop: the last half second fades into the opening frame
  const into = k - (nOut - nLoop)
  if (into >= 0) { g.globalAlpha = Math.min(1, (into + 1) / nLoop); g.drawImage(firstFrame, 0, 0); g.globalAlpha = 1 }
  await frame()
}
ff.stdin.end()
await new Promise((res, rej) => ff.on("close", (c) => (c ? rej(new Error("ffmpeg " + c)) : res())))
const duration = (HOOK_N + times.length + nOut) / FPS
const slowShifted = slowVideo && { start: slowVideo.start + HOOK_N / FPS, end: slowVideo.end + HOOK_N / FPS }
makeSoundtrack({ duration, blips, slow: slowShifted, outro: (HOOK_N + times.length) / FPS, out: wavOut, seedText: `${code} ${label}` })
await new Promise((res, rej) => spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", silentOut, "-i", wavOut, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out], { stdio: "inherit" })
  .on("close", (c) => (c ? rej(new Error("ffmpeg mux " + c)) : res())))
unlinkSync(silentOut); unlinkSync(wavOut)

const title = santa ? `Santa spotted over ${ap.name} Airport! 🎅 Christmas Eve, 24 hours in ${MAIN_S} seconds`
  : goAround ? `Go-around at ${ap.name} Airport! ✈️ ${[R24.operator(goAround.cs, goAround.reg, goAround.mil), shortType(goAround.type)].filter(Boolean).join(" ")} climbs away from runway ${goAround.rwy}`
  : guess ? `Guess the airport ✈️ ${(arrivals + departures).toLocaleString("en-NZ")} flights in ${MAIN_S} seconds (answer at the end)`
  : spot ? `Can you spot the ${shortType(spot.type)}? ✈️ ${arrivals + departures} flights at ${ap.name} Airport in ${MAIN_S} seconds`
  : battle ? `${battle.A.name} vs ${battle.B.name} at ${ap.name} Airport: who flew more? ✈️ 24 hours in ${MAIN_S} seconds`
  : record ? `${record.rank === 1 ? "Record day" : "#" + record.rank + " busiest day"} at ${ap.name} Airport: ${record.total} flights in ${MAIN_S} seconds ✈️`
  : star ? `Rare ${R24.typeName(star.type) || "visitor"} at ${ap.name} Airport 👀 ${arrivals + departures} flights in ${MAIN_S} seconds`
  : `${arrivals + departures} flights at ${ap.name} Airport in ${MAIN_S} seconds ✈️`
// hashtags: the spotting niche, the airport, what we do, plus the day's busiest airline and the rare visitor
const tagify = (t) => "#" + String(t).replace(/[^\p{L}\d]/gu, "")
// rare visitor as a tag: a nickname when it has one (Hercules, Poseidon), else maker + model (Boeing747, AirbusA380)
const rareWord = (() => {
  if (!rarest) return null
  if (rarest.santa) return "Santa"
  const words = (R24.typeName(rarest.type) || rarest.type).split(/\s+/)
  const last = words.at(-1)
  if (words.length >= 3 && /^[A-Za-z]{4,}$/.test(last)) return last
  return words.slice(0, 2).join("").replace(/-.*$/, "")
})()
// Airports with their own spotting scene get a deeper, researched set. The first three tags show above the
// title on YouTube, so each set leads with the airport. #LHR alone is avoided: it's mostly used for Lahore.
const AIRPORT_TAGS = {
  LHR: ["#Heathrow", "#EGLL", "#planespotting", "#HeathrowAirport", "#LondonHeathrow", "#heathrowplanespotting", "#avgeek",
    "#aviationphotography", "#aviationlovers", "#britishairways", "#planespotter", "#aviationdaily", "#london"],
  AMS: ["#Schiphol", "#EHAM", "#planespotting", "#SchipholAirport", "#AmsterdamSchiphol", "#avgeek", "#aviationlovers",
    "#aviationphotography", "#KLM", "#planespotter", "#amsterdam"],
  MAN: ["#ManchesterAirport", "#EGCC", "#planespotting", "#Manchester", "#avgeek", "#aviationlovers", "#planespotter", "#aviationphotography"],
  JFK: ["#JFK", "#KJFK", "#planespotting", "#JFKAirport", "#NewYork", "#avgeek", "#aviationlovers", "#planespotter", "#NYC"],
  ATL: ["#ATL", "#KATL", "#planespotting", "#AtlantaAirport", "#HartsfieldJackson", "#avgeek", "#Atlanta", "#DeltaAirLines", "#planespotter"],
  DFW: ["#DFW", "#KDFW", "#planespotting", "#DFWAirport", "#Dallas", "#avgeek", "#AmericanAirlines", "#planespotter", "#aviationlovers"],
  DEN: ["#DEN", "#KDEN", "#planespotting", "#DenverAirport", "#Denver", "#avgeek", "#UnitedAirlines", "#planespotter", "#aviationlovers"],
  SAN: ["#SanDiegoAirport", "#KSAN", "#planespotting", "#SanDiego", "#avgeek", "#aviationlovers", "#planespotter", "#LindberghField"],
  BUR: ["#BurbankAirport", "#KBUR", "#planespotting", "#HollywoodBurbank", "#Burbank", "#avgeek", "#aviationlovers", "#planespotter"],
}
const hashtags = (guess ? ["#guesstheairport", "#planespotting", "#avgeek", "#aviationquiz", "#aviationlovers", "#flighttracking", "#shorts"]
  : AIRPORT_TAGS[ap.code]
  ? [...AIRPORT_TAGS[ap.code], ...(santa ? ["#Christmas", "#SantaTracker"] : []), "#flighttracking", topAirline && tagify(topAirline), rareWord && tagify(rareWord), "#shorts"]
  : [...(santa ? ["#Christmas", "#SantaTracker"] : []), "#planespotting", "#avgeek", tagify(ap.name + "Airport"), "#aviationlovers", "#flighttracking", topAirline && tagify(topAirline), rareWord && tagify(rareWord), "#shorts"])
  .filter((t, i, a) => t && a.findIndex((x) => x && x.toLowerCase() === t.toLowerCase()) === i).join(" ")
const description = [
  guess ? `Can you name this airport from its traffic alone? Every landing and take-off on ${label}, sped up into ${MAIN_S} seconds. Answer at the end of the video.`
    : `Every landing and take-off at ${ap.name} Airport (${ap.code}) on ${label}, sped up into ${MAIN_S} seconds.`,
  ``,
  `🛬 ${arrivals} landings  🛫 ${departures} take-offs`,
  `⏰ Busiest hour: ${hourName(busiest)}–${hourName((busiest + 1) % 24)} (${perHour[busiest]} movements)`,
  goAround ? `🔁 Go-around: ${describe(goAround)} (${goAround.cs}) on runway ${goAround.rwy} at ${fmtClock(goAround.t)}. It came down to about ${goAround.low} ft, then climbed away to try again${goAround.landed ? ` and landed safely at ${fmtClock(goAround.landed)}` : ""}. Go-arounds are a normal, safe part of flying.${goAround.n > 1 ? ` ${goAround.n} go-arounds here that day.` : ""}` : null,
  guess ? null : rarest ? `⭐ Rarest visitor: ${describe(rarest)}${rarest.reg ? " (" + rarest.reg + ")" : ""}${whyRare(rarest) ? ". " + whyRare(rarest) + "." : ""}` : null,
  !guess && star && star !== rarest ? `👀 The one we followed: ${describe(star)}${star.reg ? " (" + star.reg + ")" : ""}${whyRare(star) ? ". " + whyRare(star) + "." : ""}` : null,
  !guess && (goAround || star || rarest)?.reg && !(goAround || star || rarest).santa ? `🔎 Its full history: https://runway24.live/aircraft/${encodeURIComponent((goAround || star || rarest).reg)}` : null,
  santa ? `🎅 Merry Christmas from Runway 24 Live! SANTA1 is just for fun, not real flight data. The official Santa tracker is at https://www.noradsanta.org` : null,
  spot ? `👀 Did you spot the ${shortType(spot.type)} before the slow-motion reveal? Tell us in the comments.` : null,
  battle ? `🏁 Airline battle: ${battle.A.name} ${battle.nA} – ${battle.nB} ${battle.B.name}. Who should we race next?` : null,
  record ? `🏆 ${record.rank === 1 ? "The busiest day we've recorded here" : "The #" + record.rank + " busiest day we've recorded"} (${record.n} days so far).` : null,
  guess ? `💬 Did you get it? Tell us in the comments (no spoilers!)` : goAround ? `💬 Ever been on a flight that went around? Tell us in the comments.`
    : !spot && !battle && !santa ? `💬 Which airport should we do next? Tell us in the comments.` : null,
  ``,
  `🎮 Play today's Squawk aviation quiz: https://runway24.live/squawk`,
  ``,
  `${guess ? `Answer: ${ap.name} Airport (${ap.code}). ` : ""}Watch ${ap.name} live, replay any hour and get rare-aircraft alerts: https://runway24.live/${ap.code.toLowerCase()}`,
  ``,
  `Green = arriving, orange = departing, white = passing through.`,
  `Aircraft data from adsb.lol (Open Database License). Map © OpenStreetMap contributors, OpenFreeMap.`,
  ``,
  hashtags,
].filter((l) => l !== null).join("\n")
writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({ airport: code, label, special, from, to, arrivals, departures, aircraft: tracks.size, busiest, rarest, title: title.slice(0, 100), description, theme: TH, whyRare: whyRare(rarest), rarestText: rarest ? describe(rarest) : null, name: ap.name }, null, 2))
console.log(`\nwrote ${out}`)
