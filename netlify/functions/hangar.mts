import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { currentUser, db } from "../lib/auth.mts"
import { AIRPORTS } from "../lib/airports.mts"
import { airlineOf, buildHangar, scoreAt, verifySighting } from "../lib/hangar.mts"

// GET    /api/hangar                    -> your sightings, collections, badges, level
// POST   /api/hangar/sightings          {airport, hex, t?}  -> log a sighting (checked against our recordings)
// DELETE /api/hangar/sightings/:id
// PUT    /api/hangar/photo/:id          (image body, max 5 MB) -> attach a private photo
// GET    /api/hangar/photo/:id          -> your photo (only you can see it)
// POST   /api/hangar/santa              {airport} -> "I saw SANTA1!" (only during his Christmas Eve pass)
const photos = () => getStore({ name: "photos" })
const santaStore = () => getStore({ name: "santa", consistency: "strong" })
// SANTA1 passes each airport from 23:45 on 24 Dec to 00:15 on 25 Dec, local time (public/santa.js);
// sightings are open from 23:40 to 00:30 to allow for slow phones. SANTA_TEST=1 opens it any time.
function santaOpen(tz: string) {
  if (Netlify.env.get("SANTA_TEST") === "1") return true
  const p: any = {}
  for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date())) p[x.type] = Number(x.value)
  const m = p.hour * 60 + p.minute
  return p.month === 12 && ((p.day === 24 && m >= 23 * 60 + 40) || (p.day === 25 && m < 30))
}
const MAX_PHOTO = 5 * 1024 * 1024
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]
const json = (d: unknown, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } })

export default async (req: Request, context: Context) => {
  const user = await currentUser(req)
  if (!user) return json({ error: "Please sign in to use My Hangar.", signin: true }, 401)
  const { section, id } = context.params
  const sid = id ? Number(id) : NaN

  if (!section && req.method === "GET") {
    const sightings = await db().sql<any>`
      SELECT id, airport, hex, reg, type, callsign, airline, military, seen_at, rarity, rarity_label, has_photo
      FROM sightings WHERE user_id = ${user.id} ORDER BY seen_at DESC LIMIT 2000`
    // A blank callsign reached us as "@@@@@@@@" before 3 Dec 2026: show those by registration instead
    for (const s of sightings) if (s.callsign && !s.callsign.replace(/@/g, "").trim()) s.callsign = null
    const santa = ((await santaStore().get(`u/${user.id}`, { type: "json" })) as { years: number[] } | null) || { years: [] }
    // the founder's account (FOUNDER_EMAILS, else ADMIN_EMAILS) shows "★ Founder" instead of a rank
    const founders = (Netlify.env.get("FOUNDER_EMAILS") || Netlify.env.get("ADMIN_EMAILS") || "").toLowerCase().split(",").map((x) => x.trim())
    return json({ user: { name: user.name || user.email.split("@")[0], email: user.email, founder: founders.includes(user.email.toLowerCase()) }, sightings, santa, ...(await buildHangar(sightings, { santaYears: santa.years })) })
  }

  if (section === "santa" && req.method === "POST") {
    let body: any = {}
    try { body = await req.json() } catch {}
    const ap = AIRPORTS[String(body.airport || "").toUpperCase()]
    if (!ap) return json({ error: "Unknown airport." }, 400)
    if (!santaOpen(ap.tz)) return json({ error: `Santa sightings open when SANTA1 is over ${ap.name}: around midnight on Christmas Eve, local time.` }, 422)
    const key = `u/${user.id}`, year = new Date().getUTCFullYear()
    const have = ((await santaStore().get(key, { type: "json" })) as { years: number[]; airports?: Record<string, string> } | null) || { years: [], airports: {} }
    if (have.years.includes(year)) return json({ ok: true, already: true })
    have.years.push(year); have.airports = { ...(have.airports || {}), [year]: ap.code }
    await santaStore().setJSON(key, have)
    return json({ ok: true, badge: "santa" })
  }

  if (section === "sightings" && req.method === "POST" && !id) {
    let body: any
    try { body = await req.json() } catch { return json({ error: "bad request" }, 400) }
    const airport = String(body.airport || "").toUpperCase()
    const hex = String(body.hex || "").toLowerCase()
    const now = Date.now() / 1000
    const t = Number(body.t) || now
    if (!/^[0-9a-f~]{6,7}$/.test(hex)) return json({ error: "Unknown aircraft." }, 400)
    if (t > now + 120 || t < now - 26 * 3600) return json({ error: "You can log sightings from the last 24 hours." }, 400)

    const v = await verifySighting(airport, hex, t)
    if (v) v.cs = (v.cs || "").replace(/@/g, "").trim()
    if (!v) return json({ error: `We didn't record that aircraft low enough to see at ${airport} around that time, so it can't be added.` }, 422)

    const [dupe] = await db().sql<any>`SELECT id FROM sightings WHERE user_id = ${user.id} AND hex = ${hex} AND airport = ${airport}
      AND seen_at > to_timestamp(${v.t - 3 * 3600}) AND seen_at < to_timestamp(${v.t + 3 * 3600})`
    if (dupe) return json({ error: "Already in your hangar.", id: dupe.id, already: true }, 409)

    const r = await scoreAt(airport, v)
    const [isNew] = await db().sql<any>`SELECT COUNT(*)::int AS n FROM sightings WHERE user_id = ${user.id} AND hex = ${hex}`
    const [row] = await db().sql<any>`
      INSERT INTO sightings (user_id, airport, hex, reg, type, callsign, airline, military, seen_at, rarity, rarity_label)
      VALUES (${user.id}, ${airport}, ${hex}, ${v.reg || null}, ${v.type || null}, ${v.cs || null}, ${airlineOf(v.cs) || null}, ${v.mil},
              to_timestamp(${v.t}), ${r.score}, ${r.label})
      RETURNING id, airport, hex, reg, type, callsign, rarity, rarity_label, seen_at`
    return json({ ok: true, sighting: row, points: isNew.n === 0 ? 10 + r.score : 0, firstTime: isNew.n === 0 })
  }

  if (section === "sightings" && req.method === "DELETE" && Number.isInteger(sid)) {
    const [row] = await db().sql<any>`DELETE FROM sightings WHERE id = ${sid} AND user_id = ${user.id} RETURNING id, has_photo`
    if (row?.has_photo) await photos().delete(`${user.id}/${sid}`)
    return row ? json({ ok: true }) : json({ error: "not found" }, 404)
  }

  if (section === "photo" && Number.isInteger(sid)) {
    const [own] = await db().sql<any>`SELECT id FROM sightings WHERE id = ${sid} AND user_id = ${user.id}`
    if (!own) return json({ error: "not found" }, 404)
    const key = `${user.id}/${sid}`
    if (req.method === "PUT") {
      const type = (req.headers.get("content-type") || "").split(";")[0].toLowerCase()
      if (!PHOTO_TYPES.includes(type)) return json({ error: "Please upload a JPEG, PNG, WebP or HEIC photo." }, 415)
      const buf = await req.arrayBuffer()
      if (buf.byteLength > MAX_PHOTO) return json({ error: "Photos must be under 5 MB." }, 413)
      if (!buf.byteLength) return json({ error: "Empty file." }, 400)
      await photos().set(key, buf, { metadata: { type, uploaded: Date.now() } })
      await db().sql`UPDATE sightings SET has_photo = TRUE WHERE id = ${sid}`
      return json({ ok: true })
    }
    if (req.method === "GET") {
      const p = await photos().getWithMetadata(key, { type: "arrayBuffer" })
      if (p === null) return json({ error: "no photo" }, 404)
      return new Response(p.data as ArrayBuffer, {
        headers: { "content-type": String((p.metadata as any)?.type || "image/jpeg"), "cache-control": "private, max-age=86400" },
      })
    }
    if (req.method === "DELETE") {
      await photos().delete(key)
      await db().sql`UPDATE sightings SET has_photo = FALSE WHERE id = ${sid}`
      return json({ ok: true })
    }
  }

  return json({ error: "not found" }, 404)
}

export const config: Config = {
  path: ["/api/hangar", "/api/hangar/:section", "/api/hangar/:section/:id"],
}
