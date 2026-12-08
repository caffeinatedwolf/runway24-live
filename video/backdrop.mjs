// Renders the dark map behind the video (same OpenFreeMap style as the site) as a 1080x1920 PNG.
// usage: node video/backdrop.mjs AKL out/AKL-map.png
import { chromium } from "playwright"
import { W, H, loadAirports, zoomFor } from "./lib.mjs"

const [code, out] = process.argv.slice(2)
const root = new URL("..", import.meta.url).pathname
const ap = loadAirports(root)[code]
if (!ap) throw new Error(`unknown airport ${code}`)

const html = `<!doctype html><html><head>
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css">
<script src="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js"></script>
<style>html,body,#m{margin:0;width:${W}px;height:${H}px;background:#010c24}.maplibregl-ctrl{display:none}</style></head>
<body><div id="m"></div><script>
const map = new maplibregl.Map({ container: "m", style: "https://tiles.openfreemap.org/styles/dark",
  center: [${ap.lon}, ${ap.lat}], zoom: ${zoomFor(ap)}, interactive: false, attributionControl: false, fadeDuration: 0 });
// R24_NO_LABELS=1 (Guess the airport): no place names on the map, so it doesn't give the answer away
if (${!!process.env.R24_NO_LABELS}) map.once("load", () => { for (const l of map.getStyle().layers) if (l.type === "symbol") map.setLayoutProperty(l.id, "visibility", "none") });
map.once("idle", () => { window.ready = true });
</script></body></html>`

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined })
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
await page.setContent(html)
await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 })
await page.waitForTimeout(500)
await page.screenshot({ path: out })
await browser.close()
console.log("backdrop", out)
