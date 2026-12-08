import { getStore } from "@netlify/blobs"
import type { Meta, Row } from "./adsb.mts"

// One blob per airport per UTC hour: "AKL/2026-11-29T03"
export type HourBlob = {
  airport: string
  hour: string
  meta: Record<string, Meta>
  frames: [number, Row[]][]
}

// 48 h (was 32 until Dec 2026): the "story of the day" Short compares yesterday at every international airport
// at once, 9-12 UTC, and Sydney's whole yesterday is up to ~47 hours old by then
export const RETAIN_HOURS = 48

export function tracksStore() {
  return getStore({ name: "tracks", consistency: "strong" })
}

export function hourKey(t: number): string {
  return new Date(t * 1000).toISOString().slice(0, 13)
}

// Long-lived sighting statistics per airport (rarity engine): "AKL", "WLG"
export function statsStore() {
  return getStore({ name: "stats", consistency: "strong" })
}

// ── Recording layout (since 4 Dec 2026) ──────────────────────────────────────
// The hour being recorded is kept in 5-minute pieces: "AKL/2026-11-29T03/05" holds minutes 05–09.
// The recorder only ever reads and rewrites one small piece, instead of the whole growing hour
// (which by minute 59 at LAX was several hundred KB, read and written every minute).
// Once an hour is over, mergeHour() folds its pieces into the one hour blob "AKL/2026-11-29T03"
// that every reader has always used. readHour() reads either layout.

export function pieceKey(code: string, t: number): string {
  const d = new Date(t * 1000)
  return `${code}/${hourKey(t)}/${String(Math.floor(d.getUTCMinutes() / 5) * 5).padStart(2, "0")}`
}

function merge(code: string, hour: string, parts: (HourBlob | null)[]): HourBlob | null {
  const got = parts.filter(Boolean) as HourBlob[]
  if (!got.length) return null
  const out: HourBlob = { airport: code, hour, meta: {}, frames: [] }
  const seen = new Set<number>()
  for (const p of got) {
    Object.assign(out.meta, p.meta)
    for (const f of p.frames) if (!seen.has(f[0])) { seen.add(f[0]); out.frames.push(f) }
  }
  out.frames.sort((a, b) => a[0] - b[0])
  return out
}

// One hour of recording, whichever way it is stored.
export async function readHour(code: string, hour: string): Promise<HourBlob | null> {
  const store = tracksStore()
  const { blobs } = await store.list({ prefix: `${code}/${hour}` })
  const keys = blobs.map((b) => b.key).filter((k) => k === `${code}/${hour}` || k.startsWith(`${code}/${hour}/`))
  if (!keys.length) return null
  if (keys.length === 1 && keys[0] === `${code}/${hour}`) return (await store.get(keys[0], { type: "json" })) as HourBlob | null
  return merge(code, hour, await Promise.all(keys.map((k) => store.get(k, { type: "json" }) as Promise<HourBlob | null>)))
}

// The hours recorded for an airport, oldest first.
export async function listHours(code: string): Promise<string[]> {
  const { blobs } = await tracksStore().list({ prefix: `${code}/` })
  return [...new Set(blobs.map((b) => b.key.split("/")[1]))].sort()
}

// Fold a finished hour's pieces into its hour blob, then remove the pieces.
export async function mergeHour(code: string, hour: string): Promise<void> {
  const store = tracksStore()
  const { blobs } = await store.list({ prefix: `${code}/${hour}/` })
  if (!blobs.length) return
  const whole = await readHour(code, hour)
  if (!whole) return
  await store.setJSON(`${code}/${hour}`, whole)
  await Promise.all(blobs.map((b) => store.delete(b.key)))
}
