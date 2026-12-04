import type { Config } from "@netlify/functions"
import { db } from "../lib/auth.mts"
import { AIRPORTS } from "../lib/airports.mts"
import { dispatchWorkflow } from "../lib/plus.mts"
import { newId } from "../lib/alerts.mts"

// Every hour: for Plus members whose birthday just ended at their chosen airport (it's 00:xx there the
// day after), start a Birthday Short of that airport's last 24 hours, i.e. their whole birthday.
export default async () => {
  const comp = (Netlify.env.get("PLUS_EMAILS") || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
  const rows = await db().sql<any>`SELECT id, email, name, plus_kind, plus_until, birthday_day, birthday_month, birthday_airport
    FROM users WHERE birthday_day IS NOT NULL AND birthday_month IS NOT NULL AND birthday_airport IS NOT NULL`
  for (const u of rows) {
    const active = u.plus_kind === "founding" || u.plus_kind === "comp" || (u.plus_until && new Date(u.plus_until) > new Date()) || comp.includes(String(u.email).toLowerCase())
    const ap = AIRPORTS[u.birthday_airport]
    if (!active || !ap) continue
    const tz = ap.tz || "Pacific/Auckland"
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]))
    if (Number(p.hour) !== 0) continue
    // yesterday there
    const y = new Date(Date.now() - 86400000)
    const q = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "numeric", day: "numeric" }).formatToParts(y).map((x) => [x.type, x.value]))
    if (Number(q.month) !== u.birthday_month || Number(q.day) !== u.birthday_day) continue
    const [done] = await db().sql<any>`SELECT id FROM my_shorts WHERE user_id = ${u.id} AND style = 'birthday' AND created_at > NOW() - INTERVAL '20 hours'`
    if (done) continue
    const sid = newId()
    const name = String(u.name || u.email.split("@")[0]).split(/[ @]/)[0].replace(/[^\p{L}\p{N} '.&-]/gu, "").slice(0, 24) || "you"
    await db().sql`INSERT INTO my_shorts (id, user_id, airport, style, theme, name_on_card) VALUES (${sid}, ${u.id}, ${ap.code}, 'birthday', 4, ${name})`
    const err = await dispatchWorkflow("my-short.yml", { job: sid })
    if (err) await db().sql`UPDATE my_shorts SET status = 'failed', error = ${err} WHERE id = ${sid}`
  }
}

export const config: Config = { schedule: "5 * * * *" }
