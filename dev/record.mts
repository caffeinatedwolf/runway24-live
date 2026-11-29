// Local test recorder: same format as the collector, written to dev/data/
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { AIRPORTS } from "../netlify/lib/airports.mts"
import { fetchSnapshot } from "../netlify/lib/adsb.mts"
import { hourKey } from "../netlify/lib/store.mts"
mkdirSync("dev/data/AKL", { recursive: true }); mkdirSync("dev/data/WEL", { recursive: true })
async function once() {
  for (const code of Object.keys(AIRPORTS)) {
    try {
      const s = await fetchSnapshot(AIRPORTS[code])
      const hour = hourKey(s.t), f = `dev/data/${code}/${hour}.json`
      const b = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : { airport: code, hour, meta: {}, frames: [] }
      if (!b.frames.some((x) => x[0] === s.t)) { b.frames.push([s.t, s.rows]); Object.assign(b.meta, s.meta) }
      writeFileSync(f, JSON.stringify(b))
    } catch (e) { console.error(code, e.message) }
  }
}
for (;;) { await once(); await new Promise((r) => setTimeout(r, 10000)) }
