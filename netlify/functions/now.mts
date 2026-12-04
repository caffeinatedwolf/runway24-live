// /api/now: for the home page and the airport board.
// - airports: aircraft in the air and on the ground at every airport (one blob the recorder writes each minute)
// - rarest: the rarest visitor in the last 7 days across all airports (from each airport's rarity stats)
// One response for any number of airports; the CDN serves it to everyone for a minute.
import { statsStore } from "../lib/store.mts"
import { AIRPORTS } from "../lib/airports.mts"

export default async () => {
  const st = statsStore()
  const now = ((await st.get("now", { type: "json" })) as any) ?? { t: null, airports: {} }
  const weekAgo = Date.now() / 1000 - 7 * 86400
  let rarest: any = null
  await Promise.all(Object.keys(AIRPORTS).map(async (code) => {
    try {
      const s = (await st.get(code, { type: "json" })) as any
      for (const v of s?.top ?? []) if (v.t >= weekAgo && (!rarest || v.score > rarest.score)) rarest = { ...v, airport: code }
    } catch {}
  }))
  return new Response(JSON.stringify({ ...now, rarest }), {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=30",
      "netlify-cdn-cache-control": "public, durable, s-maxage=60",
    },
  })
}

export const config = { path: "/api/now" }
