import type { Config } from "@netlify/functions"
import { AIRPORTS } from "../lib/airports.mts"
import { scanAirport, type Events } from "../lib/events.mts"
import { db } from "../lib/auth.mts"
import { emailReady, sendMail } from "../lib/alerts.mts"

// Every 5 minutes: look for go-arounds and diversions at every airport, then email Plus members who asked.
const SITE = () => Netlify.env.get("SITE_URL") || "https://runway24.live"

export default async () => {
  const t0 = Date.now()
  const found: Record<string, Events> = {}
  await Promise.all(Object.values(AIRPORTS).map(async (ap) => {
    try {
      const e = await scanAirport(ap)
      if (e.goarounds.length || e.diversions.length) found[ap.code] = e
    } catch (err) {
      console.error(`events ${ap.code}:`, err)
    }
  }))
  console.log(`timing ms: scan ${Date.now() - t0}`) // where the compute credits go
  const codes = Object.keys(found)
  if (!codes.length || !emailReady()) return
  const comp = (Netlify.env.get("PLUS_EMAILS") || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
  const subs = await db().sql<any>`SELECT u.email, u.plus_kind, u.plus_until, a.airport, a.goarounds, a.diversions
    FROM plus_alerts a JOIN users u ON u.id = a.user_id WHERE a.airport = ANY(${codes}::text[])`
  const byEmail = new Map<string, string[]>()
  for (const s of subs) {
    const active = s.plus_kind === "founding" || s.plus_kind === "comp" || (s.plus_until && new Date(s.plus_until) > new Date()) || comp.includes(String(s.email).toLowerCase())
    if (!active) continue
    const ap = AIRPORTS[s.airport], e = found[s.airport]
    const tz = ap.tz || "Pacific/Auckland"
    const at = (t: number) => new Date(t * 1000).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: tz })
    const lines: string[] = []
    if (s.goarounds) for (const g of e.goarounds) lines.push(`🔁 Go-around at ${ap.name}: ${g.cs} (${g.type || "aircraft"}${g.reg ? `, ${g.reg}` : ""}) on runway ${g.rwy} at ${at(g.t)}, down to about ${g.low} ft.`)
    if (s.diversions) for (const d of e.diversions) lines.push(`↪️ Diversion into ${ap.name}: ${d.cs} (${d.type || "aircraft"}) landed at ${at(d.t)}; it was going to ${d.toCity || d.to}.`)
    if (!lines.length) continue
    byEmail.set(s.email, [...(byEmail.get(s.email) || []), ...lines.map((l) => `${l}|${ap.code}`)])
  }
  const mails = [...byEmail].map(([to, items]) => {
    const rows = items.map((i) => i.split("|"))
    const first = rows[0][0].replace(/^\S+ /, "")
    return {
      to, subject: rows.length > 1 ? `${rows.length} go-arounds and diversions just now` : first.split(":")[0],
      text: rows.map(([l, c]) => `${l}\nWatch: ${SITE()}/live#${c.toLowerCase()}`).join("\n\n") + `\n\nRunway 24 Plus smart alerts. Change them in My Hangar: ${SITE()}/hangar.html`,
      html: `<div style="font-family:system-ui,Arial,sans-serif;max-width:520px">${rows.map(([l, c]) => `<p style="font-size:15px">${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}<br><a href="${SITE()}/live#${c.toLowerCase()}" style="color:#0a7ea4">Watch the replay</a></p>`).join("")}
        <p style="color:#888;font-size:12px">Runway 24 Plus smart alerts. <a href="${SITE()}/hangar.html#smart-alerts" style="color:#888">Change them in My Hangar</a>.</p></div>`,
    }
  })
  if (mails.length) await sendMail(mails, { alert: true }).catch((e) => console.error("event mails", e))
}

export const config: Config = { schedule: "3-58/5 * * * *" }
