import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { fetchSnapshot, type Snapshot } from "../lib/adsb.mts"
import { tracksStore, statsStore, hourKey, pieceKey, readHour, listHours, mergeHour, RETAIN_HOURS, type HourBlob } from "../lib/store.mts"
// @ts-ignore plain JS module shared with the browser
import { updateStats } from "../../public/rarity.mjs"
import { checkAlerts } from "../lib/alerts.mts"

// Runs every minute and takes one snapshot per airport, appended to that
// hour's blob. One quick sample per run keeps compute (and credits) low:
// Netlify bills by run time, so sleeping between extra samples would cost
// ~10x more. The browser interpolates between the one-minute points.
const SAMPLE_OFFSETS_MS = [0]
// Wellington is here because adsb.lol had almost nothing there on 7 Dec (0–1 aircraft at midday); it was on FlyItalyADSB first before
const ITALY_FIRST = new Set(["WLG", "AMS", "LHR", "MAN", "JFK"])

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Each snapshot goes into its 5-minute piece of the hour (see store.mts): one small read and write.
async function saveSnapshots(code: string, snaps: Snapshot[]) {
  const store = tracksStore()
  for (const s of snaps) {
    const key = pieceKey(code, s.t)
    const piece: HourBlob =
      ((await store.get(key, { type: "json" })) as HourBlob | null) ?? { airport: code, hour: hourKey(s.t), meta: {}, frames: [] }
    if (piece.frames.some((f) => f[0] === s.t)) continue
    piece.frames.push([s.t, s.rows])
    Object.assign(piece.meta, s.meta)
    await store.setJSON(key, piece)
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
    : await listHours(code)
  const frames: [number, any[]][] = []
  const meta: Record<string, any> = {}
  for (const h of hours) {
    const b = await readHour(code, h)
    if (!b) continue
    frames.push(...b.frames)
    Object.assign(meta, b.meta)
  }
  frames.sort((a, b) => a[0] - b[0])
  updateStats(stats, frames, meta, now)
  await st.setJSON(code, stats)
  return stats
}

// Once an hour: merge last hour's 5-minute pieces into one blob, and delete recordings older than RETAIN_HOURS.
async function tidy(codes: string[]) {
  const store = tracksStore()
  const now = Date.now() / 1000
  const cutoff = hourKey(now - RETAIN_HOURS * 3600)
  const current = hourKey(now)
  const { blobs } = await store.list()
  await Promise.all(blobs.filter((b) => b.key.split("/")[1] < cutoff).map((b) => store.delete(b.key)))
  // any finished hour that still has pieces (normally just the last one)
  const pending = new Set(blobs.filter((b) => b.key.split("/").length === 3 && b.key.split("/")[1] < current && b.key.split("/")[1] >= cutoff)
    .map((b) => b.key.split("/").slice(0, 2).join("/")))
  for (const k of pending) {
    const [code, hour] = k.split("/")
    if (codes.includes(code)) await mergeHour(code, hour)
  }
}

export default async () => {
  const start = Date.now()
  const codes = Object.keys(AIRPORTS)
  const snaps: Record<string, Snapshot[]> = Object.fromEntries(codes.map((c) => [c, []]))

  for (const offset of SAMPLE_OFFSETS_MS) {
    const wait = start + offset - Date.now()
    if (wait > 0) await sleep(wait)
    await Promise.all(
      codes.map(async (c) => {
        try {
          // A few airports ask FlyItalyADSB first (so adsb.lol never gets all 19 in the same second); the rest ask
          // adsb.lol first. Each falls back to the other. FlyItalyADSB's free key allows 300,000 requests a month:
          // 5 airports x 1 a minute = 216,000, leaving room for fallbacks. (Half the airports was ~430,000: too many.)
          snaps[c].push(await fetchSnapshot(AIRPORTS[c], ITALY_FIRST.has(c) ? "flyitalyadsb" : "adsb.lol"))
        } catch (e) {
          console.error(`fetch ${c} failed:`, e)
        }
      }),
    )
  }

  const tFetch = Date.now()
  await Promise.all(codes.map((c) => saveSnapshots(c, snaps[c])))
  const tSave = Date.now()
  let tStats = tSave

  // A tiny "right now" summary for the airport board (/api/now): one blob for all airports.
  try {
    const airports: Record<string, { air: number; ground: number }> = {}
    for (const c of codes) {
      const last = snaps[c].at(-1)
      if (!last) continue
      const air = last.rows.filter((r: any[]) => r[4] != null).length
      airports[c] = { air, ground: last.rows.length - air }
    }
    await statsStore().setJSON("now", { t: Math.round(Date.now() / 1000), airports })
  } catch (e) {
    console.error("now summary failed:", e)
  }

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
    tStats = Date.now()
    try {
      await checkAlerts(stats)
    } catch (e) {
      console.error("alerts failed:", e)
    }
  }

  if (new Date().getUTCMinutes() === 2) {
    try {
      await tidy(codes)
    } catch (e) {
      console.error("tidy failed:", e)
    }
  }
  // Where the run time (= compute credits) goes, to decide what to trim. One line a run, in the function log.
  const end = Date.now()
  console.log(`timing ms: fetch ${tFetch - start}, save ${tSave - tFetch}, stats ${tStats - tSave}, alerts+tidy ${end - tStats}, total ${end - start}`)
}

export const config: Config = {
  schedule: "* * * * *", // every minute (UTC; time zone doesn't matter here)
}
