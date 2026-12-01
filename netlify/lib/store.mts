import { getStore } from "@netlify/blobs"
import type { Meta, Row } from "./adsb.mts"

// One blob per airport per UTC hour: "AKL/2026-11-29T03"
export type HourBlob = {
  airport: string
  hour: string
  meta: Record<string, Meta>
  frames: [number, Row[]][]
}

// 32 h, so the daily YouTube Short can still read all of yesterday if GitHub starts its job a few hours late
export const RETAIN_HOURS = 32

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
