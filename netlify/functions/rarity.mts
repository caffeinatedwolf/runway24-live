import type { Config, Context } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { statsStore } from "../lib/store.mts"

// GET /api/rarity/AKL -> sighting stats used by the rarity engine in the browser
export default async (req: Request, context: Context) => {
  const code = (context.params.airport ?? "").toUpperCase()
  if (!AIRPORTS[code]) return Response.json({ error: "unknown airport" }, { status: 404 })
  const data = await statsStore().get(code, { type: "text" })
  return new Response(data ?? "{}", {
    headers: { "content-type": "application/json", "netlify-cdn-cache-control": "public, s-maxage=120" },
  })
}

export const config: Config = { path: "/api/rarity/:airport" }
