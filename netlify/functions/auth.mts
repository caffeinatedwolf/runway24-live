import type { Config, Context } from "@netlify/functions"
import { getUser } from "@netlify/identity"
import { clearCookie, currentUser, db, safeNext, sessionCookie, sha256, upsertUser } from "../lib/auth.mts"
import { emailReady, newId, sendMail } from "../lib/alerts.mts"

// POST /api/auth/email     {email, next}  -> emails a one-time sign-in link
// GET  /api/auth/verify?t=…               -> signs in, redirects
// POST /api/auth/identity                 -> after Google sign-in (Netlify Identity), start our session
// POST /api/auth/logout
// GET  /api/auth/me
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const SITE = () => Netlify.env.get("SITE_URL") || "https://runway24.live"

export default async (req: Request, context: Context) => {
  const action = context.params.action
  const url = new URL(req.url)

  if (action === "me") {
    const u = await currentUser(req)
    return Response.json({ user: u ? { id: u.id, email: u.email, name: u.name || u.email.split("@")[0] } : null }, { headers: { "cache-control": "no-store" } })
  }

  if (action === "email" && req.method === "POST") {
    let body: any
    try { body = await req.json() } catch { return Response.json({ error: "bad request" }, { status: 400 }) }
    const email = String(body.email ?? "").trim().toLowerCase()
    if (!EMAIL_RE.test(email) || email.length > 200) return Response.json({ error: "Please enter a valid email." }, { status: 400 })
    if (!emailReady()) return Response.json({ error: "Email sign-in isn't switched on yet. Please use Google for now." }, { status: 503 })
    const token = newId() + newId()
    await db().sql`INSERT INTO login_tokens (token_hash, email, next_url, expires_at)
                   VALUES (${await sha256(token)}, ${email}, ${safeNext(body.next)}, NOW() + INTERVAL '20 minutes')`
    const link = `${SITE()}/api/auth/verify?t=${token}`
    await sendMail([{
      to: email,
      subject: "Your Runway 24 Live sign-in link",
      text: `Sign in to My Hangar: ${link}\n\nThis link works once and expires in 20 minutes. If you didn't ask for it, ignore this email.\n\nRunway 24 Live · runway24.live`,
      html: `<div style="font-family:system-ui,Arial,sans-serif;max-width:480px">
        <p style="font-weight:900;letter-spacing:.04em"><span style="border:2px solid #ffc629;background:#111;color:#ffc629;padding:3px 7px">RUNWAY</span><span style="background:#ffc629;border:2px solid #ffc629;padding:3px 7px">24</span></p>
        <h2>Sign in to My Hangar</h2>
        <p><a href="${link}" style="display:inline-block;background:#ffc629;color:#111;font-weight:700;padding:10px 16px;border-radius:6px;text-decoration:none">Sign in</a></p>
        <p style="color:#666">This link works once and expires in 20 minutes. If you didn't ask for it, ignore this email.</p>
        <p style="color:#888;font-size:12px">Runway 24 Live · runway24.live</p></div>`,
    }])
    return Response.json({ ok: true })
  }

  if (action === "verify") {
    const t = url.searchParams.get("t") ?? ""
    if (!/^[0-9a-f]{64}$/.test(t)) return Response.redirect(new URL("/hangar.html?signin=bad", url).toString(), 302)
    const [row] = await db().sql<{ email: string; next_url: string }>`
      UPDATE login_tokens SET used_at = NOW()
      WHERE token_hash = ${await sha256(t)} AND used_at IS NULL AND expires_at > NOW()
      RETURNING email, next_url`
    if (!row) return Response.redirect(new URL("/hangar.html?signin=expired", url).toString(), 302)
    const user = await upsertUser(row.email, "email")
    return new Response(null, { status: 302, headers: { location: safeNext(row.next_url), "set-cookie": await sessionCookie(user.id) } })
  }

  if (action === "identity" && req.method === "POST") {
    const idUser = await getUser()
    if (!idUser?.email) return Response.json({ error: "Not signed in with Google." }, { status: 401 })
    const name = idUser.name ?? null
    const user = await upsertUser(idUser.email.toLowerCase(), "google", name)
    return Response.json({ ok: true }, { headers: { "set-cookie": await sessionCookie(user.id) } })
  }

  if (action === "logout" && req.method === "POST") {
    return Response.json({ ok: true }, { headers: { "set-cookie": clearCookie() } })
  }

  return Response.json({ error: "not found" }, { status: 404 })
}

export const config: Config = {
  path: "/api/auth/:action",
  rateLimit: { action: "rate_limit", windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
