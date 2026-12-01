// Local stand-in for Netlify: static files + the same /api routes, reading dev/data/
import { createServer } from "node:http"
import { readFileSync, existsSync, readdirSync } from "node:fs"
import { extname, join } from "node:path"
import { AIRPORTS } from "../netlify/lib/airports.mts"
import { fetchSnapshot } from "../netlify/lib/adsb.mts"
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".mjs": "text/javascript", ".json": "application/json" }
createServer(async (req, res) => {
  const url = new URL(req.url!, "http://x")
  if (url.pathname === "/config.js" && process.env.LINZ_KEY) {
    res.writeHead(200, { "content-type": "text/javascript" })
    return res.end(`window.R24_CONFIG = { linzKey: ${JSON.stringify(process.env.LINZ_KEY)} };`)
  }
  if (url.pathname.startsWith("/api/trace/")) {
    const r = await fetch("https://api.adsb.lol/1/trace/full/" + url.pathname.slice(11))
    res.writeHead(r.status, { "content-type": "application/json" }); return res.end(Buffer.from(await r.arrayBuffer()))
  }
  if (url.pathname.startsWith("/api/adsb/")) {
    const r = await fetch("https://api.adsb.lol/v2/" + url.pathname.slice(10))
    res.writeHead(r.status, { "content-type": "application/json" }); return res.end(Buffer.from(await r.arrayBuffer()))
  }
  // demo My Hangar (DEMO_HANGAR=1): pretend to be signed in with sample data
  if (process.env.DEMO_HANGAR && url.pathname === "/api/auth/me") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ user: { id: 1, email: "dave@example.com", name: "Dave" } })) }
  if (process.env.DEMO_HANGAR && url.pathname === "/api/hangar") { res.writeHead(200, { "content-type": "application/json" }); return res.end(readFileSync("dev/hangar-demo.json")) }
  if (url.pathname.startsWith("/api/hangar/photo/")) { res.writeHead(302, { location: "https://dummyimage.com/600x400/1a2027/ffc629&text=Your+photo" }); return res.end() }
  if (url.pathname.startsWith("/api/auth/") || url.pathname.startsWith("/api/hangar")) { res.writeHead(401, { "content-type": "application/json" }); return res.end(JSON.stringify({ user: null, error: "Please sign in" })) }
  // Wrapped demo data (dev/wrapped-*.json, made from real recordings)
  const wm = url.pathname.match(/^\/api\/wrapped\/(airport\/[A-Za-z]+|me)$/)
  if (wm) {
    const f = wm[1] === "me" ? "dev/wrapped-me.json" : `dev/wrapped-${wm[1].split("/")[1].toUpperCase()}.json`
    if (wm[1] === "me" && !process.env.DEMO_HANGAR) { res.writeHead(401); return res.end("{}") }
    res.writeHead(existsSync(f) ? 200 : 404, { "content-type": "application/json" }); return res.end(existsSync(f) ? readFileSync(f) : "{}")
  }
  const rm = url.pathname.match(/^\/api\/rarity\/([A-Za-z]+)$/)
  if (rm) {
    const { updateStats } = await import("../public/rarity.mjs")
    const dir = `dev/data/${rm[1].toUpperCase()}`, frames: any[] = [], meta: any = {}
    if (existsSync(dir)) for (const f of readdirSync(dir).sort()) { const b = JSON.parse(readFileSync(`${dir}/${f}`, "utf8")); frames.push(...b.frames); Object.assign(meta, b.meta) }
    frames.sort((a, b) => a[0] - b[0])
    const stats: any = {}
    if (frames.length) updateStats(stats, frames, meta, Date.now() / 1000)
    res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(stats))
  }
  const m = url.pathname.match(/^\/api\/(live|replay)\/([A-Za-z]+)(?:\/([\dT-]+))?$/)
  if (m) {
    const code = m[2].toUpperCase(), ap = AIRPORTS[code]
    if (!ap) { res.writeHead(404); return res.end() }
    res.setHeader("content-type", "application/json")
    if (m[1] === "live") return res.end(JSON.stringify({ airport: code, ...(await fetchSnapshot(ap)) }))
    const dir = `dev/data/${code}`
    if (!m[3]) return res.end(JSON.stringify({ airport: code, hours: existsSync(dir) ? readdirSync(dir).map((f) => f.replace(".json", "")).sort() : [], now: Math.round(Date.now() / 1000) }))
    const f = `${dir}/${m[3]}.json`
    if (!existsSync(f)) { res.writeHead(404); return res.end("{}") }
    return res.end(readFileSync(f))
  }
  if (req.method === "POST" && !url.pathname.startsWith("/api/quiz/")) { res.writeHead(200); return res.end("ok") }
  // Daily Challenge demo (dev/quiz-demo.json, a full quiz with answers)
  if (url.pathname.startsWith("/api/quiz/")) {
    const q = JSON.parse(readFileSync("dev/quiz-demo.json", "utf8"))
    res.writeHead(200, { "content-type": "application/json" })
    if (url.pathname.endsWith("/today")) return res.end(JSON.stringify({ day: q.day, number: q.number, questions: q.questions.map(({ kind, prompt, options, svg }: any) => ({ kind, prompt, options, svg })) }))
    if (url.pathname.endsWith("/board")) return res.end(JSON.stringify({ day: q.day, players: 3, top: [{ name: "Dave", score: 5 }, { name: "Mia", score: 4 }, { name: "Spotter 7", score: 2 }], me: null }))
    let body = ""; for await (const c of req) body += c
    const answers = JSON.parse(body).answers
    const results = q.questions.map((x: any, i: number) => ({ correct: x.answer, right: answers[i] === x.answer, explain: x.explain }))
    return res.end(JSON.stringify({ day: q.day, number: q.number, score: results.filter((x: any) => x.right).length, of: 5, results, signedIn: false }))
  }
  if (url.pathname === "/quiz" || url.pathname === "/squawk") url.pathname = "/quiz.html"
  if (url.pathname === "/compare" || url.pathname.startsWith("/compare/")) url.pathname = "/compare.html"
  // Aircraft DNA demo (dev/aircraft-demo.json)
  if (url.pathname.startsWith("/api/aircraft/")) {
    const f = "dev/aircraft-demo.json"
    res.writeHead(existsSync(f) ? 200 : 404, { "content-type": "application/json" }); return res.end(existsSync(f) ? readFileSync(f) : '{"error":"no demo"}')
  }
  if (url.pathname.startsWith("/aircraft/")) url.pathname = "/aircraft.html"
  const p = join("public", url.pathname === "/" ? "index.html" : url.pathname)
  if (!existsSync(p)) { res.writeHead(404); return res.end() }
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p))
}).listen(8888, () => console.log("http://localhost:8888"))
