// Local stand-in for Netlify: static files + the same /api routes, reading dev/data/
import { createServer } from "node:http"
import { readFileSync, existsSync, readdirSync } from "node:fs"
import { extname, join } from "node:path"
import { AIRPORTS } from "../netlify/lib/airports.mts"
import { fetchSnapshot } from "../netlify/lib/adsb.mts"
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" }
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
  if (req.method === "POST") { res.writeHead(200); return res.end("ok") }
  const p = join("public", url.pathname === "/" ? "index.html" : url.pathname)
  if (!existsSync(p)) { res.writeHead(404); return res.end() }
  res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p))
}).listen(8888, () => console.log("http://localhost:8888"))
