import type { Config, Context } from "@netlify/functions"
import { landsInstead } from "../lib/landed.mts"

// GET /api/route-check/ANZ240?dest=WLG -> { landsAt: "CHC" } when our own records show the published
// destination is wrong (see netlify/lib/landed.mts), else { landsAt: null }. Cached for 6 hours.
export default async (req: Request, context: Context) => {
  const cs = String(context.params.cs || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10)
  const dest = (new URL(req.url).searchParams.get("dest") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4)
  let landsAt: string | null = null
  try { landsAt = await landsInstead(cs, dest) } catch {}
  return Response.json({ cs, dest, landsAt }, { headers: { "cache-control": "public, max-age=600", "netlify-cdn-cache-control": "public, s-maxage=21600" } })
}
export const config: Config = { path: "/api/route-check/:cs" }
