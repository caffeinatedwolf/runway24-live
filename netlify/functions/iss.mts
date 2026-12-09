import type { Config } from "@netlify/functions"
import { getTle } from "../lib/iss.mts"

// The International Space Station's orbit (two-line elements) for the live map's ISS passes (#82).
// From CelesTrak (public NORAD data). The browser works out where the ISS is and when it next passes over the
// airport from these two lines, so this only needs fetching a few times a day: cached at the CDN for 6 hours.

export default async () => {
  try {
    const tle = await getTle()
    return Response.json({ name: "ISS", tle, fetched: Math.floor(Date.now() / 1000) }, {
      headers: { "cache-control": "public, max-age=3600", "netlify-cdn-cache-control": "public, durable, s-maxage=21600, stale-while-revalidate=86400" },
    })
  } catch (e) {
    console.warn("iss:", String(e))
    return Response.json({ error: "ISS data unavailable" }, { status: 502, headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/iss" }
