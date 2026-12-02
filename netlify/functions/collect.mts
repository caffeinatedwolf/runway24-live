import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { fetchSnapshot, type Snapshot } from "../lib/adsb.mts"
import { tracksStore, statsStore, hourKey, RETAIN_HOURS, type HourBlob } from "../lib/store.mts"
// @ts-ignore plain JS module shared with the browser
import { updateStats } from "../../public/rarity.mjs"
import { checkAlerts } from "../lib/alerts.mts"

// Runs every minute and takes one snapshot per airport, appended to that
// hour's blob. One quick sample per run keeps compute (and credits) low:
// Netlify bills by run time, so sleeping between extra samples would cost
// ~10x more. The browser interpolates between the one-minute points.
const SAMPLE_OFFSETS_MS = [0]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function saveSnapshots(code: string, snaps: Snapshot[]) {
  const store = tracksStore()
  const byHour = new Map<string, Snapshot[]>()
  for (const s of snaps) {
    const h = hourKey(s.t)
    if (!byHour.has(h)) byHour.set(h, [])
    byHour.get(h)!.push(s)
  }
  for (const [hour, list] of byHour) {
    const key = `${code}/${hour}`
    const blob: HourBlob =
      ((await store.get(key, { type: "json" })) as HourBlob | null) ?? {
        airport: code,
        hour,
        meta: {},
        frames: [],
      }
    const seen = new Set(blob.frames.map((f) => f[0]))
    for (const s of list) {
      if (seen.has(s.t)) continue
      blob.frames.push([s.t, s.rows])
      Object.assign(blob.meta, s.meta)
    }
    blob.frames.sort((a, b) => a[0] - b[0])
    await store.setJSON(key, blob)
  }
}

// Fold the last hour or two of recorded frames into the airport's sighting stats.
async function refreshStats(code: string) {
  const st = statsStore()
  const stats = ((await st.get(code, { type: "json" })) as any) ?? {}
  const now = Date.now() / 1000
  // first run: seed from everything still in the 26 h store; afterwards just the last two hours
  const hours = stats.updated
    ? [hourKey(now - 3600), hourKey(now)]
    : (await tracksStore().list({ prefix: `${code}/` })).blobs.map((b) => b.key.split("/")[1]).sort()
  const frames: [number, any[]][] = []
  const meta: Record<string, any> = {}
  for (const h of hours) {
    const b = (await tracksStore().get(`${code}/${h}`, { type: "json" })) as HourBlob | null
    if (!b) continue
    frames.push(...b.frames)
    Object.assign(meta, b.meta)
  }
  frames.sort((a, b) => a[0] - b[0])
  updateStats(stats, frames, meta, now)
  await st.setJSON(code, stats)
  return stats
}

async function cleanup() {
  const store = tracksStore()
  const cutoff = hourKey(Date.now() / 1000 - RETAIN_HOURS * 3600)
  const { blobs } = await store.list()
  await Promise.all(
    blobs
      .filter((b) => b.key.split("/")[1] < cutoff)
      .map((b) => store.delete(b.key)),
  )
}

export default async () => {
  const start = Date.now()
  const codes = Object.keys(AIRPORTS)
  const snaps: Record<string, Snapshot[]> = Object.fromEntries(codes.map((c) => [c, []]))

  for (const offset of SAMPLE_OFFSETS_MS) {
    const wait = start + offset - Date.now()
    if (wait > 0) await sleep(wait)
    await Promise.all(
      codes.map(async (c, i) => {
        try {
          // half the airports ask FlyItalyADSB first, half ask adsb.lol first; each falls back to the other
          snaps[c].push(await fetchSnapshot(AIRPORTS[c], i % 2 ? "flyitalyadsb" : "adsb.lol"))
        } catch (e) {
          console.error(`fetch ${c} failed:`, e)
        }
      }),
    )
  }

  await Promise.all(codes.map((c) => saveSnapshots(c, snaps[c])))

  // Every 5 minutes: update rarity statistics, then check for rare inbound aircraft.
  if (new Date().getUTCMinutes() % 5 === 0) {
    const stats: Record<string, any> = {}
    await Promise.all(codes.map(async (c) => {
      try {
        stats[c] = await refreshStats(c)
      } catch (e) {
        console.error(`stats ${c} failed:`, e)
      }
    }))
    try {
      await checkAlerts(stats)
    } catch (e) {
      console.error("alerts failed:", e)
    }
  }

  if (new Date().getUTCMinutes() === 7) {
    try {
      await cleanup()
    } catch (e) {
      console.error("cleanup failed:", e)
    }
  }
}

export const config: Config = {
  schedule: "* * * * *", // every minute (UTC; time zone doesn't matter here)
}
