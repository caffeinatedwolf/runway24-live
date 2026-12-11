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

const FULL = { LAX: "Los Angeles International", SFO: "San Francisco International", LHR: "London Heathrow Airport", AMS: "Amsterdam Airport Schiphol", SAN: "San Diego International Airport", BUR: "Hollywood Burbank Airport", DEN: "Denver International Airport", DFW: "Dallas Fort Worth International Airport", JFK: "New York JFK Airport", ATL: "Atlanta Hartsfield–Jackson Airport", MAN: "Manchester Airport", SEA: "Seattle–Tacoma International Airport", LAS: "Harry Reid International Airport, Las Vegas", WSI: "Western Sydney International (Nancy-Bird Walton) Airport" }
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
const index = readFileSync(`${root}public/live.html`, "utf8")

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

if (!index.includes("<!-- share:start -->")) throw new Error("live.html is missing the share markers")

let n = 0
for (const [code, ap] of Object.entries(AIRPORTS)) {
  const name = FULL[code] ?? `${ap.name} Airport`
  const slug = code.toLowerCase()
  let html = swap(index, {
    title: `${name} live – every arrival and departure | Runway 24 Live`,
    description: `Watch planes at ${ap.name} (${code}) live on the map, then replay the last 24 hours of arrivals and departures. Free to watch – built for plane spotters.`,
    url: `https://runway24.live/${slug}/`,
    // a picture of a real day of traffic there (video/og-images.mjs), if one has been made
    image: existsSync(`${root}public/og/${slug}.png`) ? `https://runway24.live/og/${slug}.png` : null,
  })
  // the airport's own picture replaces the site-wide one
  if (existsSync(`${root}public/og/${slug}.png`)) html = html.replace(/\n\s*<meta property="og:image" content="https:\/\/runway24\.live\/og-image\.png">/, "")
  // In the browser, become /#bne so the app opens this airport (and links keep working the old way)
  html = html.replace("<head>", `<head>\n  <script>if(!location.hash)history.replaceState(null,"","/live"+location.search+"#${slug}")</script>`)
  mkdirSync(`${root}public/${slug}`, { recursive: true })
  writeFileSync(`${root}public/${slug}/index.html`, html)
  n++
}
console.log(`share pages: ${n} airports`)

// ── Airport guides: public/guide/<code>/index.html, each with its own title and description ──
const guide = readFileSync(`${root}public/guide.html`, "utf8")
for (const [code, ap] of Object.entries(AIRPORTS)) {
  const name = FULL[code] ?? `${ap.name} Airport`
  const slug = code.toLowerCase()
  const html = swap(guide, {
    title: `${name} plane spotting guide: when to go, where to stand | Runway 24 Live`,
    description: `A spotter's guide to ${ap.name} (${code}): the busiest hours, spotting locations, the airlines and aircraft types that fly there, rare visitors and radio frequencies. Built from every flight we record.`,
    url: `https://runway24.live/guide/${slug}/`,
    image: existsSync(`${root}public/og/${slug}.png`) ? `https://runway24.live/og/${slug}.png` : null,
  })
  mkdirSync(`${root}public/guide/${slug}`, { recursive: true })
  writeFileSync(`${root}public/guide/${slug}/index.html`, html)
}
console.log(`guides: ${Object.keys(AIRPORTS).length} airports`)

// ── sitemap.xml and robots.txt, so search engines find every airport page and guide ──
{
  const SITE = "https://runway24.live"
  const today = new Date().toISOString().slice(0, 10)
  const urls = ["/", "/live", "/squawk", "/plus", "/rarity.html", "/compare.html", "/wrapped.html",
    ...Object.keys(AIRPORTS).flatMap((c) => [`/${c.toLowerCase()}/`, `/guide/${c.toLowerCase()}/`])]
  writeFileSync(`${root}public/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod></url>`).join("\n") + "\n</urlset>\n")
  writeFileSync(`${root}public/robots.txt`, `User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /hangar.html\n\nSitemap: ${SITE}/sitemap.xml\n`)
  console.log(`sitemap: ${urls.length} pages`)
}

// ── The home page (public/index.html): one card per airport, the count, the countries, "Just added" ──
// Written between <!--ap:…--> markers, so adding an airport to public/app.js updates the home page at deploy.
const TZ_COUNTRY = { "Pacific/Auckland": "New Zealand", "Europe/London": "United Kingdom", "Europe/Amsterdam": "Netherlands" }
const countryOf = (a) => a.country || (!a.tz ? "New Zealand" : TZ_COUNTRY[a.tz] || (a.tz.startsWith("Australia/") ? "Australia" : a.tz.startsWith("America/") ? "United States" : a.tz.split("/")[0]))
const list = Object.values(AIRPORTS)
const countries = [...new Set(list.map(countryOf))]
const cardsHtml = list.map((a) => {
  const slug = a.code.toLowerCase(), tz = a.tz || "Pacific/Auckland", country = countryOf(a)
  const pic = existsSync(`${root}public/og/${slug}.png`) ? ` style="background-image:url(/og/${slug}.png)"` : ""
  return `<a class="ap" href="/live#${slug}" data-code="${a.code}" data-name="${esc(a.name)}" data-country="${esc(country)}" data-tz="${tz}">` +
    `<span class="ap-pic"${pic}></span><span class="ap-body"><span class="nm"><b>${a.code}</b><span>${esc(a.name)}</span></span>` +
    `<span class="meta"><span class="t">${esc(country)}</span><span class="live"><i class="dot"></i>Live</span></span></span></a>`
}).join("\n      ")
const added = list.slice(-2).map((a) => a.name).join(" and ")
const fill = (html, key, value) => html.replace(new RegExp(`<!--ap:${key}-->[\\s\\S]*?<!--/ap:${key}-->`), `<!--ap:${key}-->${value}<!--/ap:${key}-->`)
let home = readFileSync(`${root}public/index.html`, "utf8")
home = fill(home, "cards", cardsHtml)
home = fill(home, "count", String(list.length))
home = fill(home, "countries", `airports in ${countries.length} ${countries.length === 1 ? "country" : "countries"}`)
home = fill(home, "added", esc(added))
writeFileSync(`${root}public/index.html`, home)
console.log(`home page: ${list.length} airports in ${countries.length} countries; just added ${added}`)

