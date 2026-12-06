import type { Airport } from "./airports.mts"
import type { Meta, Row } from "./adsb.mts"
import { pieceKey, statsStore, tracksStore, type HourBlob } from "./store.mts"
import { distNm, bearing, lookupRoute } from "./alerts.mts"

// Go-arounds and diversions, found in our own recordings (scanned every 5 minutes, last ~15 minutes).
//
// Go-around: an aircraft on approach (lined up with a runway, heading in, within ~6 nm, low and descending)
// that bottoms out and climbs at least 600 ft again without touching the ground.
// Diversion: an airline flight that lands here although its published route ends somewhere else.
export type GoAround = { t: number; hex: string; cs: string; type: string; reg: string; rwy: string; low: number }
export type Diversion = { t: number; hex: string; cs: string; type: string; reg: string; from?: string; to: string; toCity?: string }
export type Events = { goarounds: GoAround[]; diversions: Diversion[] }

const KEEP_DAYS = 7
const DIVERSIONS_ON = false
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
const eventsKey = (code: string) => `events/${code}`

export async function loadEvents(code: string): Promise<Events> {
  const e = ((await statsStore().get(eventsKey(code), { type: "json" })) as Events | null) ?? { goarounds: [], diversions: [] }
  return DIVERSIONS_ON ? e : { ...e, diversions: [] }
}

// the last three 5-minute pieces (current one included)
async function recent(code: string, now: number) {
  const keys = [...new Set([0, 300, 600].map((s) => pieceKey(code, now - s)))]
  const parts = (await Promise.all(keys.map((k) => tracksStore().get(k, { type: "json" }) as Promise<HourBlob | null>))).filter(Boolean) as HourBlob[]
  const meta: Record<string, Meta> = {}
  const series = new Map<string, { t: number; r: Row }[]>()
  for (const p of parts) {
    Object.assign(meta, p.meta)
    for (const [t, rows] of p.frames) for (const r of rows) {
      if (!series.has(r[0])) series.set(r[0], [])
      series.get(r[0])!.push({ t, r })
    }
  }
  for (const s of series.values()) s.sort((a, b) => a.t - b.t)
  return { meta, series }
}

function runwayFor(ap: Airport, trk: number) {
  let best: { name: string; d: number } | null = null
  for (const rw of ap.runways) {
    for (const [name, hdg] of [[rw.ends[0], rw.bearing], [rw.ends[1], (rw.bearing + 180) % 360]] as [string, number][]) {
      const d = angDiff(trk, hdg)
      if (!best || d < best.d) best = { name, d }
    }
  }
  return best
}

export function findGoArounds(ap: Airport, meta: Record<string, Meta>, series: Map<string, { t: number; r: Row }[]>): GoAround[] {
  const elev = ap.elev ?? 0
  const out: GoAround[] = []
  for (const [hex, pts] of series) {
    const m = meta[hex] || ["", "", "", 0]
    // light aircraft fly practice circuits and touch-and-gos all day; helicopters hover and climb
    if (m[2] === "A1" || m[2] === "A7" || /^(EC|R4|R22|R44|R66|B06|AS50|H\d\d|EC\d\d|S76|A109|A139|B429)/.test(m[0])) continue
    const air = pts.filter((p) => p.r[4] != null)
    if (air.length < 4) continue
    // lowest airborne point near the field
    let lo = -1
    for (let i = 0; i < air.length; i++) {
      const [, , lat, lon, alt] = air[i].r
      if (alt! > elev + 1800 || distNm(lat, lon, ap.lat, ap.lon) > 6) continue
      if (lo < 0 || alt! < air[lo].r[4]!) lo = i
    }
    if (lo <= 0 || lo >= air.length - 1) continue
    const low = air[lo]
    const [, cs, lat, lon, alt, , trk] = low.r
    // coming in: higher before, descending, heading towards the field and lined up with a runway
    const before = air.slice(0, lo).filter((p) => low.t - p.t <= 240)
    if (!before.some((p) => p.r[4]! >= alt! + 300)) continue
    const toField = bearing(lat, lon, ap.lat, ap.lon)
    if (distNm(lat, lon, ap.lat, ap.lon) > 1 && angDiff(trk, toField) > 50) continue
    const rwy = runwayFor(ap, trk)
    if (!rwy || rwy.d > 25) continue
    // then back up by 600 ft+, never on the ground in between
    const after = pts.filter((p) => p.t > low.t && p.t - low.t <= 300)
    const cut = after.findIndex((p) => p.r[4] == null)
    const airAfter = cut < 0 ? after : after.slice(0, cut)
    if (!airAfter.some((p) => p.r[4]! >= alt! + 600)) continue
    // 7 Dec 2026: some 'go-arounds' bottomed out at 0 ft: a touch-and-go or a landing whose transponder still
    // said airborne, not a missed approach. A real go-around turns round in the air, at flying speed.
    if (alt! - elev < 50) continue
    if (low.r[5] > 0 && low.r[5] < 90) continue
    // was on the ground here shortly before = a departure, not a go-around
    if (pts.some((p) => p.r[4] == null && p.t < low.t && low.t - p.t < 600)) continue
    out.push({ t: low.t, hex, cs, type: m[0], reg: m[1], rwy: rwy.name, low: Math.max(0, Math.round((alt! - elev) / 50) * 50) })
  }
  return out
}

async function findDiversions(ap: Airport, meta: Record<string, Meta>, series: Map<string, { t: number; r: Row }[]>, known: Set<string>): Promise<Diversion[]> {
  const out: Diversion[] = []
  const here = new Set([ap.code, ap.icao])
  for (const [hex, pts] of series) {
    // just landed: airborne close in, then on the ground
    const g = pts.findIndex((p, i) => i > 0 && p.r[4] == null && pts[i - 1].r[4] != null)
    if (g < 0) continue
    const prev = pts[g - 1]
    if (distNm(prev.r[2], prev.r[3], ap.lat, ap.lon) > 5) continue
    const cs = pts[g].r[1]
    if (!/^[A-Z]{3}\d{1,4}[A-Z]{0,2}$/.test(cs)) continue // airline flights only
    const id = `${hex}:${Math.floor(pts[g].t / 3600)}`
    if (known.has(id)) continue
    const route = await lookupRoute(cs)
    if (!route?.dest || !route.origin) continue
    if (here.has(route.dest.iata) || here.has(route.dest.icao) || here.has(route.origin.iata)) continue
    const m = meta[hex] || ["", "", "", 0]
    out.push({ t: pts[g].t, hex, cs, type: m[0], reg: m[1], from: route.origin.iata, to: route.dest.iata || route.dest.icao, toCity: route.dest.city })
  }
  return out
}

// Scan one airport; returns only the events that are new since the last scan.
export async function scanAirport(ap: Airport, now = Math.floor(Date.now() / 1000)): Promise<Events> {
  const { meta, series } = await recent(ap.code, now)
  const ev = await loadEvents(ap.code)
  const seenGa = new Set(ev.goarounds.map((g) => `${g.hex}:${Math.floor(g.t / 900)}`))
  const ga = findGoArounds(ap, meta, series).filter((g) => {
    const k = `${g.hex}:${Math.floor(g.t / 900)}`, k2 = `${g.hex}:${Math.floor(g.t / 900) - 1}`
    return !seenGa.has(k) && !seenGa.has(k2) && !ev.goarounds.some((x) => x.hex === g.hex && Math.abs(x.t - g.t) < 600)
  })
  const seenDv = new Set(ev.diversions.map((d) => `${d.hex}:${Math.floor(d.t / 3600)}`))
  // Diversions are switched off for now: published routes (adsbdb) are too often out of date in the US
  // (first hour live: 35 "diversions" at 8 US airports, almost all ordinary flights). Back on once we
  // have a route source we can trust, e.g. checking the flight's own departure airport in our recordings.
  const dv: Diversion[] = DIVERSIONS_ON ? await findDiversions(ap, meta, series, seenDv) : []
  if (ga.length || dv.length) {
    const cutoff = now - KEEP_DAYS * 86400
    await statsStore().setJSON(eventsKey(ap.code), {
      goarounds: [...ga, ...ev.goarounds].filter((g) => g.t > cutoff).sort((a, b) => b.t - a.t).slice(0, 300),
      diversions: [...dv, ...ev.diversions].filter((d) => d.t > cutoff).sort((a, b) => b.t - a.t).slice(0, 200),
    })
  }
  return { goarounds: ga, diversions: dv }
}
