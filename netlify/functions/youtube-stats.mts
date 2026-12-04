import type { Config } from "@netlify/functions"
import { statsStore } from "../lib/store.mts"
import { fromOurWorkflow } from "../lib/plus.mts"

// POST /api/youtube-stats: the daily GitHub job (.github/workflows/youtube-stats.yml) saves the channel's
// YouTube numbers here; the private dashboard (/api/admin/stats) reads them back.
export default async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 })
  if (!(await fromOurWorkflow(req, "youtube-stats.yml"))) return Response.json({ error: "forbidden" }, { status: 403 })
  const text = await req.text()
  if (text.length > 200_000) return Response.json({ error: "too big" }, { status: 413 })
  const data = JSON.parse(text)
  await statsStore().setJSON("youtube", data)
  return Response.json({ ok: true })
}

export const config: Config = { path: "/api/youtube-stats" }
