import { getStore } from "@netlify/blobs"
import { AIRPORTS, type Airport } from "./airports.mts"
import { tracksStore, hourKey, readHour, listHours, type HourBlob } from "./store.mts"
import { dailyStore } from "./daily.mts"
// @ts-ignore plain JS module shared with the browser
import { LIVERIES } from "../../public/rarity.mjs"

// Squawk, the daily aviation quiz: five questions a day, the same for everyone, built from our own recordings.
// Generated on the first request of the NZ day and kept, so everyone gets the same set.

export const QUIZ_EPOCH = "2026-11-30" // Daily #1
export const quizStore = () => getStore({ name: "quiz", consistency: "strong" })

export type Question = {
  kind: string
  prompt: string
  options: string[]
  answer: number
  explain: string
  svg?: string // track picture
}
export type Quiz = { day: string; number: number; questions: Question[]; festive?: boolean }

// shared plain-English names (public/airlines.js is a browser script that sets window.R24)
let NAMES: { AIRLINES: Record<string, string[]>; TYPES: Record<string, string> } | null = null
async function names() {
  if (NAMES) return NAMES
  const g = globalThis as any
  g.window ??= {}
  // @ts-ignore browser script
  await import("../../public/airlines.js")
  NAMES = { AIRLINES: g.window.R24.AIRLINES, TYPES: g.window.R24.TYPES }
  return NAMES
}

// Wingspans in metres (same figures as the live map draws).
const SPAN: Record<string, number> = {
  A388: 79.8, B748: 68.4, B744: 64.4, B77W: 64.8, A359: 64.75, A339: 64, B789: 60.1, A333: 60.3, C17: 51.7, B763: 47.6,
  C30J: 40.4, P8: 37.6, B752: 38.1, A21N: 35.8, B38M: 35.9, BCS3: 35.1, E190: 28.7, DH8D: 28.4, AT76: 27.1, CRJ9: 24.9,
  SF34: 21.4, B190: 17.7, BE20: 16.6, C208: 15.9, PC12: 16.3, C172: 11, PA28: 10.7, SR22: 11.7,
}

export function nzDay(t = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t))
}
export const quizNumber = (day: string) => Math.round((Date.parse(day) - Date.parse(QUIZ_EPOCH)) / 86400000) + 1

function rng(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19) }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)]
function shuffle<T>(r: () => number, a: T[]) {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] }
  return b
}
// the right answer plus three wrong ones, shuffled
function mcq(r: () => number, right: string, wrong: string[], rest: Omit<Question, "options" | "answer">): Question | null {
  const ws = shuffle(r, [...new Set(wrong.filter((w) => w && w !== right))]).slice(0, 3)
  if (ws.length < 3) return null
  const options = shuffle(r, [right, ...ws])
  return { ...rest, options, answer: options.indexOf(right) }
}

// ---------- question makers ----------

// "Which airport's traffic is this?" – two hours of real tracks, no map.
async function trackQuestion(r: () => number, now: number): Promise<Question | null> {
  const aps = shuffle(r, Object.values(AIRPORTS))
  for (const ap of aps) {
    const svg = await trackSvg(ap, now, r)
    if (!svg) continue
    const right = ap.name
    const wrong = Object.values(AIRPORTS).map((a) => a.name)
    return mcq(r, right, wrong, {
      kind: "track", prompt: "Which airport's traffic is this? Every line is a real flight from the last day.", svg,
      explain: `That's ${ap.name} (${ap.code}). The runway layout gives it away: ${RUNWAY_HINT[ap.code] || "look at where the lines meet."}`,
    })
  }
  return null
}
const RUNWAY_HINT: Record<string, string> = {
  AKL: "one long runway running south-west to north-east, by the Manukau Harbour.",
  WLG: "one short north-south runway squeezed between two bays.",
  CHC: "a main runway running north-east, crossed by a shorter one.",
  PMR: "a single east-west runway out in farmland.",
  LAX: "four parallel east-west runways, with arrivals lined up from the east.",
  SYD: "two parallel north-south runways plus a third running east-west, the main one reaching out into Botany Bay.",
  MEL: "two runways in a T: a long north-south one and a shorter east-west one.",
  BNE: "two widely spaced parallel runways running north-north-east, beside Moreton Bay.",
  PER: "a long north-north-east runway crossed by a shorter one.",
  SFO: "two pairs of parallel runways crossing each other in an X.",
  LHR: "two long parallel runways running east–west.",
  AMS: "six runways spread around the terminal, including three running north–south.",
  SAN: "a single east–west runway squeezed between the bay and downtown.",
  BUR: "two short runways crossing in an L, tucked against the hills.",
  DEN: "six runways in a pinwheel around the terminal, out on the open plains.",
  DFW: "seven runways: five long parallel north–south runways plus two angled ones.",
  JFK: "two pairs of parallel runways crossing each other, beside Jamaica Bay.",
  ATL: "five long parallel east–west runways, the busiest airfield in the world.",
  MAN: "two long parallel runways running north-east, slightly staggered.",
  SEA: "three parallel north–south runways squeezed side by side between hills.",
  LAS: "two pairs of runways in a cross, right next to the Strip.",
  WSI: "one long runway running north-east, on open farmland west of the city.",
}
async function trackSvg(ap: Airport, now: number, r: () => number) {
  // the busiest two consecutive recorded hours of the last day
  const keys: string[] = []
  for (let t = now - 24 * 3600; t < now - 3600; t += 3600) keys.push(hourKey(t))
  const have = new Set(await listHours(ap.code))
  const usable = keys.filter((k) => have.has(k))
  if (usable.length < 2) return null
  const start = Math.floor(r() * (usable.length - 1))
  const blobs = (await Promise.all(usable.slice(start, start + 2).map((k) => readHour(ap.code, k)))).filter(Boolean) as HourBlob[]
  const tracks = new Map<string, [number, number][]>()
  const R = ap.radiusNm, k = Math.cos((ap.lat * Math.PI) / 180)
  for (const b of blobs) for (const [, rows] of b.frames) for (const row of rows) {
    const x = (row[3] - ap.lon) * 60 * k, y = -(row[2] - ap.lat) * 60
    if (Math.hypot(x, y) > R) continue
    if (!tracks.has(row[0])) tracks.set(row[0], [])
    tracks.get(row[0])!.push([x, y])
  }
  const lines = [...tracks.values()].filter((p) => p.length >= 4).slice(0, 80)
  if (lines.length < 6) return null
  const f = (v: number) => ((v / R) * 100).toFixed(1)
  const paths = lines.map((p) => `M${p.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}`).join("")
  return `<svg viewBox="-100 -100 200 200" xmlns="http://www.w3.org/2000/svg"><circle r="99" fill="#06142c" stroke="#17294a"/><path d="${paths}" fill="none" stroke="#00e5f5" stroke-width="0.8" stroke-opacity="0.55" stroke-linejoin="round"/><text x="-96" y="96" font-size="7" fill="#8b98ad">N ↑</text></svg>`
}

async function airlineCodeQuestion(r: () => number, seen: Set<string>): Promise<Question | null> {
  const { AIRLINES } = await names()
  const withIata = Object.entries(AIRLINES).filter(([, v]) => v[0])
  const pool = withIata.filter(([c]) => seen.has(c))
  const [code, v] = pick(r, pool.length >= 4 ? pool : withIata)
  // wrong answers: other airlines, never one that's really the same (Qantas / QantasLink)
  const wrong = shuffle(r, withIata).filter(([, w]) => w[0] !== v[0] && !w[1].includes(v[1]) && !v[1].includes(w[1])).map(([, w]) => w[1])
  return mcq(r, v[1], wrong, {
    kind: "airline", prompt: `Which airline uses the two-letter code ${v[0]}? (On the map it flies as ${code}.)`,
    explain: `${v[0]} is ${v[1]}. Flight numbers on tickets use the two-letter code; air traffic control uses the three-letter one (${code}).`,
  })
}

async function typeCodeQuestion(r: () => number, seenTypes: string[]): Promise<Question | null> {
  const { TYPES } = await names()
  const pool = seenTypes.filter((t) => TYPES[t])
  const code = pick(r, pool.length ? pool : Object.keys(TYPES))
  const right = TYPES[code]
  const maker = right.split(" ")[0]
  // believable wrong answers: same manufacturer first
  const same = Object.values(TYPES).filter((n) => n.startsWith(maker) && n !== right)
  const other = Object.values(TYPES).filter((n) => !n.includes("helicopter"))
  return mcq(r, right, [...shuffle(r, same).slice(0, 2), ...shuffle(r, other)], {
    kind: "type", prompt: `On the movements board you see the type code ${code}. What aircraft is that?`,
    explain: `${code} is the ${right}. These four-character ICAO type codes are what you'll see in flight data everywhere.`,
  })
}

async function wingspanQ(r: () => number): Promise<Question | null> {
  const { TYPES } = await names()
  const codes = shuffle(r, Object.keys(SPAN).filter((c) => TYPES[c]))
  const chosen: string[] = []
  for (const c of codes) if (chosen.every((d) => Math.abs(SPAN[d] - SPAN[c]) >= 3)) { chosen.push(c); if (chosen.length === 4) break }
  if (chosen.length < 4) return null
  const widest = chosen.reduce((a, b) => (SPAN[a] > SPAN[b] ? a : b))
  const options = shuffle(r, chosen.map((c) => TYPES[c]))
  return {
    kind: "wingspan", prompt: "Which of these has the widest wingspan?", options, answer: options.indexOf(TYPES[widest]),
    explain: chosen.sort((a, b) => SPAN[b] - SPAN[a]).map((c) => `${TYPES[c]} ${SPAN[c].toFixed(1)} m`).join(" · "),
  }
}

async function busiestAirlineQuestion(r: () => number, days: { ap: Airport; s: any }[]): Promise<Question | null> {
  const { AIRLINES } = await names()
  for (const { ap, s } of shuffle(r, days)) {
    const top = Object.entries(s.airlines as Record<string, number>).sort((a, b) => b[1] - a[1])
    if (top.length < 4 || top[0][1] === top[1][1] || top[0][1] < 5) continue
    const nm = (c: string) => AIRLINES[c]?.[1] || c
    if (!AIRLINES[top[0][0]]) continue
    const named = top.slice(1).filter(([c]) => AIRLINES[c]).map(([c]) => nm(c))
    const others = Object.values(AIRLINES).map((v) => v[1])
    const right = nm(top[0][0])
    const wrong = [...new Set([...named, ...shuffle(r, others)])].filter((n) => n !== right).slice(0, 3) // real runners-up first
    return mcq(r, right, wrong, {
      kind: "busiest", prompt: `Which airline had the most arrivals and departures at ${ap.name} yesterday?`,
      explain: `${nm(top[0][0])}, with ${top[0][1]} movements. Next: ${top.slice(1, 3).map(([c, n]) => `${nm(c)} (${n})`).join(", ")}.`,
    })
  }
  return null
}

async function rarestQuestion(r: () => number, days: { ap: Airport; s: any }[]): Promise<Question | null> {
  const { TYPES } = await names()
  for (const { ap, s } of shuffle(r, days)) {
    const rare = (s.rarest || [])[0]
    if (!rare || rare.score < 30 || !TYPES[rare.type]) continue
    // wrong answers: the day's most common types, so the rare one is the odd one out
    const common = Object.entries(s.types as Record<string, number>).sort((a, b) => b[1] - a[1])
      .filter(([t]) => t !== rare.type && TYPES[t]).slice(0, 3).map(([t]) => TYPES[t])
    if (common.length < 3) continue
    return mcq(r, TYPES[rare.type], common, {
      kind: "rarest", prompt: `Which of these was the rarest visitor at ${ap.name} yesterday, by our rarity score?`,
      explain: `The ${TYPES[rare.type]}${rare.reg ? ` (${rare.reg})` : ""} scored ${rare.score} on our rarity scale: ${rare.why}.`,
    })
  }
  return null
}

function liveryQuestion(r: () => number): Question | null {
  const regs = Object.keys(LIVERIES)
  const reg = pick(r, regs)
  const fakes = ["ZK-NZF", "ZK-NZD", "ZK-NZJ", "ZK-OXA", "ZK-OYA", "ZK-NZC", "ZK-OKQ", "ZK-MVA"].filter((x) => x !== reg)
  return mcq(r, reg, fakes, {
    kind: "livery", prompt: `Which Air New Zealand aircraft wears the "${LIVERIES[reg]}"?`,
    explain: `${reg} carries the ${LIVERIES[reg]}. Special liveries score extra on our rarity scale, so watch for it.`,
  })
}

// ---------- Christmas (24-26 December): one festive question, and the page becomes the Christmas Squawk ----------
const XMAS: { prompt: string; right: string; wrong: string[]; explain: string }[] = [
  { prompt: "NORAD's Santa tracking began in 1955 because of what?", right: "A misprinted phone number in a newspaper ad",
    wrong: ["A radar fault over Alaska", "A letter to the President", "A bet between two pilots"],
    explain: "A Sears ad printed the wrong number, and children rang the air defence operations centre instead. Colonel Harry Shoup had his staff tell them where Santa was, and the tradition stuck. Follow it at noradsanta.org." },
  { prompt: "SANTA1 shows up on our radar on Christmas Eve. What's its registration?", right: "NP-HOHO",
    wrong: ["ZK-XMAS", "N-ELF1", "G-RDLF"],
    explain: "NP-HOHO, an R9 reindeer sleigh out of the North Pole. Just for fun: watch for it on the live map around midnight on Christmas Eve." },
  { prompt: "In 'A Visit from St. Nicholas' (1823), how many reindeer pull the sleigh?", right: "Eight",
    wrong: ["Six", "Nine", "Twelve"],
    explain: "Eight: Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Dunder and Blixem (later Donner and Blitzen). Rudolph joined in 1939." },
  { prompt: "Rudolph the Red-Nosed Reindeer was first created for what?", right: "A department store's Christmas giveaway booklet",
    wrong: ["A Disney film", "An airline safety campaign", "A Christmas carol"],
    explain: "Robert L. May wrote Rudolph in 1939 for Montgomery Ward, a US department store chain. The song came ten years later." },
  { prompt: "Which airport serves Rovaniemi, Finland's 'official hometown of Santa Claus'?", right: "RVN",
    wrong: ["HEL", "OUL", "KTT"],
    explain: "Rovaniemi Airport (RVN) sits right by the Arctic Circle and gets a rush of Christmas charter flights every December." },
]
const festiveDay = (day: string) => ["12-24", "12-25", "12-26"].includes(day.slice(5))
function christmasQuestion(r: () => number, day: string): Question | null {
  const x = XMAS[(Number(day.slice(8)) - 24 + XMAS.length) % XMAS.length]
  return mcq(r, x.right, x.wrong, { kind: "christmas", prompt: `🎄 ${x.prompt}`, explain: x.explain })
}

// ---------- the day's quiz ----------
export async function buildQuiz(day: string, now = Date.now() / 1000): Promise<Quiz> {
  const r = rng(`runway24-${day}`)
  // yesterday's summaries for each airport (their local "yesterday")
  const days: { ap: Airport; s: any }[] = []
  const seenAirlines = new Set<string>(), seenTypes: string[] = []
  for (const ap of Object.values(AIRPORTS)) {
    const { blobs } = await dailyStore().list({ prefix: `${ap.code}/` })
    const keys = blobs.map((b) => b.key).sort()
    const key = keys.filter((k) => (keys.length > 1 ? k !== keys[keys.length - 1] : true)).pop() // the last complete day if we have one
    if (!key) continue
    const s = await dailyStore().get(key, { type: "json" }) as any
    if (!s) continue
    days.push({ ap, s })
    for (const c of Object.keys(s.airlines || {})) seenAirlines.add(c)
    for (const t of Object.keys(s.types || {})) seenTypes.push(t)
  }
  const makers: (() => Promise<Question | null>)[] = shuffle(r, [
    () => airlineCodeQuestion(r, seenAirlines),
    () => typeCodeQuestion(r, seenTypes),
    () => wingspanQ(r),
    () => busiestAirlineQuestion(r, days),
    () => rarestQuestion(r, days),
    async () => (r() < 0.35 ? liveryQuestion(r) : null),
    () => airlineCodeQuestion(r, seenAirlines),
    () => typeCodeQuestion(r, seenTypes),
  ])
  const qs: Question[] = []
  const festive = festiveDay(day)
  if (festive) { const x = christmasQuestion(r, day); if (x) qs.push(x) }
  const track = await trackQuestion(r, now).catch(() => null)
  if (track) qs.push(track)
  for (const make of makers) {
    if (qs.length >= 5) break
    const q = await make().catch(() => null)
    if (q && !qs.some((x) => x.prompt === q.prompt)) qs.push(q)
  }
  // fill any gap with more code questions
  for (let i = 0; qs.length < 5 && i < 10; i++) {
    const q = await (i % 2 ? typeCodeQuestion(r, seenTypes) : airlineCodeQuestion(r, seenAirlines))
    if (q && !qs.some((x) => x.prompt === q.prompt)) qs.push(q)
  }
  return { day, number: quizNumber(day), questions: qs.slice(0, 5), ...(festive ? { festive: true } : {}) }
}

export async function todaysQuiz(day = nzDay()): Promise<Quiz> {
  const store = quizStore()
  const have = (await store.get(day, { type: "json" })) as Quiz | null
  if (have) return have
  const q = await buildQuiz(day)
  await store.setJSON(day, q)
  return q
}

// what the browser gets before answering: no answers or explanations
export const publicQuiz = (q: Quiz) => ({
  day: q.day, number: q.number, festive: q.festive || undefined,
  questions: q.questions.map(({ kind, prompt, options, svg }) => ({ kind, prompt, options, svg })),
})
