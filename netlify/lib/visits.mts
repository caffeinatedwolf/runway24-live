import { getStore } from "@netlify/blobs"
import { db } from "./auth.mts"

// Visit reports are parked in Blobs as they arrive (cheap) and moved into the database in one go,
// hourly and whenever the dashboard opens, so the database isn't woken up by every page view.
export const visitsStore = () => getStore({ name: "visits", consistency: "strong" })
export type Visit = { at: string; page: string; cont: boolean; is_new: boolean | null; country: string | null; tz: string | null; local_hour: number | null;
  device: string | null; referrer: string | null; secs: number; airports: string[]; types: string[]; taps: number; features: string[] }

export async function parkVisit(v: Visit) {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  await visitsStore().setJSON(`v/${id}`, v)
}

export async function rollupVisits(max = 800) {
  const { blobs } = await visitsStore().list({ prefix: "v/" })
  if (!blobs.length) return 0
  let moved = 0
  for (const b of blobs.slice(0, max)) {
    const v = (await visitsStore().get(b.key, { type: "json" })) as Visit | null
    if (v) {
      await db().sql`INSERT INTO visits (at, page, cont, is_new, country, tz, local_hour, device, referrer, secs, airports, types, taps, features)
        VALUES (${v.at}::timestamptz, ${v.page}, ${v.cont}, ${v.is_new}, ${v.country}, ${v.tz}, ${v.local_hour}, ${v.device}, ${v.referrer}, ${v.secs},
                ${v.airports}, ${v.types}, ${v.taps}, ${v.features})`
      moved++
    }
    await visitsStore().delete(b.key)
  }
  return moved
}
