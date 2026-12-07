import type { Config, Context } from "@netlify/functions"
import { todaysQuiz, publicQuiz, nzDay } from "../lib/quiz.mts"
import { currentUser, db } from "../lib/auth.mts"

// GET  /api/quiz/today   -> today's five questions (no answers), cached until NZ midnight
// POST /api/quiz/answer  -> { answers: [i, ...] } -> marks them; signed-in results count for streaks + leaderboard
// GET  /api/quiz/board   -> today's leaderboard and, if signed in, your streak
const json = (d: unknown, status = 200, cdn = "no-store") =>
  Response.json(d, { status, headers: { "cache-control": "no-store", "netlify-cdn-cache-control": cdn } })

const founders = () => (Netlify.env.get("FOUNDER_EMAILS") || Netlify.env.get("ADMIN_EMAILS") || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean)
const firstName = (u: any) => (u.name ? String(u.name).trim().split(/\s+/)[0] : `Spotter ${u.id}`)

async function streakFor(userId: number, today: string) {
  const rows = await db().sql<any>`SELECT to_char(day, 'YYYY-MM-DD') AS d FROM quiz_results WHERE user_id = ${userId} ORDER BY day DESC LIMIT 400`
  let streak = 0, cur = Date.parse(today)
  const set = new Set(rows.map((r: any) => r.d))
  if (!set.has(today)) cur -= 86400000 // today not played yet: streak runs to yesterday
  while (set.has(new Date(cur).toISOString().slice(0, 10))) { streak++; cur -= 86400000 }
  return { streak, played: rows.length }
}

export default async (req: Request, context: Context) => {
  const action = context.params.action
  const day = nzDay()

  if (action === "today" && req.method === "GET") {
    const q = await todaysQuiz(day)
    // cache at the CDN until just after NZ midnight
    const nzNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Pacific/Auckland" }))
    const left = Math.max(60, Math.floor((24 * 3600) - (nzNow.getHours() * 3600 + nzNow.getMinutes() * 60 + nzNow.getSeconds())))
    return json(publicQuiz(q), 200, `public, s-maxage=${Math.min(left, 3600)}`)
  }

  if (action === "answer" && req.method === "POST") {
    let body: any
    try { body = await req.json() } catch { return json({ error: "bad request" }, 400) }
    const q = await todaysQuiz(day)
    if (body?.day && body.day !== day) return json({ error: "That challenge has finished. Here's today's.", stale: true }, 409)
    const answers: number[] = Array.isArray(body?.answers) ? body.answers.slice(0, q.questions.length).map((n: any) => Number(n)) : []
    if (answers.length !== q.questions.length) return json({ error: "Answer every question first." }, 400)
    const results = q.questions.map((qq, i) => ({ correct: qq.answer, right: answers[i] === qq.answer, explain: qq.explain }))
    const score = results.filter((x) => x.right).length
    const user = await currentUser(req)
    let counted = false, already = false
    if (user) {
      const ins = await db().sql<any>`
        INSERT INTO quiz_results (user_id, day, score, answers) VALUES (${user.id}, ${day}, ${score}, ${JSON.stringify(answers)}::jsonb)
        ON CONFLICT (user_id, day) DO NOTHING RETURNING score`
      counted = ins.length > 0
      already = !counted
    }
    const streak = user ? await streakFor(user.id, day) : null
    return json({ day, number: q.number, score, of: q.questions.length, results, signedIn: !!user, counted, already, streak })
  }

  if (action === "board" && req.method === "GET") {
    const top = await db().sql<any>`
      SELECT u.id, u.name, u.email, u.plus_kind, u.callsign, r.score, r.created_at FROM quiz_results r JOIN users u ON u.id = r.user_id
      WHERE r.day = ${day} ORDER BY r.score DESC, r.created_at ASC LIMIT 10`
    const [{ n }] = await db().sql<any>`SELECT COUNT(*)::int AS n FROM quiz_results WHERE day = ${day}`
    const user = await currentUser(req)
    const me = user ? { ...(await streakFor(user.id, day)), today: (await db().sql<any>`SELECT score FROM quiz_results WHERE user_id = ${user.id} AND day = ${day}`)[0]?.score ?? null } : null
    return json({ day, players: n, top: top.map((t: any) => ({ name: founders().includes(String(t.email).toLowerCase()) ? "MAVERICK" : t.callsign || firstName(t), score: t.score, you: user?.id === t.id,
      // a small tag beside the name: the founder, and Founding Spotters (supporters who chose to back the site)
      tag: founders().includes(String(t.email).toLowerCase()) ? "founder" : t.plus_kind === "founding" ? "founding" : null })), me })
  }

  return json({ error: "not found" }, 404)
}

export const config: Config = {
  path: "/api/quiz/:action",
  rateLimit: { action: "rate_limit", windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
