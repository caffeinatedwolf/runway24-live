// Runway 24 Live rarity engine. Shared by the browser and the collector.
//
// Score 0–100 from:
//   1. how rare the type is worldwide (hand-kept table below)          up to 60
//   2. how rarely that type is seen at THIS airport (our recordings)   up to 30
//   3. first visit here by this airline (+10) or this airframe (+5)
//   4. military (+15), special livery (+20)

// 1. Worldwide rarity of a type, 0–60. Roughly: how few are still flying,
// and how few in passenger/commercial service. Unlisted types score 0.
export const TYPE_RARITY = {
  // one-offs and near-extinct
  A225: 60, A124: 55, B742: 50, DC3: 50, B703: 50, IL62: 50, CONC: 60, L101: 55, DC10: 45, BLCF: 50, A3ST: 45, A337: 40,
  // 4-engine and classic heavies
  B744: 40, B748: 40, B74S: 50, A346: 40, A345: 45, A343: 35, A342: 45, IL76: 45, MD11: 35, A388: 25,
  // military transports / patrol
  C17: 35, C5M: 45, A400: 30, C130: 20, C30J: 15, P8: 25, P3: 30, K35R: 35, B52: 55, E3TF: 45, KC2: 40, A310: 30,
  // less common widebodies
  B762: 30, B763: 15, B764: 30, A306: 30, A35K: 20, B78X: 15, B77L: 15, B772: 12, B773: 15, A339: 12, A338: 25, B778: 35, B779: 30,
  A332: 8, A333: 8, A359: 6, B788: 6, B789: 5, B77W: 5,
  // classics & oddities seen in NZ
  CVLT: 30, CVLP: 30, B190: 5, SF34: 5, DH8C: 3, B712: 15, B732: 30, B733: 15, E135: 10, F27: 30, F50: 20, AN26: 35, AN12: 45,
  // bizjets that rarely visit NZ
  GLF6: 10, GLEX: 10, GA7C: 15, BBJ1: 15, B738: 0,
};

// 4. Special liveries, by registration. Add more as you confirm them.
export const LIVERIES = {
  "ZK-NZE": "All-black Silver Fern 787-9",
  "ZK-OYB": "All-black Star Alliance livery",
};

export const LABELS = [
  [80, "Extremely rare"],
  [60, "Very rare"],
  [40, "Rare"],
  [20, "Uncommon"],
  [0, "Common"],
];
export const labelFor = (s) => LABELS.find(([min]) => s >= min)[1];

const VISIT_GAP_S = 3 * 3600; // a fresh sighting after 3 h counts as a new visit
const DAY = 86400;
export const airlineOf = (cs) => (/^[A-Z]{3}\d/.test(cs || "") ? cs.slice(0, 3) : null);

// stats: { since, updated, types: {T: {v, first, last}}, airlines: {...}, frames: {hex: {v, first, last}} }
// plane: { hex, cs, type, reg, cat, mil }
export function rarity(plane, stats, now = Date.now() / 1000) {
  const reasons = [];
  let score = 0;
  const type = plane.type || "";

  // 1. worldwide
  let world = TYPE_RARITY[type] ?? (plane.cat === "A5" ? 20 : 0);
  if (world) { score += world; reasons.push(worldReason(world)); }

  // 2. local frequency, damped while we have only a few days of history
  const days = stats?.since ? Math.max(0.5, (now - stats.since) / DAY) : 0;
  const frame = stats?.frames?.[plane.hex];
  const here = frame && now - frame.last < VISIT_GAP_S; // stats already include this visit
  if (type && days) {
    const t = stats.types?.[type];
    const visits = Math.max(0, (t?.v || 0) - (here ? 1 : 0));
    const perDay = visits / days;
    // 5+ visits a day = common (0); one in 20 days or never = 30
    const local = Math.max(0, Math.min(1, (Math.log10(5) - Math.log10(Math.max(perDay, 0.05))) / (Math.log10(5) - Math.log10(0.05))));
    const confidence = Math.min(1, days / 14);
    const pts = Math.round(30 * local * confidence);
    if (pts > 0) {
      score += pts;
      reasons.push(visits === 0 ? "first of its type we've recorded here" : `seen ${visits}× here in ${Math.round(days)} day${days >= 1.5 ? "s" : ""}`);
    }
  }

  // 3. first visits
  const al = airlineOf(plane.cs);
  if (al && days >= 3) {
    const a = stats.airlines?.[al];
    if (!a || (a.v <= 1 && here)) { score += 10; reasons.push("first visit by this airline"); }
  }
  if (days >= 3 && (!frame || (frame.v <= 1 && here))) { score += 5; reasons.push("first visit by this airframe"); }

  // 4. military and liveries
  if (plane.mil) { score += 15; reasons.push("military"); }
  const liv = LIVERIES[plane.reg];
  if (liv) { score += 20; reasons.push(`special livery: ${liv}`); }

  score = Math.min(100, Math.round(score));
  return { score, label: labelFor(score), reasons, learning: days > 0 && days < 14 };
}

function worldReason(w) {
  if (w >= 50) return "one of very few still flying";
  if (w >= 35) return "rare type worldwide";
  if (w >= 20) return "uncommon type worldwide";
  if (w >= 10) return "less common type";
  return "common type worldwide";
}

// Collector side: fold new frames into stats. frames: [[t, rows]]; meta: {hex: [type, reg, cat, mil]}
// Returns the new visits seen, each with its score at arrival.
export function updateStats(stats, frames, meta, now) {
  stats.since ??= frames[0]?.[0] ?? now;
  stats.types ??= {}; stats.airlines ??= {}; stats.frames ??= {}; stats.top ??= [];
  const fresh = [];
  for (const [t, rows] of frames) {
    if (t <= (stats.updated || 0)) continue;
    for (const r of rows) {
      const [hex, cs] = r;
      const m = meta[hex] || ["", "", "", 0];
      const f = stats.frames[hex];
      if (f && t - f.last < VISIT_GAP_S) { f.last = t; continue; }
      // a new visit: score it against what we knew before it
      const plane = { hex, cs, type: m[0], reg: m[1], cat: m[2], mil: !!m[3] };
      const r0 = rarity(plane, stats, t);
      if (f) { f.v++; f.last = t; } else stats.frames[hex] = { v: 1, first: t, last: t };
      const fr = stats.frames[hex];
      if (m[1]) fr.r = m[1];
      if (m[0]) fr.ty = m[0];
      const al = airlineOf(cs);
      if (al) fr.a = al;
      const bump = (o, k) => { if (!k) return; const e = (o[k] ??= { v: 0, first: t, last: t }); e.v++; e.last = t; };
      bump(stats.types, m[0]);
      bump(stats.airlines, airlineOf(cs));
      fresh.push({ ...plane, t, score: r0.score, label: r0.label, why: r0.reasons.slice(0, 3) });
    }
    stats.updated = t;
  }
  // leaderboard: rarest visits of the last 7 days
  const cutoff = now - 7 * DAY;
  stats.top = [...stats.top, ...fresh.filter((v) => v.score >= 20)]
    .filter((v) => v.t >= cutoff)
    .sort((a, b) => b.score - a.score || b.t - a.t)
    .slice(0, 40);
  return fresh;
}
