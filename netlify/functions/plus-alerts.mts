import type { Config } from "@netlify/functions"
import { currentUser, db } from "../lib/auth.mts"
import { plusOf } from "../lib/plus.mts"
import { AIRPORTS } from "../lib/airports.mts"

// GET  /api/plus-alerts               -> your go-around / diversion alert airports
// POST /api/plus-alerts {airports: [{airport, goarounds, diversions}]}  (Plus only)
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } })
export default async (req: Request) => {
  const user = await currentUser(req)
  if (!user) return json({ error: "Please sign in." }, 401)
  const plus = await plusOf(user)
  if (req.method === "GET") {
    const rows = await db().sql<any>`SELECT airport, goarounds, diversions FROM plus_alerts WHERE user_id = ${user.id} ORDER BY airport`
    return json({ plus: plus.active, airports: rows })
  }
  if (req.method === "POST") {
    if (!plus.active) return json({ error: "Smart alerts are part of Runway 24 Plus." }, 402)
    const b = await req.json().catch(() => ({}))
    const list = (Array.isArray(b.airports) ? b.airports : []).filter((a: any) => AIRPORTS[String(a.airport).toUpperCase()]).slice(0, 30)
    await db().sql`DELETE FROM plus_alerts WHERE user_id = ${user.id}`
    for (const a of list) {
      if (!a.goarounds && !a.diversions) continue
      await db().sql`INSERT INTO plus_alerts (user_id, airport, goarounds, diversions) VALUES (${user.id}, ${String(a.airport).toUpperCase()}, ${!!a.goarounds}, ${!!a.diversions})`
    }
    return json({ ok: true })
  }
  return json({ error: "not found" }, 404)
}
export const config: Config = { path: "/api/plus-alerts" }
