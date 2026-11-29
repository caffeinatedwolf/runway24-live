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

export async function fetchSnapshot(ap: Airport): Promise<Snapshot> {
  const url = `https://api.adsb.lol/v2/lat/${ap.lat}/lon/${ap.lon}/dist/${ap.radiusNm}`
  const res = await fetch(url, {
    headers: { "user-agent": "runway24-live (contact via site)" },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`adsb.lol ${res.status}`)
  const data = await res.json()
  const t = Math.round((data.now ?? Date.now()) / 1000)
  const rows: Row[] = []
  const meta: Record<string, Meta> = {}
  for (const a of data.ac ?? []) {
    if (a.lat == null || a.lon == null) continue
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
      (a.flight ?? "").trim() || (a.r ?? "").replace("-", "") || a.hex.toUpperCase(),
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
