// /api/vote: "Want your airport?" on the home page. Counts votes for the next airport to add.
// POST {"airport":"Tokyo Haneda"} -> adds one. GET -> the tally (for Dave; not linked from the site).
import { statsStore } from "../lib/store.mts"

const clean = (s: unknown) => String(s ?? "").replace(/[^\p{L}\p{N} .,'()\-\/]/gu, "").trim().slice(0, 60)

export default async (req: Request) => {
  const st = statsStore()
  const tally = ((await st.get("votes", { type: "json" })) as Record<string, number> | null) ?? {}
  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}))
    const name = clean((body as any).airport)
    if (name.length < 3) return Response.json({ error: "Which airport?" }, { status: 400 })
    const key = name.toUpperCase()
    tally[key] = (tally[key] || 0) + 1
    await st.setJSON("votes", tally)
    return Response.json({ ok: true })
  }
  return Response.json(Object.entries(tally).sort((a, b) => b[1] - a[1]), { headers: { "cache-control": "no-store" } })
}

export const config = { path: "/api/vote", rateLimit: { action: "rate_limit", windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] } }
