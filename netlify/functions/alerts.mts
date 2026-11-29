import type { Config, Context } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { cleanPrefs, confirmEmail, emailReady, loadIndex, newId, saveIndex, sendMail } from "../lib/alerts.mts"

// POST /api/alerts/subscribe   {email, airport, quad, wide, mil, custom}
// GET  /api/alerts/confirm?id=…
// GET  /api/alerts/unsubscribe?id=…   (POST also works, for one-click unsubscribe)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const page = (title: string, msg: string) =>
  new Response(
    `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
    <body style="background:#0b0d10;color:#e9edf1;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0">
    <div style="max-width:420px;padding:24px;text-align:center">
    <div style="font-weight:900;letter-spacing:.04em;margin-bottom:18px"><span style="border:2px solid #ffc629;color:#ffc629;padding:3px 7px">RUNWAY</span><span style="background:#ffc629;color:#111;border:2px solid #ffc629;padding:3px 7px">24</span></div>
    <h1 style="font-size:22px">${title}</h1><p style="color:#8b95a1">${msg}</p>
    <p><a href="/" style="color:#ffc629">Back to the live map</a></p></div></body>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  )

export default async (req: Request, context: Context) => {
  const action = context.params.action
  const url = new URL(req.url)

  if (action === "subscribe" && req.method === "POST") {
    let body: any
    try { body = await req.json() } catch { return Response.json({ error: "bad request" }, { status: 400 }) }
    if (body.company) return Response.json({ ok: true }) // honeypot
    const email = String(body.email ?? "").trim().toLowerCase()
    if (!EMAIL_RE.test(email) || email.length > 200) return Response.json({ error: "Please enter a valid email." }, { status: 400 })
    const airport = String(body.airport ?? "").toUpperCase()
    if (!AIRPORTS[airport]) return Response.json({ error: "Unknown airport." }, { status: 400 })
    const prefs = cleanPrefs(body)
    if (!prefs.quad && !prefs.wide && !prefs.mil && !prefs.rare && !prefs.custom.length) {
      return Response.json({ error: "Pick at least one kind of aircraft." }, { status: 400 })
    }

    const idx = await loadIndex()
    let sub = Object.values(idx.subs).find((s) => s.email === email)
    if (sub) {
      // update their choices; keep confirmation state
      sub.prefs = prefs
      if (!sub.airports.includes(airport)) sub.airports.push(airport)
    } else {
      sub = { id: newId(), email, airports: [airport], prefs, confirmed: false, confirmSent: false, created: Date.now() }
      idx.subs[sub.id] = sub
    }
    if (!sub.confirmed && emailReady()) sub.confirmSent = await sendMail([confirmEmail(sub)])
    await saveIndex(idx)
    return Response.json({ ok: true, confirmed: sub.confirmed })
  }

  const id = url.searchParams.get("id") ?? ""
  if (!/^[0-9a-f]{32}$/.test(id)) return page("Link not recognised", "This link looks incomplete. Try copying it from the email again.")
  const idx = await loadIndex()
  const sub = idx.subs[id]

  if (action === "confirm") {
    if (!sub) return page("Link expired", "We couldn't find that sign-up. You can sign up again on the site.")
    sub.confirmed = true
    await saveIndex(idx)
    return Response.redirect(new URL("/?alerts=confirmed", url).toString(), 302)
  }

  if (action === "unsubscribe") {
    // GET shows a button (so email link-scanners can't unsubscribe people by accident);
    // POST does it (the button, or a mail app's one-click unsubscribe).
    if (req.method !== "POST") {
      if (!sub) return page("You're unsubscribed", "You won't get any more alerts from Runway 24 Live.")
      return page("Unsubscribe?", `Stop all alerts to ${sub.email.replace(/[<>&"]/g, "")}?</p>
        <form method="POST"><button style="background:#ffc629;border:0;border-radius:6px;padding:10px 18px;font-weight:700;cursor:pointer">Unsubscribe</button></form><p>`)
    }
    if (sub) { delete idx.subs[id]; await saveIndex(idx) }
    return page("You're unsubscribed", "You won't get any more alerts from Runway 24 Live.")
  }

  return Response.json({ error: "not found" }, { status: 404 })
}

export const config: Config = {
  path: "/api/alerts/:action",
  rateLimit: { action: "rate_limit", windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
