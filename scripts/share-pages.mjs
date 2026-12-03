// Builds one share page per airport (runway24.live/bne, /akl, ...) so that a link pasted
// into Facebook, WhatsApp, Messages etc. shows that airport's name in its preview.
// Link previews ignore everything after "#", so runway24.live/#bne always looked like the home page.
// Each page is index.html with its own title and preview tags; in the browser it switches to /#bne.
// Runs on every Netlify build (see netlify.toml); the pages it writes are not kept in git.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import vm from "node:vm"

const root = new URL("..", import.meta.url).pathname
const src = readFileSync(`${root}public/app.js`, "utf8")
const start = src.indexOf("const AIRPORTS = {")
const end = src.indexOf("\n  };", start)
const AIRPORTS = vm.runInNewContext("(" + src.slice(start + "const AIRPORTS = ".length, end + 4).replace(/;\s*$/, "") + ")")

const FULL = { LAX: "Los Angeles International", SFO: "San Francisco International" }
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
const index = readFileSync(`${root}public/index.html`, "utf8")

const tags = ({ title, description, url }) => `<title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Runway 24 Live">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta name="twitter:card" content="summary_large_image">`

// Swap the block between the share markers in index.html
const swap = (html, t) => html.replace(/<!-- share:start -->[\s\S]*?<!-- share:end -->/, `<!-- share:start -->\n  ${tags(t)}\n  <!-- share:end -->`)

if (!index.includes("<!-- share:start -->")) throw new Error("index.html is missing the share markers")

let n = 0
for (const [code, ap] of Object.entries(AIRPORTS)) {
  const name = FULL[code] ?? `${ap.name} Airport`
  const slug = code.toLowerCase()
  let html = swap(index, {
    title: `${name} live – every arrival and departure | Runway 24 Live`,
    description: `Watch planes at ${ap.name} (${code}) live on the map, then replay the last 24 hours of arrivals and departures. Free, no sign-up – built for plane spotters.`,
    url: `https://runway24.live/${slug}/`,
  })
  // In the browser, become /#bne so the app opens this airport (and links keep working the old way)
  html = html.replace("<head>", `<head>\n  <script>if(!location.hash)history.replaceState(null,"","/"+location.search+"#${slug}")</script>`)
  mkdirSync(`${root}public/${slug}`, { recursive: true })
  writeFileSync(`${root}public/${slug}/index.html`, html)
  n++
}
console.log(`share pages: ${n} airports`)
