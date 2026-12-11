import { fetchNearby } from "./adsb.mts"
import { landsInstead } from "./landed.mts"
import { getStore } from "@netlify/blobs"
import { AIRPORTS, type Airport } from "./airports.mts"
// @ts-ignore plain JS module shared with the browser
import { rarity } from "../../public/rarity.mjs"

// ---------- subscribers ----------
// One blob holds every subscriber (small list, rare writes). Key: subscriber id
// (random, also used in confirm/unsubscribe links).
export type Prefs = { quad: boolean; wide: boolean; mil: boolean; rare?: boolean; custom: string[] }
export type Subscriber = {
  id: string
  email: string
  airports: string[]
  prefs: Prefs
  confirmed: boolean
  confirmSent: boolean
  created: number
}
type Index = { subs: Record<string, Subscriber> }

export const subsStore = () => getStore({ name: "subscribers", consistency: "strong" })
export const sentStore = () => getStore({ name: "alerts-sent", consistency: "strong" })

export async function loadIndex(): Promise<Index> {
  return ((await subsStore().get("index", { type: "json" })) as Index | null) ?? { subs: {} }
}
export async function saveIndex(idx: Index) {
  await subsStore().setJSON("index", idx)
}

export function newId() {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("")
}

export function cleanPrefs(p: any): Prefs {
  const custom = String(p?.custom ?? "")
    .split(/[\s,;]+/)
    .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, ""))
    .filter((s) => s.length >= 2 && s.length <= 8)
    .slice(0, 20)
  return { quad: !!p?.quad, wide: !!p?.wide, mil: !!p?.mil, rare: !!p?.rare, custom }
}

// ---------- what counts as interesting ----------
export const QUAD = new Set(["A388", "B744", "B748", "B742", "B74S", "A342", "A343", "A345", "A346", "A124", "A225", "IL76", "C17", "B52", "K35R", "E3TF", "C5M", "A400"])
const WIDE = new Set([...QUAD, "B77W", "B77L", "B772", "B773", "B778", "B779", "B788", "B789", "B78X", "A359", "A35K", "A332", "A333", "A338", "A339", "B762", "B763", "B764", "MD11", "DC10", "A306", "A310"])
const TYPE_NAMES: Record<string, string> = {
  A388: "Airbus A380", B744: "Boeing 747-400", B748: "Boeing 747-8", B742: "Boeing 747-200", A346: "Airbus A340-600", A343: "Airbus A340-300",
  A124: "Antonov An-124", A225: "Antonov An-225", IL76: "Ilyushin Il-76", C17: "Boeing C-17 Globemaster", A400: "Airbus A400M", B52: "Boeing B-52",
  B77W: "Boeing 777-300ER", B77L: "Boeing 777-200LR/F", B772: "Boeing 777-200", B778: "Boeing 777-8", B779: "Boeing 777-9", B788: "Boeing 787-8",
  B789: "Boeing 787-9", B78X: "Boeing 787-10", A359: "Airbus A350-900", A35K: "Airbus A350-1000", A332: "Airbus A330-200", A333: "Airbus A330-300",
  A339: "Airbus A330-900neo", B763: "Boeing 767-300", B764: "Boeing 767-400", MD11: "McDonnell Douglas MD-11", C130: "Lockheed C-130 Hercules",
  C30J: "Lockheed C-130J Hercules", P8: "Boeing P-8 Poseidon", K35R: "Boeing KC-135",
  A320: "Airbus A320", A20N: "Airbus A320neo", A321: "Airbus A321", A21N: "Airbus A321neo", A319: "Airbus A319", B738: "Boeing 737-800",
  B38M: "Boeing 737 MAX 8", B39M: "Boeing 737 MAX 9", BCS3: "Airbus A220-300", E190: "Embraer E190", AT76: "ATR 72-600", AT75: "ATR 72-500",
  DH8C: "Dash 8-300", DH8D: "Dash 8 Q400", SF34: "Saab 340", CVLT: "Convair 580", CVLP: "Convair 580", C208: "Cessna Caravan", B190: "Beech 1900",
}
export const typeName = (t: string) => TYPE_NAMES[t] || t || "Unknown type"

export type Plane = { hex: string; cs: string; type: string; reg: string; mil: boolean; cat: string; lat: number; lon: number; alt: number; gs: number; track: number }

// Which of a subscriber's rules does this plane meet? Returns a short reason, or null.
export const RARE_ALERT_SCORE = 60
export function matches(p: Plane, prefs: Prefs, score = 0): string | null {
  if (prefs.rare && score >= RARE_ALERT_SCORE) return `rarity score ${score}`
  if (prefs.quad && QUAD.has(p.type)) return "4-engine heavy"
  if (prefs.mil && p.mil) return "military"
  const reg = p.reg.replace("-", "")
  for (const c of prefs.custom) {
    const cc = c.replace("-", "")
    if (cc === p.type || (reg && cc === reg) || (cc.length === 3 && p.cs.startsWith(cc)) || (cc.length > 3 && p.cs === cc)) return `your pick: ${c}`
  }
  if (prefs.wide && (WIDE.has(p.type) || p.cat === "A5")) return "widebody"
  return null
}

// ---------- geometry ----------
const toRad = (d: number) => (d * Math.PI) / 180
export function distNm(a: number, b: number, c: number, d: number) {
  const dLat = toRad(c - a), dLon = toRad(d - b)
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(dLon / 2) ** 2
  return 2 * 3440.065 * Math.asin(Math.sqrt(x))
}
export function bearing(a: number, b: number, c: number, d: number) {
  const y = Math.sin(toRad(d - b)) * Math.cos(toRad(c))
  const x = Math.cos(toRad(a)) * Math.sin(toRad(c)) - Math.sin(toRad(a)) * Math.cos(toRad(c)) * Math.cos(toRad(d - b))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

// ---------- routes (adsbdb.com) ----------
export type Route = { airline?: string; origin?: { iata: string; city: string }; dest?: { iata: string; icao: string; city: string } } | null
export async function lookupRoute(cs: string): Promise<Route> {
  if (!cs || /^ZK[A-Z]{3}$/.test(cs)) return null
  try {
    const r = await fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cs)}`, { signal: AbortSignal.timeout(5000) })
    if (!r.ok) return null
    const fr = (await r.json())?.response?.flightroute
    if (!fr) return null
    return {
      airline: fr.airline?.name,
      origin: fr.origin && { iata: fr.origin.iata_code || fr.origin.icao_code, city: fr.origin.municipality || fr.origin.name },
      dest: fr.destination && { iata: fr.destination.iata_code, icao: fr.destination.icao_code, city: fr.destination.municipality || fr.destination.name },
    }
  } catch {
    return null
  }
}

// ---------- email (Resend) ----------
const SITE = () => Netlify.env.get("SITE_URL") || "https://runway24.live"
const FROM = () => Netlify.env.get("ALERTS_FROM") || "Runway 24 Live <alerts@runway24.live>"
export const emailReady = () => !!Netlify.env.get("RESEND_API_KEY")

type Mail = { to: string; subject: string; html: string; text: string; unsubUrl?: string }

// ---------- daily email budget (6 Dec 2026) ----------
// Resend's free plan allows EMAIL_DAILY_LIMIT (default 100) emails a day, and sign-in links, Plus welcomes and
// your-own-Short emails share it. So alerts (rare aircraft, go-arounds) may only use the budget minus a reserve
// kept for those, and each person gets at most ALERTS_PER_PERSON alert emails a day. Counted per UTC day.
const DAILY_LIMIT = () => Number(Netlify.env.get("EMAIL_DAILY_LIMIT") || 100)
const RESERVE = () => Number(Netlify.env.get("EMAIL_RESERVE") || 30)
const ALERTS_PER_PERSON = () => Number(Netlify.env.get("ALERTS_PER_PERSON") || 6)
const mailStore = () => getStore({ name: "mail", consistency: "strong" })
async function budget(mails: Mail[], alerts: boolean) {
  const day = new Date().toISOString().slice(0, 10)
  const st = mailStore()
  const c = ((await st.get(`count/${day}`, { type: "json" })) as { total: number; per: Record<string, number> } | null) || { total: 0, per: {} }
  let ok = mails
  if (alerts) {
    const room = Math.max(0, DAILY_LIMIT() - RESERVE() - c.total)
    ok = []
    for (const m of mails) {
      const k = m.to.toLowerCase()
      if (ok.length >= room || (c.per[k] || 0) >= ALERTS_PER_PERSON()) continue
      c.per[k] = (c.per[k] || 0) + 1
      ok.push(m)
    }
    if (ok.length < mails.length) console.warn(`email budget: held back ${mails.length - ok.length} alert emails today (${c.total} sent so far)`)
  } else if (c.total >= DAILY_LIMIT()) console.warn(`email budget: over the daily limit (${c.total}), sending anyway: not an alert`)
  c.total += ok.length
  if (ok.length) await st.setJSON(`count/${day}`, c)
  return ok
}

export async function sendMail(mails: Mail[], opts: { alert?: boolean } = {}) {
  const key = Netlify.env.get("RESEND_API_KEY")
  if (!key || !mails.length) return false
  mails = await budget(mails, !!opts.alert).catch(() => mails)
  if (!mails.length) return false
  for (let i = 0; i < mails.length; i += 100) {
    const batch = mails.slice(i, i + 100).map((m) => ({
      from: FROM(), to: [m.to], subject: m.subject, html: m.html, text: m.text,
      headers: m.unsubUrl ? { "List-Unsubscribe": `<${m.unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
    }))
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(batch),
    })
    if (!r.ok) {
      console.error("resend failed", r.status, await r.text())
      return false
    }
  }
  return true
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const FOOTER = (unsub: string) => `
  <p style="color:#888;font-size:12px;margin-top:28px">You're getting this because you signed up for rare aircraft alerts at runway24.live.<br>
  Runway 24 Live · runway24.live · <a href="${unsub}" style="color:#888">Unsubscribe</a></p>`
const wrap = (body: string) => `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:520px;color:#111">
  <img src="https://runway24.live/logo-email.png" alt="runway24.live" width="240" height="60" style="display:block;border:0;border-radius:6px;margin-bottom:14px">${body}</div>`

export function confirmEmail(sub: Subscriber): Mail {
  const url = `${SITE()}/api/alerts/confirm?id=${sub.id}`
  const unsub = `${SITE()}/api/alerts/unsubscribe?id=${sub.id}`
  const what = describePrefs(sub.prefs)
  return {
    to: sub.email,
    subject: "Confirm your Runway 24 Live aircraft alerts",
    unsubUrl: unsub,
    text: `Confirm your alerts for ${sub.airports.join(", ")} (${what}): ${url}\n\nIf you didn't sign up, ignore this email and nothing will be sent.\n\nRunway 24 Live · runway24.live`,
    html: wrap(`<h2 style="margin:0 0 8px">Confirm your aircraft alerts</h2>
      <p>You asked for alerts at <b>${sub.airports.join(", ")}</b> for: ${esc(what)}.</p>
      <p><a href="${url}" style="display:inline-block;background:#00e5f5;color:#011030;font-weight:700;padding:10px 16px;border-radius:6px;text-decoration:none">Yes, send me alerts</a></p>
      <p style="color:#555">If you didn't sign up, ignore this email and nothing will be sent.</p>${FOOTER(unsub)}`),
  }
}

export function describePrefs(p: Prefs) {
  const parts = []
  if (p.rare) parts.push("anything scoring 60+ on rarity")
  if (p.quad) parts.push("A380s, 747s and other 4-engine jets")
  if (p.wide) parts.push("all widebodies")
  if (p.mil) parts.push("military aircraft")
  if (p.custom.length) parts.push(p.custom.join(", "))
  return parts.join("; ") || "nothing selected"
}

export function alertEmail(sub: Subscriber, ap: Airport, p: Plane, route: Route, etaMin: number, reason: string, rar?: { score: number; label: string }): Mail {
  const unsub = `${SITE()}/api/alerts/unsubscribe?id=${sub.id}`
  const watch = `${SITE()}/live?f=${p.hex}#${ap.code.toLowerCase()}`
  const eta = etaClock(ap, etaMin)
  const name = typeName(p.type)
  const who = [route?.airline, p.cs].filter(Boolean).join(" ")
  const from = route?.origin ? ` from ${route.origin.city} (${route.origin.iata})` : ""
  const dist = Math.round(distNm(p.lat, p.lon, ap.lat, ap.lon))
  const subject = `✈ ${name} inbound to ${ap.code}, ETA ${eta}`
  const lines = [
    `${who || p.hex.toUpperCase()}${from}`,
    `${name}${p.reg ? ` · ${p.reg}` : ""}`,
    `ETA about ${eta} ${ap.code} time (~${etaMin} min)`,
    `Now ${dist} nm out at ${p.alt.toLocaleString()} ft`,
    ...(rar ? [`Rarity ${rar.score}/100 (${rar.label})`] : []),
  ]
  return {
    to: sub.email,
    subject,
    unsubUrl: unsub,
    text: `${lines.join("\n")}\n\nWatch it live: ${watch}\n\nWhy: ${reason}. Unsubscribe: ${unsub}\nRunway 24 Live · runway24.live`,
    html: wrap(`<h2 style="margin:0 0 4px">${esc(name)} inbound to ${esc(ap.name)}</h2>
      <p style="margin:0 0 14px;color:#555">${esc(who || p.hex.toUpperCase())}${esc(from)}</p>
      <table style="border-collapse:collapse;font-size:15px">
        <tr><td style="color:#777;padding:3px 14px 3px 0">ETA</td><td><b>${eta}</b> ${esc(ap.code)} time (~${etaMin} min)</td></tr>
        <tr><td style="color:#777;padding:3px 14px 3px 0">Aircraft</td><td>${esc(name)}${p.reg ? ` · ${esc(p.reg)}` : ""}</td></tr>
        <tr><td style="color:#777;padding:3px 14px 3px 0">Right now</td><td>${dist} nm out, ${p.alt.toLocaleString()} ft, ${p.gs} kt</td></tr>
        ${rar ? `<tr><td style="color:#777;padding:3px 14px 3px 0">Rarity</td><td><b>${rar.score}/100</b> · ${esc(rar.label)}</td></tr>` : ""}
      </table>
      <p><a href="${watch}" style="display:inline-block;background:#00e5f5;color:#011030;font-weight:700;padding:10px 16px;border-radius:6px;text-decoration:none;margin-top:10px">Watch it live</a></p>
      <p style="color:#777;font-size:13px">Alerted because: ${esc(reason)}. ETA is an estimate from current speed.</p>${FOOTER(unsub)}`),
  }
}

// ETA as a clock time at the airport itself (it used to say NZ time even for Heathrow)
const etaClock = (ap: Airport, etaMin: number) =>
  new Date(Date.now() + etaMin * 60_000).toLocaleTimeString("en-NZ", { timeZone: ap.tz || "Pacific/Auckland", hour: "2-digit", minute: "2-digit", hour12: false })

// ---------- round-up: several planes for one person at one airport in one email (7 Dec 2026) ----------
type Item = { p: Plane; route: Route; etaMin: number; why: string; rar: { score: number; label: string } }
export function roundupEmail(sub: Subscriber, ap: Airport, items: Item[]): Mail {
  if (items.length === 1) { const i = items[0]; return alertEmail(sub, ap, i.p, i.route, i.etaMin, i.why, i.rar) }
  items = [...items].sort((a, b) => a.etaMin - b.etaMin)
  const unsub = `${SITE()}/api/alerts/unsubscribe?id=${sub.id}`
  const watch = `${SITE()}/live#${ap.code.toLowerCase()}`
  const top = items.reduce((a, b) => (b.rar.score > a.rar.score ? b : a))
  const subject = `✈ ${items.length} of your planes inbound to ${ap.code}, first at ${etaClock(ap, items[0].etaMin)}`
  const row = (i: Item) => {
    const who = [i.route?.airline, i.p.cs].filter(Boolean).join(" ") || i.p.hex.toUpperCase()
    const from = i.route?.origin ? ` from ${i.route.origin.iata}` : ""
    return { eta: etaClock(ap, i.etaMin), name: typeName(i.p.type), reg: i.p.reg, who, from, rar: i.rar, hex: i.p.hex }
  }
  const rows = items.map(row)
  return {
    to: sub.email,
    subject,
    unsubUrl: unsub,
    text: `${items.length} planes you asked about are heading for ${ap.name} (times are ${ap.code} time):\n\n${rows.map((r) => `${r.eta}  ${r.name}${r.reg ? ` · ${r.reg}` : ""}  ${r.who}${r.from}  (rarity ${r.rar.score})`).join("\n")}\n\nWatch live: ${watch}\n\nOne round-up per airport, at most about once an hour. Unsubscribe: ${unsub}\nRunway 24 Live · runway24.live`,
    html: wrap(`<h2 style="margin:0 0 4px">${items.length} of your planes inbound to ${esc(ap.name)}</h2>
      <p style="margin:0 0 14px;color:#555">Rarest: ${esc(typeName(top.p.type))}${top.p.reg ? ` · ${esc(top.p.reg)}` : ""} (${top.rar.score}/100). Times are ${esc(ap.code)} time, estimated from current speed.</p>
      <table style="border-collapse:collapse;font-size:14px">
        ${rows.map((r) => `<tr><td style="padding:4px 12px 4px 0"><b>${r.eta}</b></td><td style="padding:4px 12px 4px 0"><a href="${SITE()}/live?f=${r.hex}#${ap.code.toLowerCase()}" style="color:#011030">${esc(r.name)}</a>${r.reg ? ` · ${esc(r.reg)}` : ""}</td><td style="padding:4px 12px 4px 0;color:#555">${esc(r.who)}${esc(r.from)}</td><td style="color:#777">${r.rar.score}</td></tr>`).join("")}
      </table>
      <p><a href="${watch}" style="display:inline-block;background:#00e5f5;color:#011030;font-weight:700;padding:10px 16px;border-radius:6px;text-decoration:none;margin-top:10px">Watch ${esc(ap.code)} live</a></p>
      <p style="color:#777;font-size:13px">One round-up per airport, at most about once an hour, so busy airports don't flood your inbox.</p>${FOOTER(unsub)}`),
  }
}
const ROUNDUP_GAP_MS = 60 * 60_000

// ---------- the inbound check (called from the collector every 5 minutes) ----------
const PRIVACY_FLAGS = 4 | 8
const MAX_ETA_MIN = 120

export async function checkAlerts(statsByAirport: Record<string, any> = {}) {
  if (!emailReady()) return
  const idx = await loadIndex()
  const subs = Object.values(idx.subs)

  // send any confirmation emails that are waiting (e.g. sign-ups before email was set up)
  const waiting = subs.filter((s) => !s.confirmed && !s.confirmSent)
  if (waiting.length && (await sendMail(waiting.map(confirmEmail)))) {
    for (const s of waiting) idx.subs[s.id].confirmSent = true
    await saveIndex(idx)
  }

  const live = subs.filter((s) => s.confirmed)
  if (!live.length) return
  const sent = sentStore()
  const day = new Date().toISOString().slice(0, 10)

  // all airports in parallel, so more airports don't push the run past its time limit
  await Promise.all(Object.values(AIRPORTS).map(async (ap) => {
    const mine = live.filter((s) => s.airports.includes(ap.code))
    if (!mine.length) return
    let data: any
    try {
      data = (await fetchNearby(ap.lat, ap.lon, ap.alertNm ?? 250)).data
    } catch { return }

    // planes are gathered per person, then each person gets one round-up for this airport (at most once an hour).
    // A plane counts as sent to someone only once it was in an email they got, so a plane spotted while their hour
    // isn't up is picked up in the next round-up if it's still inbound.
    const now = Date.now()
    const cool: Record<string, boolean> = {}
    await Promise.all(mine.map(async (s) => { const last = Number(await sent.get(`roundup/${s.id}/${ap.code}`)); cool[s.id] = !!last && now - last < ROUNDUP_GAP_MS }))
    const ready = mine.filter((s) => !cool[s.id])
    if (!ready.length) return
    const per: Record<string, Item[]> = {}
    for (const a of data.ac ?? []) {
      if (a.lat == null || a.alt_baro === "ground" || ((a.dbFlags ?? 0) & PRIVACY_FLAGS)) continue
      const p: Plane = {
        hex: a.hex, cs: (a.flight ?? "").trim(), type: a.t ?? "", reg: a.r ?? "", mil: !!((a.dbFlags ?? 0) & 1), cat: a.category ?? "",
        lat: a.lat, lon: a.lon, alt: Math.round(Number(a.alt_baro ?? a.alt_geom ?? 0)), gs: Math.round(a.gs ?? 0), track: Math.round(a.track ?? 0),
      }
      const rar = rarity({ hex: p.hex, cs: p.cs, type: p.type, reg: p.reg, cat: p.cat, mil: p.mil }, statsByAirport[ap.code])
      const hits = ready.map((s) => ({ s, why: matches(p, s.prefs, rar.score) })).filter((h) => h.why)
      if (!hits.length) continue

      const dist = distNm(p.lat, p.lon, ap.lat, ap.lon)
      if (dist < 4 || p.gs < 80) continue
      // Is it coming here? Prefer the published route; otherwise it must be pointing at us and descending.
      let route = await lookupRoute(p.cs)
      // our own landing records beat a wrong published route (ANZ240 "SYD-WLG" actually lands at CHC)
      if (route?.dest?.iata) {
        const instead = await landsInstead(p.cs, route.dest.iata).catch(() => null)
        if (instead && AIRPORTS[instead]) route = { ...route, dest: { iata: instead, icao: AIRPORTS[instead].icao, city: AIRPORTS[instead].name } }
      }
      const routeHere = route?.dest && (route.dest.iata === ap.code || route.dest.icao === ap.icao)
      // a flight number can cover several legs (NZ455 AKL-WLG-CHC); if the published route starts here,
      // this may be the earlier leg landing here, so don't rule it out: fall back to the pointing check
      const routeFromHere = route?.origin && (route.origin.iata === ap.code || route.origin.iata === ap.icao)
      const routeElsewhere = route?.dest && !routeHere && !routeFromHere
      const pointing = angDiff(p.track, bearing(p.lat, p.lon, ap.lat, ap.lon)) < 35
      const descending = (a.baro_rate ?? a.geom_rate ?? 0) < -300
      if (routeElsewhere) continue
      if (!routeHere && !(pointing && descending && dist < 80)) continue
      // Even with a published route here, the plane must actually be heading here. Route lists can be wrong:
      // adsbdb lists ANZ240 as Sydney to Wellington, but it lands in Christchurch, which sent a daily false
      // "787-9 inbound to WLG". So: if its current track would pass more than 40 nm from us, it isn't coming.
      const off = angDiff(p.track, bearing(p.lat, p.lon, ap.lat, ap.lon))
      if (routeHere && (off > 90 || (dist > 40 && dist * Math.sin((off * Math.PI) / 180) > 40))) continue
      // aircraft slow down on descent and approach, so use ~80% of current ground speed plus a few minutes
      const etaMin = Math.max(1, Math.round((dist / (p.gs * 0.8)) * 60 + 4))
      if (etaMin > MAX_ETA_MIN) continue

      // for an earlier leg, the published route is the next leg's: keep only the airline
      const shownRoute = routeHere ? route : route ? { airline: route.airline } : null
      for (const h of hits) {
        if (await sent.get(`${ap.code}/${day}/${p.hex}/${h.s.id}`)) continue
        ;(per[h.s.id] ||= []).push({ p, route: shownRoute as Route, etaMin, why: h.why!, rar })
      }
    }
    const mails: Mail[] = []
    for (const s of ready) {
      const items = per[s.id]
      if (!items?.length) continue
      mails.push(roundupEmail(s, ap, items))
      await sent.set(`roundup/${s.id}/${ap.code}`, String(now))
      for (const i of items) await sent.set(`${ap.code}/${day}/${i.p.hex}/${s.id}`, String(now))
    }
    if (mails.length) await sendMail(mails, { alert: true })
  }))
}
