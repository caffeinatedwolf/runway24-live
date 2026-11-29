import type { Config, Context } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { tracksStore, hourKey } from "../lib/store.mts"

// GET /api/replay/AKL            -> list of hours available
// GET /api/replay/AKL/2026-11-29T03 -> that hour's frames
export default async (req: Request, context: Context) => {
  const code = (context.params.airport ?? "").toUpperCase()
  if (!AIRPORTS[code]) return Response.json({ error: "unknown airport" }, { status: 404 })
  const store = tracksStore()
  const hour = context.params.hour

  if (!hour) {
    const { blobs } = await store.list({ prefix: `${code}/` })
    const hours = blobs.map((b) => b.key.split("/")[1]).sort()
    return Response.json(
      { airport: code, hours, now: Math.round(Date.now() / 1000) },
      { headers: { "netlify-cdn-cache-control": "public, s-maxage=30" } },
    )
  }

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(hour)) {
    return Response.json({ error: "bad hour" }, { status: 400 })
  }
  const data = await store.get(`${code}/${hour}`, { type: "text" })
  if (data === null) return Response.json({ error: "no data" }, { status: 404 })

  // Finished hours never change, so the CDN can keep them for a day.
  const finished = hour < hourKey(Date.now() / 1000)
  return new Response(data, {
    headers: {
      "content-type": "application/json",
      "netlify-cdn-cache-control": finished
        ? "public, s-maxage=86400"
        : "public, s-maxage=30",
    },
  })
}

export const config: Config = { path: ["/api/replay/:airport", "/api/replay/:airport/:hour"] }
