import { AIRPORTS } from "./airports.mts"
import { tracksStore, statsStore, hourKey, readHour, listHours, type HourBlob } from "./store.mts"
// @ts-ignore plain JS module shared with the browser
import { rarity, airlineOf, LIVERIES } from "../../public/rarity.mjs"

// ---------- verifying a sighting against our recordings ----------
const WINDOW_S = 15 * 60       // the aircraft must have been recorded within 15 min of the claimed time
// Any height counts: spotters log overflights too (a 787 at 38,000 ft overhead with its contrail is a real sighting).
// It just has to be one we recorded in this airport's area (the circle on the map) close to that time.

export type Verified = { hex: string; reg: string; type: string; cs: string; cat: string; mil: boolean; t: number; alt: number | null }

export async function verifySighting(airport: string, hex: string, t: number): Promise<Verified | null> {
  if (!AIRPORTS[airport]) return null
  const hours = [...new Set([hourKey(t - WINDOW_S), hourKey(t), hourKey(t + WINDOW_S)])]
  let best: Verified | null = null
  for (const h of hours) {
    const b = await readHour(airport, h)
    if (!b) continue
    for (const [ft, rows] of b.frames) {
      if (Math.abs(ft - t) > WINDOW_S) continue
      const r = rows.find((x) => x[0] === hex)
      if (!r) continue
      const alt = r[4]
      const m = b.meta[hex] || ["", "", "", 0]
      const v = { hex, reg: m[1] || "", type: m[0] || "", cs: r[1], cat: m[2] || "", mil: !!m[3], t: ft, alt }
      if (!best || Math.abs(ft - t) < Math.abs(best.t - t)) best = v
    }
  }
  return best
}

export async function scoreAt(airport: string, v: Verified) {
  const stats = (await statsStore().get(airport, { type: "json" })) as any
  return rarity({ hex: v.hex, cs: v.cs, type: v.type, reg: v.reg, cat: v.cat, mil: v.mil }, stats, v.t)
}

// ---------- collections ----------
type Sighting = { id: number; airport: string; hex: string; reg: string | null; type: string | null; callsign: string | null; airline: string | null;
  military: boolean; seen_at: string; rarity: number; rarity_label: string | null; has_photo: boolean }

const FAMILIES: { id: string; name: string; types: [string, string][] }[] = [
  { id: "wide", name: "Widebody wonders", types: [["B789", "787-9"], ["B788", "787-8"], ["B78X", "787-10"], ["B77W", "777-300ER"], ["B772", "777-200"], ["B77L", "777-200LR/F"],
    ["A359", "A350-900"], ["A35K", "A350-1000"], ["A332", "A330-200"], ["A333", "A330-300"], ["A339", "A330neo"], ["A388", "A380"], ["B744", "747-400"], ["B748", "747-8"], ["B763", "767-300"]] },
  { id: "regional", name: "Kiwi regionals", types: [["AT76", "ATR 72-600"], ["AT75", "ATR 72-500"], ["DH8C", "Dash 8-300"], ["SF34", "Saab 340"], ["B190", "Beech 1900"], ["CVLT", "Convair 580"], ["C208", "Cessna Caravan"]] },
  { id: "airbus", name: "Airbus family", types: [["A319", "A319"], ["A320", "A320"], ["A20N", "A320neo"], ["A321", "A321"], ["A21N", "A321neo"], ["BCS3", "A220-300"], ["A332", "A330-200"],
    ["A333", "A330-300"], ["A339", "A330neo"], ["A359", "A350-900"], ["A35K", "A350-1000"], ["A388", "A380"]] },
  { id: "boeing", name: "Boeing family", types: [["B733", "737-300"], ["B734", "737-400"], ["B737", "737-700"], ["B738", "737-800"], ["B739", "737-900"], ["B38M", "737 MAX 8"], ["B39M", "737 MAX 9"],
    ["B752", "757-200"], ["B763", "767-300"], ["B788", "787-8"], ["B789", "787-9"], ["B78X", "787-10"],
    ["B772", "777-200"], ["B77W", "777-300ER"], ["B77L", "777-200LR/F"], ["B744", "747-400"], ["B748", "747-8"]] },
  { id: "quads", name: "Four-engine legends", types: [["A388", "A380"], ["B744", "747-400"], ["B748", "747-8"], ["A346", "A340-600"], ["A343", "A340-300"], ["C17", "C-17"], ["A400", "A400M"], ["IL76", "Il-76"], ["A124", "An-124"]] },
]

// Airline fleets: the denominator is every airframe of that airline we've recorded, so it grows as we record.
const FLEETS: { id: string; name: string; airline: string; regPrefix?: string }[] = [
  { id: "anz", name: "Air New Zealand fleet", airline: "ANZ", regPrefix: "ZK-" },
  { id: "jst", name: "Jetstar fleet (seen in NZ)", airline: "JST" },
  { id: "qfa", name: "Qantas fleet (seen in NZ)", airline: "QFA" },
]

export const rankFor = (level: number) =>
  level >= 18 ? "Legend" : level >= 12 ? "Chief Pilot" : level >= 8 ? "Senior Captain" : level >= 5 ? "Captain" : level >= 3 ? "First Officer" : "Cadet"

export async function buildHangar(sightings: Sighting[], extra: { santaYears?: number[]; issAirports?: string[] } = {}) {
  const frames = new Set(sightings.map((s) => s.hex))
  const types = new Set(sightings.map((s) => s.type).filter(Boolean))
  const airlines = new Set(sightings.map((s) => s.airline).filter(Boolean))
  const regs = new Set(sightings.map((s) => s.reg).filter(Boolean))

  // points: each distinct airframe counts once, at its best rarity
  const bestByHex = new Map<string, Sighting>()
  for (const s of sightings) if (!bestByHex.has(s.hex) || s.rarity > bestByHex.get(s.hex)!.rarity) bestByHex.set(s.hex, s)
  let points = 0
  for (const s of bestByHex.values()) points += 10 + s.rarity
  points += 5 * sightings.filter((s) => s.has_photo).length
  const level = Math.floor(Math.sqrt(points / 50)) + 1
  const nextAt = 50 * level * level
  // pilot ranks (5 Dec 2026): shown in My Hangar and on the sign-in button once signed in
  const title = rankFor(level)

  // families
  const collections: any[] = FAMILIES.map((f) => ({
    id: f.id, name: f.name, total: f.types.length,
    items: f.types.map(([code, label]) => ({ code, label, got: types.has(code) })),
  }))
  // fleets (from the recorder's airframe list for every airport)
  const allFrames: Record<string, any> = {}
  for (const code of Object.keys(AIRPORTS)) {
    const st = (await statsStore().get(code, { type: "json" })) as any
    for (const [hex, f] of Object.entries(st?.frames || {})) allFrames[hex] = { ...(allFrames[hex] || {}), ...(f as any) }
  }
  for (const fl of FLEETS) {
    const fleet = Object.entries(allFrames)
      .filter(([, f]: any) => f.a === fl.airline && f.r && (!fl.regPrefix || f.r.startsWith(fl.regPrefix)))
      .map(([hex, f]: any) => ({ code: f.r, label: `${f.r} · ${f.ty || ""}`, got: frames.has(hex) || regs.has(f.r) }))
      .sort((a, b) => a.code.localeCompare(b.code))
    if (fleet.length) collections.push({ id: fl.id, name: fl.name, total: fleet.length, items: fleet, growing: true })
  }
  collections.push({
    id: "liveries", name: "Special liveries", total: Object.keys(LIVERIES).length,
    items: Object.entries(LIVERIES).map(([reg, name]) => ({ code: reg, label: `${reg} · ${name}`, got: regs.has(reg) })),
  })
  for (const c of collections) c.have = c.items.filter((i: any) => i.got).length

  // achievements
  const maxR = Math.max(0, ...sightings.map((s) => s.rarity))
  const nzHour = (iso: string) => Number(new Date(iso).toLocaleString("en-NZ", { timeZone: "Pacific/Auckland", hour: "2-digit", hour12: false }))
  const WIDE = new Set(FAMILIES[0].types.map(([c]) => c))
  const badges = [
    { id: "first", name: "Wheels down", desc: "Your first sighting", got: frames.size >= 1 },
    { id: "ten", name: "Ten up", desc: "10 different aircraft", got: frames.size >= 10 },
    { id: "fifty", name: "Half century", desc: "50 different aircraft", got: frames.size >= 50 },
    { id: "hundred", name: "Centurion", desc: "100 different aircraft", got: frames.size >= 100 },
    { id: "heavy", name: "Heavy metal", desc: "Spot a widebody", got: sightings.some((s) => s.type && WIDE.has(s.type)) },
    { id: "rare", name: "Rare find", desc: "Spot something scoring 40+", got: maxR >= 40 },
    { id: "vrare", name: "Very rare find", desc: "Spot something scoring 60+", got: maxR >= 60 },
    { id: "unicorn", name: "Unicorn", desc: "Spot something scoring 80+", got: maxR >= 80 },
    { id: "brass", name: "Top brass", desc: "Spot a military aircraft", got: sightings.some((s) => s.military) },
    { id: "paint", name: "Paint job", desc: "Spot a special livery", got: sightings.some((s) => s.reg && LIVERIES[s.reg]) },
    { id: "photo", name: "Shutterbug", desc: "Add a photo to a sighting", got: sightings.some((s) => s.has_photo) },
    { id: "twocity", name: "Two-city spotter", desc: "Spot at two different airports", got: new Set(sightings.map((s) => s.airport)).size >= 2 },
    { id: "owl", name: "Night owl", desc: "A sighting between 10 pm and 5 am", got: sightings.some((s) => { const h = nzHour(s.seen_at); return h >= 22 || h < 5 }) },
    // Christmas Eve only: tap "I saw him!" on SANTA1's card during his pass over one of our airports
    { id: "santa", name: "Santa spotter", desc: "Saw SANTA1 on Christmas Eve", got: (extra.santaYears || []).length > 0 },
    // tap "I saw it" on the live map's Space Station card during a visible pass (checked against the orbit)
    { id: "iss", name: "Space station spotter", desc: (extra.issAirports || []).length > 1 ? `Saw the ISS from ${extra.issAirports!.length} airports: ${extra.issAirports!.join(", ")}` : (extra.issAirports || []).length ? `Saw the ISS pass over ${extra.issAirports![0]}` : "See the ISS pass over an airport", got: (extra.issAirports || []).length > 0 },
  ]

  const rarest = [...bestByHex.values()].sort((a, b) => b.rarity - a.rarity)[0] || null
  return {
    totals: { aircraft: frames.size, types: types.size, airlines: airlines.size, sightings: sightings.length },
    points, level, title, nextLevelAt: nextAt, levelFrom: 50 * (level - 1) ** 2,
    rarest, collections, badges,
  }
}

export { airlineOf }
