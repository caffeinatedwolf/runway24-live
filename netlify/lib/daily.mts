import { getStore } from "@netlify/blobs"
import { db } from "./auth.mts"
import { AIRPORTS, type Airport } from "./airports.mts"
import { tracksStore, statsStore, hourKey, readHour, listHours, type HourBlob } from "./store.mts"
// @ts-ignore plain JS module shared with the browser
import { rarity, airlineOf } from "../../public/rarity.mjs"

// One summary per airport per local calendar day: "AKL/2026-11-29".
// Built from the recorder's hourly blobs, which are kept for 26 hours, so each day is
// summarised (and re-summarised) while it's in progress and finalised the day after.
// These summaries are what Airport Wrapped adds up, so they are kept for good (~2 KB each).
export function dailyStore() {
  return getStore({ name: "daily", consistency: "strong" })
}

// one aircraft's day at one airport (Aircraft DNA visit log)
export type FrameDay = {
  hex: string; reg: string; type: string; callsigns: string[]; first: number; last: number
  arrivals: number; departures: number; military: boolean; rarity: number
}

export type DaySummary = {
  airport: string
  day: string // local date, YYYY-MM-DD
  final: boolean
  from: number // first recorded second of the day
  to: number // last recorded second
  arrivals: number
  departures: number
  aircraft: number // distinct airframes seen in the area
  military: number // distinct military airframes
  hours: number[] // movements per local hour, 0–23
  airlines: Record<string, number> // movements by airline ICAO code
  types: Record<string, number> // movements by aircraft type
  rarest: { hex: string; reg: string; type: string; cs: string; score: number; label: string; why: string }[]
  frames?: FrameDay[] // not stored in the summary blob; written to the database
}

const NEAR_NM = 3, LOW_FT = 400, HIGH_FT = 1500, SEGMENT_GAP_S = 900
const HELI_TYPES = new Set(["R22", "R44", "R66", "EC20", "EC30", "EC35", "EC45", "EC55", "AS50", "AS55", "AS65", "B06", "B407", "B412", "B429", "H125", "H130"])

function distNm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = (d: number) => (d * Math.PI) / 180
  const dLat = r(lat2 - lat1), dLon = r(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * 3440.065 * Math.asin(Math.sqrt(a))
}

// local calendar date and hour of a unix time at an airport
function localParts(t: number, tz: string) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(t * 1000))
  const g = (k: string) => p.find((x) => x.type === k)!.value
  return { day: `${g("year")}-${g("month")}-${g("day")}`, hour: Number(g("hour")) }
}
export const localDay = (t: number, ap: Airport) => localParts(t, ap.tz).day

// Same arrival/departure rule as the live map: high -> low near the field = arrival, low -> high = departure.
export async function summariseDay(ap: Airport, day: string, now = Date.now() / 1000): Promise<DaySummary | null> {
  // every UTC hour that can overlap this local day (time zones run from -12 to +14)
  const start = Date.parse(`${day}T00:00:00Z`) / 1000 - 14 * 3600
  const keys: string[] = []
  for (let t = start; t < start + 52 * 3600; t += 3600) keys.push(hourKey(t))
  const have = new Set(await listHours(ap.code))
  const blobs = (await Promise.all(keys.filter((k) => have.has(k)).map((k) => readHour(ap.code, k))))
    .filter(Boolean) as HourBlob[]
  const stats = (await statsStore().get(ap.code, { type: "json" })) as any
  return summariseBlobs(ap, day, blobs, stats, now)
}

export function summariseBlobs(ap: Airport, day: string, blobs: HourBlob[], stats: any, now: number): DaySummary | null {

  const meta: Record<string, any> = {}
  const tracks = new Map<string, [number, string, number, number, number | null][]>()
  let from = Infinity, to = 0
  for (const b of blobs) {
    Object.assign(meta, b.meta)
    for (const [t, rows] of b.frames) {
      if (localDay(t, ap) !== day) continue
      from = Math.min(from, t); to = Math.max(to, t)
      for (const r of rows) {
        if (!tracks.has(r[0])) tracks.set(r[0], [])
        tracks.get(r[0])!.push([t, r[1], r[2], r[3], r[4]])
      }
    }
  }
  if (!tracks.size) return null

  const s: DaySummary = {
    airport: ap.code, day, final: false, from, to, arrivals: 0, departures: 0, aircraft: tracks.size, military: 0,
    hours: new Array(24).fill(0), airlines: {}, types: {}, rarest: [],
  }
  const scored: DaySummary["rarest"] = []
  const frames: FrameDay[] = []
  for (const [hex, pts] of tracks) {
    pts.sort((a, b) => a[0] - b[0])
    const m = meta[hex] || []
    const type = m[0] || "", reg = m[1] || "", cat = m[2] || "", mil = !!m[3]
    if (mil) s.military++
    const cs = pts.find((p) => p[1])?.[1] || ""
    const r = rarity({ hex, cs, type, reg, cat, mil }, stats, now)
    const fd: FrameDay = { hex, reg, type, callsigns: [...new Set(pts.map((p) => p[1]).filter(Boolean))].slice(0, 12),
      first: pts[0][0], last: pts[pts.length - 1][0], arrivals: 0, departures: 0, military: mil, rarity: r.score }
    frames.push(fd)
    if (r.score > 0) scored.push({ hex, reg, type, cs, score: r.score, label: r.label, why: r.reasons.find((x: string) => !/type worldwide|less common type/.test(x)) || r.reasons[0] || "" })
    if (cat === "A7" || HELI_TYPES.has(type)) continue

    let phase: string | null = null, prevT = -Infinity
    const count = (t: number) => {
      s.hours[localParts(t, ap.tz).hour]++
      const al = airlineOf(cs)
      if (al) s.airlines[al] = (s.airlines[al] || 0) + 1
      if (type) s.types[type] = (s.types[type] || 0) + 1
    }
    for (const [t, , lat, lon, alt] of pts) {
      if (t - prevT > SEGMENT_GAP_S) phase = null
      prevT = t
      const low = distNm(lat, lon, ap.lat, ap.lon) < NEAR_NM && (alt == null || alt < LOW_FT)
      const high = alt != null && alt > HIGH_FT
      if (low) { if (phase === "high") { s.arrivals++; fd.arrivals++; count(t) } phase = "low" }
      else if (high) { if (phase === "low") { s.departures++; fd.departures++; count(t) } phase = "high" }
    }
  }
  s.rarest = scored.sort((a, b) => b.score - a.score).slice(0, 5)
  s.frames = frames
  // the day is over (in local time) and its last hour is safely recorded
  s.final = localDay(now - 2 * 3600, ap) > day
  return s
}

// ---------- Daily globe archive (6 Dec 2026) ----------
// When a local day is finished, keep its flight paths for good: one small blob per airport per day, enough to
// draw that day's "globe" for print (birthday shirts) with its real counts. Points thinned to one a minute,
// positions to 4 decimals (~10 m), altitude to the nearest 100 ft: roughly 100-600 KB a day per airport.
export function archiveStore() {
  return getStore({ name: "archive", consistency: "strong" })
}
export async function archiveDay(ap: Airport, day: string, summary: DaySummary) {
  const start = Date.parse(`${day}T00:00:00Z`) / 1000 - 14 * 3600
  const keys: string[] = []
  for (let t = start; t < start + 52 * 3600; t += 3600) keys.push(hourKey(t))
  const have = new Set(await listHours(ap.code))
  const blobs = (await Promise.all(keys.filter((k) => have.has(k)).map((k) => readHour(ap.code, k)))).filter(Boolean) as HourBlob[]
  const paths: Record<string, number[][]> = {}, last: Record<string, number> = {}
  for (const b of blobs) for (const [t, rows] of b.frames as any[]) {
    if (t < summary.from || t > summary.to) continue
    for (const r of rows) {
      if (r[2] == null || r[3] == null) continue
      if (last[r[0]] && t - last[r[0]] < 60) continue
      last[r[0]] = t
      ;(paths[r[0]] ||= []).push([Math.round(r[2] * 1e4) / 1e4, Math.round(r[3] * 1e4) / 1e4, r[4] == null ? -1 : Math.round(r[4] / 100)])
    }
  }
  for (const k of Object.keys(paths)) if (paths[k].length < 3) delete paths[k]
  const ev = ((await statsStore().get(`events/${ap.code}`, { type: "json" })) as any) ?? { goarounds: [] }
  const goArounds = (ev.goarounds || []).filter((g: any) => g.t >= summary.from && g.t <= summary.to).length
  await archiveStore().setJSON(`${ap.code}/${day}`, {
    airport: ap.code, day, from: summary.from, to: summary.to,
    flights: summary.arrivals + summary.departures, arrivals: summary.arrivals, departures: summary.departures,
    goArounds, aircraft: Object.keys(paths).length, paths, // [lat, lon, alt in hundreds of ft (-1 unknown)]
  })
}

// Hourly: refresh today's summary and finish yesterday's. New airports are picked up automatically.
export async function refreshDailySummaries(now = Date.now() / 1000) {
  const store = dailyStore()
  await Promise.all(Object.values(AIRPORTS).map(async (ap) => {
    for (const day of [localDay(now - 86400, ap), localDay(now, ap)]) {
      const key = `${ap.code}/${day}`
      const old = (await store.get(key, { type: "json" })) as DaySummary | null
      if (old?.final) continue
      try {
        const s = await summariseDay(ap, day, now)
        if (!s) continue
        const { frames, ...summary } = s
        await store.setJSON(key, summary)
        if (frames?.length) await saveFrameDays(ap.code, day, frames)
        if (summary.final) await archiveDay(ap, day, summary as DaySummary).catch((e) => console.error(`archive ${key} failed:`, e))
      } catch (e) {
        console.error(`daily ${key} failed:`, e)
      }
    }
  }))
}

// Add up a run of days (inclusive) for Airport Wrapped.
export async function wrapAirport(code: string, fromDay: string, toDay: string) {
  const store = dailyStore()
  const { blobs } = await store.list({ prefix: `${code}/` })
  const days = blobs.map((b) => b.key.split("/")[1]).filter((d) => d >= fromDay && d <= toDay).sort()
  const list = (await Promise.all(days.map((d) => store.get(`${code}/${d}`, { type: "json" }) as Promise<DaySummary | null>))).filter(Boolean) as DaySummary[]
  const out = {
    airport: code, days: list.length, firstDay: list[0]?.day || null, lastDay: list.at(-1)?.day || null,
    arrivals: 0, departures: 0, movements: 0, aircraftDays: 0, military: 0,
    hours: new Array(24).fill(0), airlines: {} as Record<string, number>, types: {} as Record<string, number>,
    busiestDay: null as null | { day: string; movements: number },
    rarest: [] as DaySummary["rarest"],
  }
  const best = new Map<string, DaySummary["rarest"][number] & { day: string }>()
  for (const d of list) {
    out.arrivals += d.arrivals; out.departures += d.departures; out.military += d.military; out.aircraftDays += d.aircraft
    const mv = d.arrivals + d.departures
    if (!out.busiestDay || mv > out.busiestDay.movements) out.busiestDay = { day: d.day, movements: mv }
    d.hours.forEach((n, i) => (out.hours[i] += n))
    for (const [k, n] of Object.entries(d.airlines)) out.airlines[k] = (out.airlines[k] || 0) + n
    for (const [k, n] of Object.entries(d.types)) out.types[k] = (out.types[k] || 0) + n
    for (const r of d.rarest) if (!best.has(r.hex) || r.score > best.get(r.hex)!.score) best.set(r.hex, { ...r, day: d.day })
  }
  out.movements = out.arrivals + out.departures
  out.rarest = [...best.values()].sort((a, b) => b.score - a.score).slice(0, 5)
  const top = (o: Record<string, number>, n: number) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ code: k, count: v }))
  return { ...out, topAirlines: top(out.airlines, 5), topTypes: top(out.types, 5), airlines: undefined, types: undefined,
    airlineCount: Object.keys(out.airlines).length, typeCount: Object.keys(out.types).length }
}

// Upsert the day's visit log in chunks (LAX sees ~1,500 aircraft a day).
export async function saveFrameDays(airport: string, day: string, frames: FrameDay[]) {
  const iso = (t: number) => new Date(t * 1000).toISOString()
  for (let i = 0; i < frames.length; i += 500) {
    const c = frames.slice(i, i + 500)
    await db().sql`
      INSERT INTO airframe_days (hex, airport, day, reg, type, callsigns, first_seen, last_seen, arrivals, departures, military, rarity)
      SELECT u.hex, ${airport}, ${day}::date, u.reg, u.type, u.cs, u.f, u.l, u.a, u.d, u.m, u.r
      FROM unnest(${c.map((f) => f.hex)}::text[], ${c.map((f) => f.reg)}::text[], ${c.map((f) => f.type)}::text[],
                  ${c.map((f) => f.callsigns.join(","))}::text[], ${c.map((f) => iso(f.first))}::timestamptz[],
                  ${c.map((f) => iso(f.last))}::timestamptz[], ${c.map((f) => f.arrivals)}::int[], ${c.map((f) => f.departures)}::int[],
                  ${c.map((f) => f.military)}::boolean[], ${c.map((f) => f.rarity)}::int[])
        AS u(hex, reg, type, cs, f, l, a, d, m, r)
      ON CONFLICT (hex, airport, day) DO UPDATE SET
        reg = EXCLUDED.reg, type = EXCLUDED.type, callsigns = EXCLUDED.callsigns, first_seen = EXCLUDED.first_seen,
        last_seen = EXCLUDED.last_seen, arrivals = EXCLUDED.arrivals, departures = EXCLUDED.departures,
        military = EXCLUDED.military, rarity = GREATEST(airframe_days.rarity, EXCLUDED.rarity)`
  }
}
