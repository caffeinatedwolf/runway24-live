import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { db } from "../lib/auth.mts"
// @ts-ignore plain JS module shared with the browser
import { LIVERIES } from "../../public/rarity.mjs"
// NZ CAA aircraft register (aircraft facts only; owner names and addresses are not included)
import nzRegister from "../data/nz-register.json" with { type: "json" }

const NZ: Record<string, any[]> = (nzRegister as any).aircraft
let nzByHex: Map<string, string> | null = null
function nzLookup(reg: string | null, hex: string | null) {
  if (!reg && hex) {
    nzByHex ??= new Map(Object.entries(NZ).filter(([, v]) => v[6]).map(([k, v]) => [v[6], k]))
    reg = nzByHex.get(hex) || null
  }
  const v = reg ? NZ[reg] : null
  if (!v) return null
  return { reg, category: v[0], registered: v[1] || null, manufacturer: v[2], model: v[3], serial: v[4], mtowKg: v[5], hex: v[6] || null,
    source: "NZ CAA aircraft register", updated: (nzRegister as any).updated }
}

// GET /api/aircraft/ZK-NZE (or a hex code like c820d1) -> Aircraft DNA lite:
// registration details from adsbdb.com plus everything our own recordings know about this airframe.
const json = (d: unknown, status = 200, cdn = "public, s-maxage=900, stale-while-revalidate=3600") =>
  Response.json(d, { status, headers: { "cache-control": "public, max-age=300", "netlify-cdn-cache-control": cdn } })

const infoStore = () => getStore({ name: "aircraft-info", consistency: "strong" })
const INFO_TTL = 30 * 86400

async function adsbdb(key: string) {
  const store = infoStore()
  const cached = (await store.get(key, { type: "json" })) as any
  if (cached && Date.now() / 1000 - cached.at < INFO_TTL) return cached.data
  let data: any = null
  try {
    const r = await fetch(`https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(6000) })
    if (r.ok) data = (await r.json())?.response?.aircraft || null
  } catch { return cached?.data ?? null }
  await store.setJSON(key, { at: Date.now() / 1000, data })
  return data
}

export default async (req: Request, context: Context) => {
  const raw = decodeURIComponent(context.params.id || "").trim()
  if (!/^[A-Za-z0-9-]{3,10}$/.test(raw)) return json({ error: "Enter a registration like ZK-NZE or N12345." }, 400, "no-store")
  const isHex = /^[0-9a-fA-F]{6}$/.test(raw) && !raw.includes("-")
  const key = isHex ? raw.toLowerCase() : raw.toUpperCase()

  // our own visit log (by hex, or by registration)
  const rows = isHex
    ? await db().sql<any>`
        SELECT hex, airport, day, reg, type, callsigns, first_seen, last_seen, arrivals, departures, military, rarity
        FROM airframe_days WHERE hex = ${key} ORDER BY day DESC, last_seen DESC LIMIT 400`
    : await db().sql<any>`
        SELECT hex, airport, day, reg, type, callsigns, first_seen, last_seen, arrivals, departures, military, rarity
        FROM airframe_days WHERE reg = ${key} ORDER BY day DESC, last_seen DESC LIMIT 400`
  const info = await adsbdb(key)
  const nz = nzLookup(info?.registration?.toUpperCase() || rows[0]?.reg || (isHex ? null : key), isHex ? key : null)
  const hex = rows[0]?.hex || (isHex ? key : info?.mode_s ? String(info.mode_s).toLowerCase() : nz?.hex || null)
  const reg = (info?.registration || rows[0]?.reg || nz?.reg || (isHex ? "" : key)).toUpperCase()
  if (!rows.length && !info && !nz) return json({ error: `We don't know ${key} yet. Aircraft appear here once they've visited one of our airports.` }, 404, "public, s-maxage=600")

  // airline-operated aircraft show their operator; private owners' names are left out
  const airline = !!info?.registered_owner_operator_flag_code
  const airports: Record<string, { days: number; arrivals: number; departures: number; last: string }> = {}
  const callsigns: Record<string, number> = {}
  let arrivals = 0, departures = 0, maxRarity = 0
  for (const r of rows) {
    const a = (airports[r.airport] ??= { days: 0, arrivals: 0, departures: 0, last: "" })
    a.days++; a.arrivals += r.arrivals; a.departures += r.departures
    if (!a.last || r.last_seen > a.last) a.last = r.last_seen
    arrivals += r.arrivals; departures += r.departures; maxRarity = Math.max(maxRarity, r.rarity)
    for (const c of String(r.callsigns || "").split(",").filter(Boolean)) callsigns[c] = (callsigns[c] || 0) + 1
  }
  const collectors = hex
    ? Number((await db().sql<any>`SELECT COUNT(DISTINCT user_id) AS n FROM sightings WHERE hex = ${hex} AND NOT manual`)[0]?.n || 0)
    : 0
  const times = rows.flatMap((r: any) => [r.first_seen, r.last_seen]).map((t: any) => new Date(t).getTime()).filter(Boolean)

  return json({
    reg, hex,
    type: info?.icao_type || rows[0]?.type || "",
    model: !info && nz ? `${nz.manufacturer} ${nz.model}` : info ? `${info.manufacturer || ""} ${String(info.type || "").replace(/(\d) (\d)/, "$1-$2")}`.trim() : "",
    manufacturer: info?.manufacturer || "",
    operator: airline ? info.registered_owner : null,
    operatorCode: info?.registered_owner_operator_flag_code || null,
    country: info?.registered_owner_country_name || (nz ? "New Zealand" : null),
    countryCode: info?.registered_owner_country_iso_name || null,
    livery: LIVERIES[reg] || null,
    military: rows.some((r: any) => r.military),
    seen: rows.length ? {
      first: new Date(Math.min(...times)).toISOString(),
      last: new Date(Math.max(...times)).toISOString(),
      days: rows.length, arrivals, departures, maxRarity,
      airports: Object.entries(airports).map(([code, v]) => ({ code, ...v })).sort((a, b) => b.days - a.days),
      callsigns: Object.entries(callsigns).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c, n]) => ({ callsign: c, days: n })),
      recent: rows.slice(0, 30).map((r: any) => ({ day: r.day, airport: r.airport, callsigns: r.callsigns, arrivals: r.arrivals, departures: r.departures, first: r.first_seen, last: r.last_seen })),
    } : null,
    collectors,
    register: nz,
    source: info ? "adsbdb.com" : null,
  })
}

export const config: Config = {
  path: "/api/aircraft/:id",
  rateLimit: { action: "rate_limit", windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
