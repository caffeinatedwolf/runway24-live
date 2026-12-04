import type { Config, Context } from "@netlify/functions"
import { db } from "../lib/auth.mts"

// POST /api/track: one anonymous report per page visit from public/track.js.
// Stores no IP address and nothing that identifies a person: only the country code Netlify gives us.
const PAGES = new Set(["home", "live", "hangar", "squawk", "compare", "aircraft", "wrapped", "other"])
const DEVICES = new Set(["phone", "tablet", "desktop"])
const word = (s: unknown, n: number, re = /[^A-Za-z0-9_.\-/+]/g) => String(s ?? "").replace(re, "").slice(0, n) || null
const list = (a: unknown, n: number, len: number) => (Array.isArray(a) ? a : []).slice(0, n).map((x) => word(x, len)).filter(Boolean) as string[]

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return new Response(null, { status: 405 })
  const text = await req.text()
  if (text.length > 4000) return new Response(null, { status: 413 })
  let b: any
  try { b = JSON.parse(text) } catch { return new Response(null, { status: 400 }) }
  const page = PAGES.has(b.page) ? b.page : "other"
  const secs = Math.max(0, Math.min(6 * 3600, Math.round(Number(b.secs) || 0)))
  const hour = Number.isInteger(b.hour) && b.hour >= 0 && b.hour < 24 ? b.hour : null
  const ref = b.ref ? String(b.ref).toLowerCase().replace(/[^a-z0-9.\-_]/g, "").slice(0, 60) || null : null
  await db().sql`INSERT INTO visits (page, cont, is_new, country, tz, local_hour, device, referrer, secs, airports, types, taps, features)
    VALUES (${page}, ${!!b.cont}, ${typeof b.isNew === "boolean" ? b.isNew : null}, ${context.geo?.country?.code || null},
            ${word(b.tz, 40)}, ${hour}, ${DEVICES.has(b.device) ? b.device : null}, ${ref}, ${secs},
            ${list(b.airports, 30, 4)}, ${list(b.types, 40, 5)}, ${Math.max(0, Math.min(5000, Number(b.taps) || 0))}, ${list(b.features, 20, 24)})`
  return new Response(null, { status: 204 })
}

export const config: Config = {
  path: "/api/track",
  rateLimit: { action: "rate_limit", windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
