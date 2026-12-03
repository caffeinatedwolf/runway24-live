// Builds one share page per airport (runway24.live/bne, /akl, ...) so that a link pasted
// into Facebook, WhatsApp, Messages etc. shows that airport's name in its preview.
// Link previews ignore everything after "#", so runway24.live/#bne always looked like the home page.
// Each page is index.html with its own title and preview tags; in the browser it switches to /#bne.
// Runs on every Netlify build (see netlify.toml); the pages it writes are not kept in git.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs"
import vm from "node:vm"

const root = new URL("..", import.meta.url).pathname
const src = readFileSync(`${root}public/app.js`, "utf8")
const start = src.indexOf("const AIRPORTS = {")
const end = src.indexOf("\n  };", start)
const AIRPORTS = vm.runInNewContext("(" + src.slice(start + "const AIRPORTS = ".length, end + 4).replace(/;\s*$/, "") + ")")

const FULL = { LAX: "Los Angeles International", SFO: "San Francisco International", LHR: "London Heathrow Airport", AMS: "Amsterdam Airport Schiphol" }
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
const index = readFileSync(`${root}public/index.html`, "utf8")

const tags = ({ title, description, url, image }) => `<title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Runway 24 Live">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">${image ? `
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">` : ""}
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
    // a picture of a real day of traffic there (video/og-images.mjs), if one has been made
    image: existsSync(`${root}public/og/${slug}.png`) ? `https://runway24.live/og/${slug}.png` : null,
  })
  // the airport's own picture replaces the site-wide one
  if (existsSync(`${root}public/og/${slug}.png`)) html = html.replace(/\n\s*<meta property="og:image" content="https:\/\/runway24\.live\/og-image\.png">/, "")
  // In the browser, become /#bne so the app opens this airport (and links keep working the old way)
  html = html.replace("<head>", `<head>\n  <script>if(!location.hash)history.replaceState(null,"","/"+location.search+"#${slug}")</script>`)
  mkdirSync(`${root}public/${slug}`, { recursive: true })
  writeFileSync(`${root}public/${slug}/index.html`, html)
  n++
}
console.log(`share pages: ${n} airports`)
