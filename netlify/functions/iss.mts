import type { Config } from "@netlify/functions"

// The International Space Station's orbit (two-line elements) for the live map's ISS passes (#82).
// From CelesTrak (public NORAD data). The browser works out where the ISS is and when it next passes over the
// airport from these two lines, so this only needs fetching a few times a day: cached at the CDN for 6 hours.

export default async () => {
  try {
    const res = await fetch("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE", {
      headers: { "user-agent": "runway24-live (info@runway24.live)" }, signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`celestrak ${res.status}`)
    const lines = (await res.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    const i = lines.findIndex((l) => l.startsWith("1 25544"))
    if (i < 0 || !lines[i + 1]?.startsWith("2 25544")) throw new Error("no ISS lines")
    return Response.json({ name: "ISS", tle: [lines[i], lines[i + 1]], fetched: Math.floor(Date.now() / 1000) }, {
      headers: { "cache-control": "public, max-age=3600", "netlify-cdn-cache-control": "public, durable, s-maxage=21600, stale-while-revalidate=86400" },
    })
  } catch (e) {
    console.warn("iss:", String(e))
    return Response.json({ error: "ISS data unavailable" }, { status: 502, headers: { "cache-control": "no-store" } })
  }
}

export const config: Config = { path: "/api/iss" }
