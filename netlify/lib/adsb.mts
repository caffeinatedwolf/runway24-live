import type { Airport } from "./airports.mts"

// readsb dbFlags bits: 1 military, 2 interesting, 4 PIA, 8 LADD.
// PIA / LADD aircraft have asked not to be publicly tracked, so we drop them.
const PRIVACY_FLAGS = 4 | 8

// Compact row stored and sent to the browser:
// [hex, callsign, lat, lon, alt (ft, null = on ground), gs (kt), track (deg), vrate (ft/min)]
export type Row = [string, string, number, number, number | null, number, number, number]
// Static info per aircraft: [type, registration, category, military]
export type Meta = [string, string, string, number]

export type Snapshot = { t: number; rows: Row[]; meta: Record<string, Meta> }

const r4 = (n: number) => Math.round(n * 1e4) / 1e4

// ---------- where the data comes from ----------
// adsb.lol is the main source. If it fails and a FlyItalyADSB key is set
// (Netlify environment variable FLYITALY_API_KEY), we ask FlyItalyADSB instead.
// Both return readsb-style records, so everything downstream is the same.

export type Source = "adsb.lol" | "flyitalyadsb"
export type Nearby = { data: any; source: Source }

async function getJSON(url: string, headers: Record<string, string>, timeoutMs: number) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`)
  return res.json()
}

const UA = { "user-agent": "runway24-live (info@runway24.live)" }

// prefer: which source to ask first. The recorder splits the airports between the two sources so
// neither gets 10 requests in the same second (adsb.lol answers "429 too many requests" when it's busy).
export async function fetchNearby(lat: number, lon: number, nm: number, timeoutMs = 8000, prefer: Source = "adsb.lol"): Promise<Nearby> {
  if (prefer === "flyitalyadsb" && process.env.FLYITALY_API_KEY) {
    try { return await fromFlyItaly(lat, lon, nm, timeoutMs) } catch (e) { console.warn("FlyItalyADSB failed, trying adsb.lol:", String(e)) }
    const data = await getJSON(`https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/${nm}`, UA, timeoutMs)
    return { data, source: "adsb.lol" }
  }
  try {
    const data = await getJSON(`https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/${nm}`, UA, timeoutMs)
    return { data, source: "adsb.lol" }
  } catch (e) {
    if (!process.env.FLYITALY_API_KEY) throw e
    console.warn("adsb.lol failed, trying FlyItalyADSB:", String(e))
    return fromFlyItaly(lat, lon, nm, timeoutMs)
  }
}

async function fromFlyItaly(lat: number, lon: number, nm: number, timeoutMs: number): Promise<Nearby> {
  // FlyItalyADSB measures the radius in kilometres
  const km = Math.ceil(nm * 1.852)
  const raw = await getJSON(`https://api.flyitalyadsb.com/v2/lat/${lat}/lon/${lon}/dist/${km}`, { ...UA, "X-Api-Key": process.env.FLYITALY_API_KEY! }, timeoutMs)
  const ac = raw.ac ?? raw.aircraft ?? raw.results ?? (Array.isArray(raw) ? raw : [])
  return { data: { now: raw.now ?? Date.now(), ac }, source: "flyitalyadsb" } // compact() handles seconds or ms
}

// readsb records -> the compact rows the map and recorder use
// For aircraft that don't broadcast their own position (Air Force One, many military jets): if we're still
// hearing it, use its last estimated position (up to 20 minutes old) or the rough area receivers put it in.
// Same privacy rule as compact(): PIA / LADD aircraft are never returned.
// "fix" = a real position (broadcast or worked out by receivers); "area" = only the rough square receivers put it in
export function approxKind(a: any): "fix" | "area" {
  return a?.lat != null || (a?.lastPosition && (a.lastPosition.seen_pos ?? 9999) < 1200) ? "fix" : "area"
}
export function approxRow(a: any): (Row & { length: 8 }) | null {
  if (!a?.hex || ((a.dbFlags ?? 0) & PRIVACY_FLAGS) || (a.seen ?? 99) > 60) return null
  const alt = a.alt_baro === "ground" ? null : Number(a.alt_baro ?? a.alt_geom)
  if (alt == null || !isFinite(alt)) return null
  const lp = a.lastPosition && (a.lastPosition.seen_pos ?? 9999) < 1200 ? a.lastPosition : null
  const lat = a.lat ?? lp?.lat ?? a.rr_lat, lon = a.lon ?? lp?.lon ?? a.rr_lon
  if (lat == null || lon == null) return null
  return [a.hex, (a.flight ?? "").trim() || (a.r ?? "") || a.hex.toUpperCase(), r4(lat), r4(lon), Math.round(alt), Math.round(a.gs ?? 0), Math.round(a.track ?? 0), Math.round(a.baro_rate ?? 0)]
}

export function compact(data: any): Snapshot {
  // adsb.lol gives "now" in milliseconds, FlyItalyADSB in seconds
  const now = Number(data.now ?? Date.now())
  const t = Math.round(now < 1e11 ? now : now / 1000)
  const rows: Row[] = []
  const meta: Record<string, Meta> = {}
  for (const a of data.ac ?? []) {
    if (!a.hex || a.lat == null || a.lon == null) continue
    if ((a.dbFlags ?? 0) & PRIVACY_FLAGS) continue
    const cat: string = a.category ?? ""
    // C0–C7 are surface vehicles, towers and obstacles – not aircraft.
    if (cat.startsWith("C")) continue
    if (a.t === "TWR" || a.t === "GND") continue
    if ((a.seen_pos ?? 0) > 30) continue
    const ground = a.alt_baro === "ground"
    const alt = ground ? null : Math.round(Number(a.alt_baro ?? a.alt_geom ?? 0))
    rows.push([
      a.hex,
      (a.flight ?? "").replace(/@/g, "").trim() || (a.r ?? "").replace("-", "") || a.hex.toUpperCase(),
      r4(a.lat),
      r4(a.lon),
      alt,
      Math.round(a.gs ?? 0),
      Math.round(a.track ?? a.true_heading ?? 0),
      Math.round(a.baro_rate ?? a.geom_rate ?? 0),
    ])
    meta[a.hex] = [a.t ?? "", a.r ?? "", cat, (a.dbFlags ?? 0) & 1]
  }
  return { t, rows, meta }
}

export async function fetchSnapshot(ap: Airport, prefer: Source = "adsb.lol"): Promise<Snapshot> {
  const { data } = await fetchNearby(ap.lat, ap.lon, ap.radiusNm, 8000, prefer)
  return compact(data)
}
