import type { Config, Context } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { loadEvents } from "../lib/events.mts"

// GET /api/events/WLG -> go-arounds and diversions at that airport over the last 7 days (newest first)
export default async (_req: Request, context: Context) => {
  const code = String(context.params.code || "").toUpperCase()
  if (!AIRPORTS[code]) return Response.json({ error: "unknown airport" }, { status: 404 })
  const e = await loadEvents(code)
  return Response.json({ airport: code, ...e }, { headers: { "netlify-cdn-cache-control": "public, s-maxage=60, stale-while-revalidate=60" } })
}

export const config: Config = { path: "/api/events/:code" }
