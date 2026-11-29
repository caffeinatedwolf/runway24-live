import { getStore } from "@netlify/blobs"
import type { Meta, Row } from "./adsb.mts"

// One blob per airport per UTC hour: "AKL/2026-11-29T03"
export type HourBlob = {
  airport: string
  hour: string
  meta: Record<string, Meta>
  frames: [number, Row[]][]
}

export const RETAIN_HOURS = 26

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
