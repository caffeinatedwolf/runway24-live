// /api/now: how many aircraft are in the air and on the ground at every airport, for the airport board.
// The recorder writes one small "now" blob each minute (collect.mts), so this is one read for any number of airports,
// and the CDN serves it to everyone for a minute.
import { statsStore } from "../lib/store.mts"

export default async () => {
  const now = await statsStore().get("now", { type: "json" })
  return new Response(JSON.stringify(now ?? { t: null, airports: {} }), {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=30",
      "netlify-cdn-cache-control": "public, durable, s-maxage=60",
    },
  })
}

export const config = { path: "/api/now" }
