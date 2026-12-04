import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { currentUser, db } from "../lib/auth.mts"
import { dispatchWorkflow, fromOurWorkflow, plusOf } from "../lib/plus.mts"
import { emailReady, newId, sendMail } from "../lib/alerts.mts"
import { AIRPORTS } from "../lib/airports.mts"

// "Your own Short" (Runway 24 Plus)
//
// Members (signed in, Plus):
//   GET    /api/myshort                 -> Plus status, this month's usage, airports, your Shorts
//   POST   /api/myshort                 {airport, style, theme, name} -> queue a Short (starts the GitHub job)
//   DELETE /api/myshort/item/:id        -> delete one of yours
// Anyone with the link (ids are long and random, so links are only known to those they're shared with):
//   GET    /api/myshort/video/:id       -> the MP4 (Range requests work, so phones can play it); ?dl=1 downloads
// The GitHub job (.github/workflows/my-short.yml), proven by its OIDC token:
//   GET    /api/myshort/job/:id         -> what to make
//   PUT    /api/myshort/chunk/:id/:n    -> one 3 MB part of the video
//   POST   /api/myshort/done/:id        {chunks, size, label, ...}
//   POST   /api/myshort/fail/:id        {error}
const WORKFLOW = "my-short.yml"
const PER_MONTH = 10 // per member
const PER_DAY_ALL = 60 // across everyone, to protect GitHub minutes
const CHUNK = 3 * 1024 * 1024
const MAX_SIZE = 40 * 1024 * 1024
const RANGE_MAX = 4 * 1024 * 1024 // a single response stays under Netlify's 6 MB limit
const STYLES = ["none", "battle", "spot", "records"] // "birthday" is made by the birthday job only
const THEMES = 6
const store = () => getStore({ name: "myshorts", consistency: "strong" })
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } })
const SITE = () => Netlify.env.get("SITE_URL") || "https://runway24.live"
const cleanName = (s: unknown) => String(s ?? "").replace(/[^\p{L}\p{N} '.&-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24)

async function listMine(userId: number) {
  // a job that never reported back (runner died) is shown as failed after 45 minutes
  await db().sql`UPDATE my_shorts SET status = 'failed', error = 'timed out'
                 WHERE user_id = ${userId} AND status IN ('queued', 'rendering') AND created_at < NOW() - INTERVAL '45 minutes'`
  return db().sql<any>`SELECT id, airport, style, theme, name_on_card, status, label, arrivals, departures, size_bytes, created_at, ready_at
                       FROM my_shorts WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 30`
}
async function usedThisMonth(userId: number) {
  const [r] = await db().sql<any>`SELECT COUNT(*)::int AS n FROM my_shorts
    WHERE user_id = ${userId} AND status <> 'failed' AND style <> 'birthday' AND created_at >= date_trunc('month', NOW())`
  return r.n as number
}

export default async (req: Request, context: Context) => {
  const { action, id, n } = context.params

  // ---------- the video itself ----------
  if (action === "video" && req.method === "GET") {
    const vid = String(id || "").replace(/\.mp4$/, "")
    if (!/^[a-f0-9]{32}$/.test(vid)) return new Response("not found", { status: 404 })
    const [s] = await db().sql<any>`SELECT airport, chunks, size_bytes FROM my_shorts WHERE id = ${vid} AND status = 'ready'`
    if (!s) return new Response("not found", { status: 404 })
    const size = Number(s.size_bytes)
    const headers: Record<string, string> = {
      "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "private, max-age=3600",
      "content-disposition": `${new URL(req.url).searchParams.has("dl") ? "attachment" : "inline"}; filename="runway24-${s.airport.toLowerCase()}-my-short.mp4"`,
    }
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "")
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
      let end = range[1] && range[2] ? Number(range[2]) : size - 1
      if (start >= size || end < start) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } })
      end = Math.min(end, size - 1, start + RANGE_MAX - 1)
      const parts: Buffer[] = []
      for (let i = Math.floor(start / CHUNK); i <= Math.floor(end / CHUNK); i++) {
        const b = await store().get(`${vid}/${i}`, { type: "arrayBuffer" })
        if (!b) return new Response("missing", { status: 500 })
        const lo = Math.max(start, i * CHUNK) - i * CHUNK, hi = Math.min(end, (i + 1) * CHUNK - 1) - i * CHUNK
        parts.push(Buffer.from(b).subarray(lo, hi + 1))
      }
      return new Response(Buffer.concat(parts), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } })
    }
    // whole file (downloads): streamed part by part
    const chunks = Number(s.chunks)
    let i = 0
    const body = new ReadableStream({
      async pull(ctl) {
        if (i >= chunks) return ctl.close()
        const b = await store().get(`${vid}/${i++}`, { type: "arrayBuffer" })
        if (!b) return ctl.error(new Error("missing part"))
        ctl.enqueue(new Uint8Array(b))
      },
    })
    return new Response(body, { headers: { ...headers, "content-length": String(size) } })
  }

  // ---------- calls from the GitHub job ----------
  if (["job", "chunk", "done", "fail"].includes(action || "")) {
    if (!/^[a-f0-9]{32}$/.test(id || "")) return json({ error: "bad id" }, 400)
    if (!(await fromOurWorkflow(req, WORKFLOW))) return json({ error: "forbidden" }, 403)
    const [s] = await db().sql<any>`SELECT s.*, u.email FROM my_shorts s JOIN users u ON u.id = s.user_id WHERE s.id = ${id}`
    if (!s) return json({ error: "not found" }, 404)

    if (action === "job" && req.method === "GET") {
      if (!["queued", "rendering"].includes(s.status)) return json({ error: `job is ${s.status}` }, 409)
      await db().sql`UPDATE my_shorts SET status = 'rendering', started_at = NOW() WHERE id = ${id}`
      return json({ airport: s.airport, style: s.style, theme: s.theme, name: s.name_on_card, when: "last24" })
    }
    if (s.status !== "rendering") return json({ error: `job is ${s.status}` }, 409)
    if (action === "chunk" && req.method === "PUT") {
      const k = Number(n)
      if (!Number.isInteger(k) || k < 0 || k >= Math.ceil(MAX_SIZE / CHUNK)) return json({ error: "bad part" }, 400)
      const buf = await req.arrayBuffer()
      if (buf.byteLength > CHUNK || buf.byteLength === 0) return json({ error: "bad part size" }, 400)
      await store().set(`${id}/${k}`, buf)
      return json({ ok: true })
    }
    if (action === "done" && req.method === "POST") {
      const b = await req.json().catch(() => ({}))
      const chunks = Number(b.chunks), size = Number(b.size)
      if (!(chunks > 0 && size > 0 && size <= MAX_SIZE && Math.ceil(size / CHUNK) === chunks)) return json({ error: "bad totals" }, 400)
      await db().sql`UPDATE my_shorts SET status = 'ready', ready_at = NOW(), chunks = ${chunks}, size_bytes = ${size},
        label = ${String(b.label || "").slice(0, 80)}, arrivals = ${Number(b.arrivals) || 0}, departures = ${Number(b.departures) || 0}
        WHERE id = ${id}`
      if (emailReady()) {
        const ap = AIRPORTS[s.airport]?.name || s.airport
        const link = `${SITE()}/hangar.html#my-shorts`
        await sendMail([{
          to: s.email, subject: `Your ${ap} Short is ready ✈️`,
          text: `Your own Runway 24 Short of ${ap} Airport is ready to watch, download and share: ${link}\n\nRunway 24 Live Plus · runway24.live`,
          html: `<div style="font-family:system-ui,Arial,sans-serif;max-width:480px">
            <img src="https://runway24.live/logo-email.png" alt="runway24.live" width="240" height="60" style="display:block;border:0;border-radius:6px;margin-bottom:14px">
            <h2>Your ${ap} Short is ready</h2><p>24 hours at ${ap} Airport, made just for you.</p>
            <p><a href="${link}" style="display:inline-block;background:#f2c94c;color:#1a1400;font-weight:700;padding:10px 16px;border-radius:6px;text-decoration:none">Watch it in My Hangar</a></p>
            <p style="color:#888;font-size:12px">Runway 24 Live Plus · runway24.live</p></div>`,
        }]).catch(() => {})
      }
      return json({ ok: true })
    }
    if (action === "fail" && req.method === "POST") {
      const b = await req.json().catch(() => ({}))
      await db().sql`UPDATE my_shorts SET status = 'failed', error = ${String(b.error || "failed").slice(0, 300)} WHERE id = ${id}`
      return json({ ok: true })
    }
    return json({ error: "not found" }, 404)
  }

  // ---------- members ----------
  const user = await currentUser(req)
  if (!user) return json({ error: "Please sign in to My Hangar first.", signin: true }, 401)
  const plus = await plusOf(user)

  if (!action && req.method === "GET") {
    const airports = Object.values(AIRPORTS).map((a) => ({ code: a.code, name: a.name })).sort((a, b) => a.name.localeCompare(b.name))
    const shorts = plus.active ? await listMine(user.id) : []
    return json({ plus, used: plus.active ? await usedThisMonth(user.id) : 0, perMonth: PER_MONTH, airports, shorts,
      defaultName: user.name || "" })
  }

  if (!action && req.method === "POST") {
    if (!plus.active) return json({ error: "Your own Short is part of Runway 24 Plus.", plus: false }, 402)
    const b = await req.json().catch(() => ({}))
    const airport = String(b.airport || "").toUpperCase()
    if (!AIRPORTS[airport]) return json({ error: "Pick one of our airports." }, 400)
    const style = STYLES.includes(b.style) ? b.style : "none"
    const theme = Math.max(0, Math.min(THEMES - 1, Number(b.theme) || 0))
    const name = cleanName(b.name)
    if (!name) return json({ error: "Add the name for the title card." }, 400)
    const [busy] = await db().sql<any>`SELECT id FROM my_shorts WHERE user_id = ${user.id} AND status IN ('queued', 'rendering')
      AND created_at > NOW() - INTERVAL '45 minutes'`
    if (busy) return json({ error: "Your last Short is still being made. One at a time, please!" }, 429)
    if ((await usedThisMonth(user.id)) >= PER_MONTH) return json({ error: `You've made your ${PER_MONTH} Shorts for this month. More on the 1st!` }, 429)
    const [all] = await db().sql<any>`SELECT COUNT(*)::int AS n FROM my_shorts WHERE created_at > NOW() - INTERVAL '1 day'`
    if (all.n >= PER_DAY_ALL) return json({ error: "Lots of Shorts being made today. Please try again tomorrow." }, 429)
    const sid = newId()
    await db().sql`INSERT INTO my_shorts (id, user_id, airport, style, theme, name_on_card) VALUES (${sid}, ${user.id}, ${airport}, ${style}, ${theme}, ${name})`
    const err = await dispatchWorkflow(WORKFLOW, { job: sid })
    if (err) {
      await db().sql`UPDATE my_shorts SET status = 'failed', error = ${err} WHERE id = ${sid}`
      return json({ error: "Couldn't start your Short just now. Please try again soon." }, 503)
    }
    return json({ ok: true, id: sid })
  }

  // Birthday Short settings: day and month only, plus the airport
  if (action === "birthday") {
    if (req.method === "GET") {
      const [b] = await db().sql<any>`SELECT birthday_day AS day, birthday_month AS month, birthday_airport AS airport FROM users WHERE id = ${user.id}`
      return json(b || {})
    }
    if (req.method === "POST") {
      if (!plus.active) return json({ error: "The Birthday Short is part of Runway 24 Plus." }, 402)
      const b = await req.json().catch(() => ({}))
      if (b.clear) { await db().sql`UPDATE users SET birthday_day = NULL, birthday_month = NULL, birthday_airport = NULL WHERE id = ${user.id}`; return json({ ok: true }) }
      const day = Number(b.day), month = Number(b.month), airport = String(b.airport || "").toUpperCase()
      const valid = month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(2024, month, 0)).getUTCDate()
      if (!valid || !AIRPORTS[airport]) return json({ error: "Pick a day, month and airport." }, 400)
      await db().sql`UPDATE users SET birthday_day = ${day}, birthday_month = ${month}, birthday_airport = ${airport} WHERE id = ${user.id}`
      return json({ ok: true })
    }
  }

  if (action === "item" && req.method === "DELETE" && /^[a-f0-9]{32}$/.test(id || "")) {
    const [row] = await db().sql<any>`DELETE FROM my_shorts WHERE id = ${id} AND user_id = ${user.id} RETURNING chunks`
    if (!row) return json({ error: "not found" }, 404)
    for (let i = 0; i < Number(row.chunks || 0); i++) await store().delete(`${id}/${i}`)
    return json({ ok: true })
  }

  return json({ error: "not found" }, 404)
}

export const config: Config = {
  path: ["/api/myshort", "/api/myshort/:action", "/api/myshort/:action/:id", "/api/myshort/:action/:id/:n"],
}
