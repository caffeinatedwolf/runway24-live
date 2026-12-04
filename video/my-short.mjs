// "Your own Short" (Runway 24 Plus): makes one member's personal Short and hands it back to the site.
//
// usage (GitHub Actions only): node video/my-short.mjs <job id>
//
// The job's details (airport, style, colours, the name for the title card) are fetched from the site,
// never passed in the workflow inputs: the repository is public, so inputs and logs are public too.
// Nothing personal is printed. The site trusts these calls because they carry a GitHub OIDC token,
// which only this repository's workflows can get, so no shared secret is needed.
import { spawn } from "node:child_process"
import { readFileSync, statSync, mkdirSync } from "node:fs"

const BASE = process.env.R24_BASE || "https://runway24.live"
const AUDIENCE = "runway24.live"
const CHUNK = 3 * 1024 * 1024 // stays under Netlify's request size limit
const root = new URL("..", import.meta.url).pathname
const id = process.argv[2]
if (!/^[a-f0-9]{32}$/.test(id || "")) throw new Error("bad job id")

async function oidc() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, tok = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN
  if (!url || !tok) throw new Error("no OIDC token available (needs permissions: id-token: write)")
  const r = await fetch(`${url}&audience=${AUDIENCE}`, { headers: { authorization: `bearer ${tok}` } })
  if (!r.ok) throw new Error(`OIDC ${r.status}`)
  return (await r.json()).value
}
// tokens last a few minutes, so fetch a fresh one for each call
async function call(path, opts = {}) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${BASE}/api/myshort/${path}`, { ...opts, headers: { ...(opts.headers || {}), authorization: `Bearer ${await oidc()}` } })
    if (r.ok) return r.json()
    if (attempt >= 3 || r.status < 500) throw new Error(`${path.split("/")[0]} ${r.status} ${(await r.text()).slice(0, 200)}`)
    await new Promise((res) => setTimeout(res, 3000 * attempt))
  }
}
const run = (cmd, args, env = {}) => new Promise((res, rej) =>
  spawn(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }).on("close", (c) => (c ? rej(new Error(`${args[1] || cmd} failed (${c})`)) : res())))

try {
  const job = await call(`job/${id}`)
  console.log(`job ${id}: ${job.airport}, style ${job.style}, theme ${job.theme}`)
  mkdirSync(`${root}video/out`, { recursive: true })
  const out = `${root}video/out/my-${id}.mp4`
  await run("node", [`${root}video/backdrop.mjs`, job.airport, `${root}video/out/${job.airport}-map.png`])
  await run("node", ["--expose-gc", `${root}video/render.mjs`, job.airport, job.when || "last24", out], {
    R24_FOR: job.name || "", R24_THEME: String(job.theme ?? 0), R24_SPECIAL: job.style === "birthday" ? "none" : job.style || "none", R24_CRF: "23",
    R24_BIRTHDAY: job.style === "birthday" ? "1" : "",
  })
  const buf = readFileSync(out)
  const stats = JSON.parse(readFileSync(out.replace(/\.mp4$/, ".json"), "utf8"))
  const n = Math.ceil(buf.length / CHUNK)
  for (let i = 0; i < n; i++) {
    await call(`chunk/${id}/${i}`, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: buf.subarray(i * CHUNK, (i + 1) * CHUNK) })
  }
  await call(`done/${id}`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ chunks: n, size: statSync(out).size, label: stats.label, special: stats.special, arrivals: stats.arrivals, departures: stats.departures }) })
  console.log(`delivered ${(buf.length / 1048576).toFixed(1)} MB in ${n} parts`)
} catch (e) {
  console.error(e.message)
  await call(`fail/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ error: String(e.message).slice(0, 300) }) }).catch(() => {})
  process.exit(1)
}
