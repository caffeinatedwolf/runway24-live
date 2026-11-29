/* Runway 24 Live – front end */
(() => {
  "use strict";

  // Keep in step with netlify/lib/airports.mts
  const AIRPORTS = {
    AKL: { code: "AKL", name: "Auckland", lat: -37.0081, lon: 174.7917, radiusNm: 25, zoom: 11, runways: [{ ends: ["05R", "23L"], bearing: 54 }] },
    WEL: { code: "WEL", name: "Wellington", lat: -41.3272, lon: 174.8053, radiusNm: 20, zoom: 11, runways: [{ ends: ["16", "34"], bearing: 177 }] },
  };
  const TZ = "Pacific/Auckland";
  const LIVE_POLL_MS = 8000;
  const HISTORY_REFRESH_MS = 60000;
  const TRAIL_SECONDS = 600;
  const GAP_SECONDS = 180;          // longer gap than this: don't draw the aircraft between the two points
  const SEGMENT_GAP_SECONDS = 900;  // longer gap: treat as a new visit
  const NEAR_NM = 3;                // "at the airport" radius
  const LOW_FT = 400;               // below this near the airport = on the runway
  const HIGH_FT = 1500;             // above this = clearly airborne

  // Types spotters get excited about.
  const RARE_TYPES = new Set([
    "A388", "B744", "B748", "B74S", "B742", "A346", "A345", "A343", "A342", "A124", "A225", "AN12", "IL76", "C17", "C5M",
    "B52", "A400", "K35R", "KC2", "B703", "DC10", "MD11", "L101", "CONC", "A3ST", "BLCF", "B37M", "B762", "B763", "B764",
    "A332", "A333", "A339", "A359", "A35K", "B772", "B77L", "B77W", "B788", "B789", "B78X", "C130", "C30J", "P8", "E6", "B2",
  ]);
  const HEAVY_CAT = "A5";

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const fmtTime = new Intl.DateTimeFormat("en-NZ", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
  const fmtDay = new Intl.DateTimeFormat("en-NZ", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
  const hhmm = (t) => fmtTime.format(new Date(t * 1000));
  const toRad = (d) => (d * Math.PI) / 180;
  function distNm(lat1, lon1, lat2, lon2) {
    const R = 3440.065;
    const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  function lerpAngle(a, b, f) { const d = ((b - a + 540) % 360) - 180; return (a + d * f + 360) % 360; }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------- state ----------
  const state = {
    airport: "AKL",
    mode: "live",
    tracks: new Map(),   // hex -> { meta:[type,reg,cat,mil], pts:[[t,lat,lon,alt,gs,trk,vr,cs]] }
    hoursLoaded: new Map(),
    tMin: 0, tMax: 0,
    movements: [],
    live: new Map(),     // hex -> { row, meta, at }
    liveTrail: new Map(),
    playT: 0, playing: false, speed: 300, lastFrame: 0,
    timers: [],
  };

  // ---------- map ----------
  const ap0 = AIRPORTS[state.airport];
  const map = L.map("map", { zoomControl: false, attributionControl: true, preferCanvas: true }).setView([ap0.lat, ap0.lon], ap0.zoom);
  L.control.zoom({ position: "topright" }).addTo(map);
  // Parked aircraft crowd the terminal: only label them when zoomed in.
  const zoomClass = () => document.body.classList.toggle("zoom-low", map.getZoom() < 14);
  map.on("zoomend", zoomClass); zoomClass();
  // Free vector basemap from OpenFreeMap (no key, commercial use allowed with attribution).
  L.maplibreGL({
    style: "https://tiles.openfreemap.org/styles/dark",
    attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · data <a href="https://adsb.lol" target="_blank">adsb.lol</a> (ODbL)',
  }).addTo(map);
  const trailLayer = L.layerGroup().addTo(map);
  const planeLayer = L.layerGroup().addTo(map);
  const markers = new Map();  // hex -> { marker, el, svg, lbl, trail, cls }

  const PLANE_PATH = "M12 1.5c.8 0 1.4 1 1.4 2.4v5.3l8.1 4.7v2.1l-8.1-2.4v5.1l2.4 1.8v1.6L12 21.2l-3.8.9v-1.6l2.4-1.8v-5.1l-8.1 2.4v-2.1l8.1-4.7V3.9c0-1.4.6-2.4 1.4-2.4z";
  function classOf(alt, vr) {
    if (alt == null) return "gnd";
    if (vr <= -300 && alt < 14000) return "arr";
    if (vr >= 300 && alt < 14000) return "dep";
    return "oth";
  }
  const COLORS = { arr: "#46c8ff", dep: "#ff9a3c", oth: "#e9edf1", gnd: "#6c7580" };

  function sizeFor(meta, alt) {
    const cat = meta?.[2] || "";
    if (cat === "A5" || cat === "A4") return 30;
    if (cat === "A3") return 24;
    if (cat === "A7") return 18; // helicopter
    return alt == null ? 16 : 18;
  }

  function getMarker(hex, meta, alt) {
    let m = markers.get(hex);
    if (m) return m;
    const size = sizeFor(meta, alt);
    const html = `<div class="plane"><svg width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${PLANE_PATH}" stroke="#000" stroke-width=".6"/></svg><div class="lbl"></div></div>`;
    const icon = L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
    const marker = L.marker([0, 0], { icon, keyboard: false }).addTo(planeLayer);
    const trail = L.polyline([], { color: "#ffffff", weight: 1.6, opacity: 0.45, interactive: false }).addTo(trailLayer);
    marker.on("click", () => openPopup(hex));
    const el = marker.getElement();
    m = { marker, el, svg: el.querySelector("svg"), path: el.querySelector("path"), lbl: el.querySelector(".lbl"), trail, cls: "", label: "" };
    markers.set(hex, m);
    return m;
  }

  function placeMarker(hex, meta, p, trailPts) {
    // p = {lat, lon, alt, gs, trk, vr, cs}
    const m = getMarker(hex, meta, p.alt);
    m.marker.setLatLng([p.lat, p.lon]);
    m.svg.style.transform = `rotate(${p.trk}deg)`;
    const cls = classOf(p.alt, p.vr);
    if (cls !== m.cls) {
      m.cls = cls; m.path.setAttribute("fill", COLORS[cls]); m.trail.setStyle({ color: COLORS[cls] });
      m.el.firstChild.classList.toggle("gnd", cls === "gnd");
    }
    if (p.cs !== m.label) { m.label = p.cs; m.lbl.textContent = p.cs; }
    m.trail.setLatLngs(trailPts || []);
    m.data = { ...p, meta };
    m.seen = true;
  }

  function sweepMarkers() {
    for (const [hex, m] of markers) {
      if (!m.seen) { planeLayer.removeLayer(m.marker); trailLayer.removeLayer(m.trail); markers.delete(hex); }
      else m.seen = false;
    }
  }
  function clearMarkers() { planeLayer.clearLayers(); trailLayer.clearLayers(); markers.clear(); }

  let popupHex = null;
  function openPopup(hex) {
    const m = markers.get(hex);
    if (!m?.data) return;
    popupHex = hex;
    const d = m.data, meta = d.meta || [];
    const reg = meta[1] || "";
    const alt = d.alt == null ? "On ground" : `${d.alt.toLocaleString()} ft`;
    const html = `<div class="pop"><h3>${esc(d.cs)}</h3><div class="sub">${esc(meta[0] || "Unknown type")}${reg ? " · " + esc(reg) : ""}</div>
      <dl><dt>Altitude</dt><dd>${alt}</dd><dt>Speed</dt><dd>${d.gs} kt</dd><dt>Heading</dt><dd>${d.trk}°</dd><dt>Climb</dt><dd>${d.vr > 0 ? "+" : ""}${d.vr} ft/min</dd><dt>Hex</dt><dd>${esc(hex.toUpperCase())}</dd></dl>
      ${reg ? `<a href="https://www.jetphotos.com/registration/${encodeURIComponent(reg)}" target="_blank" rel="noopener">Photos of ${esc(reg)}</a>` : ""}
      <a href="https://globe.adsb.lol/?icao=${encodeURIComponent(hex)}" target="_blank" rel="noopener">Full track</a></div>`;
    L.popup({ offset: [0, -8], autoPan: false }).setLatLng(m.marker.getLatLng()).setContent(html).openOn(map);
  }
  map.on("popupclose", () => (popupHex = null));

  // ---------- history (stored by the collector) ----------
  async function loadHistory(code, onlyRecent = false) {
    const idx = await fetch(`/api/replay/${code}`).then((r) => (r.ok ? r.json() : { hours: [] })).catch(() => ({ hours: [] }));
    let hours = idx.hours || [];
    const current = hours[hours.length - 1];
    if (onlyRecent) hours = hours.filter((h) => !state.hoursLoaded.has(h) || h === current || h === hours[hours.length - 2]);
    const blobs = await Promise.all(
      hours.map((h) => fetch(`/api/replay/${code}/${h}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)),
    );
    if (code !== state.airport) return;
    for (const b of blobs) if (b) state.hoursLoaded.set(b.hour, b);
    // drop hours older than 24 h
    const cutoff = (idx.now || Date.now() / 1000) - 24 * 3600;
    rebuildTracks(cutoff);
  }

  function rebuildTracks(cutoff) {
    const tracks = new Map();
    const hours = [...state.hoursLoaded.keys()].sort();
    for (const h of hours) {
      const b = state.hoursLoaded.get(h);
      for (const [t, rows] of b.frames) {
        if (t < cutoff) continue;
        for (const r of rows) {
          const [hex, cs, lat, lon, alt, gs, trk, vr] = r;
          let tr = tracks.get(hex);
          if (!tr) { tr = { meta: b.meta[hex] || ["", "", "", 0], pts: [] }; tracks.set(hex, tr); }
          else if (b.meta[hex]) tr.meta = b.meta[hex];
          tr.pts.push([t, lat, lon, alt, gs, trk, vr, cs]);
        }
      }
    }
    let tMin = Infinity, tMax = 0;
    for (const tr of tracks.values()) {
      tr.pts.sort((a, b) => a[0] - b[0]);
      tMin = Math.min(tMin, tr.pts[0][0]);
      tMax = Math.max(tMax, tr.pts[tr.pts.length - 1][0]);
    }
    state.tracks = tracks;
    state.tMin = tracks.size ? tMin : 0;
    state.tMax = tMax;
    state.movements = detectMovements(tracks, AIRPORTS[state.airport]);
    drawHistogram();
    drawTicks();
    renderPanels();
  }

  // ---------- arrivals / departures ----------
  function runwayFor(ap, trk) {
    const rw = ap.runways[0];
    return angDiff(trk, rw.bearing) < 90 ? rw.ends[0] : rw.ends[1];
  }

  function detectMovements(tracks, ap) {
    const out = [];
    for (const [hex, tr] of tracks) {
      const meta = tr.meta;
      if ((meta[2] || "") === "A7") continue; // skip helicopters
      let phase = null;      // "high" | "low"
      let lastLow = null, firstLowAfterHigh = null, prevT = -Infinity;
      const pts = tr.pts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const [t, lat, lon, alt] = p;
        if (t - prevT > SEGMENT_GAP_SECONDS) { phase = null; lastLow = null; }
        prevT = t;
        const near = distNm(lat, lon, ap.lat, ap.lon) < NEAR_NM;
        const low = near && (alt == null || alt < LOW_FT);
        const high = alt != null && alt > HIGH_FT;
        if (low) {
          if (phase === "high") out.push(makeMove("ARR", hex, meta, pts, i, ap));
          phase = "low"; lastLow = i;
        } else if (high) {
          if (phase === "low" && lastLow != null) out.push(makeMove("DEP", hex, meta, pts, lastLow, ap));
          phase = "high";
        }
      }
    }
    return out.sort((a, b) => b.t - a.t);
  }

  function makeMove(kind, hex, meta, pts, i, ap) {
    const t = pts[i][0];
    // Average airborne track over the 3 minutes around touchdown/lift-off, close to the field.
    let sx = 0, sy = 0;
    for (const p of pts) {
      const dt = p[0] - t;
      const inWindow = kind === "ARR" ? dt <= 0 && dt > -180 : dt >= 0 && dt < 180;
      if (!inWindow || p[3] == null || p[3] > 3000 || p[4] < 60) continue;
      sx += Math.sin(toRad(p[5])); sy += Math.cos(toRad(p[5]));
    }
    const trk = (sx || sy) ? (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360 : null;
    const type = meta[0] || "";
    return {
      kind, hex, t, cs: pts[i][7], type, reg: meta[1] || "",
      rwy: trk == null ? "" : runwayFor(ap, trk),
      notable: RARE_TYPES.has(type) || meta[2] === HEAVY_CAT || !!meta[3],
      mil: !!meta[3],
      small: meta[2] === "A1" || meta[2] === "B1",
    };
  }

  // ---------- side panels ----------
  function renderPanels() {
    const upTo = state.mode === "replay" ? state.playT : Infinity;
    const moves = state.movements.filter((m) => m.t <= upTo);
    $("n-arr").textContent = moves.filter((m) => m.kind === "ARR").length;
    $("n-dep").textContent = moves.filter((m) => m.kind === "DEP").length;
    // Runway in use: majority vote over the last hour's movements (small
    // aircraft count for less, as they sometimes use the opposite end).
    const ref = upTo === Infinity ? Date.now() / 1000 : upTo;
    const votes = {};
    for (const m of moves) {
      if (!m.rwy || ref - m.t > 3600) continue;
      votes[m.rwy] = (votes[m.rwy] || 0) + (m.small ? 0.25 : 1);
    }
    const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    $("rwy").textContent = best ? best[0] : "—";
    const span = state.tMax - state.tMin;
    $("stats-note").textContent = state.mode === "replay"
      ? `Up to ${hhmm(state.playT || state.tMax)} in the replay`
      : span > 23 * 3600 ? "Last 24 hours" : span > 0 ? `Since ${hhmm(state.tMin)} (recording ${Math.round(span / 3600 * 10) / 10} h so far)` : "Recording just started";

    const board = $("board");
    if (!moves.length) {
      board.innerHTML = `<tr><td colspan="5" class="empty">Waiting for the first movement…</td></tr>`;
    } else {
      board.innerHTML = moves.slice(0, 80).map((m) =>
        `<tr data-hex="${esc(m.hex)}" data-t="${m.t}"><td>${hhmm(m.t)}</td><td class="fl">${m.notable ? '<span class="star">★</span> ' : ""}${esc(m.cs)}</td><td>${esc(m.type)}</td><td><span class="tag ${m.kind === "ARR" ? "arr" : "dep"}">${m.kind}</span></td><td>${esc(m.rwy)}</td></tr>`,
      ).join("");
    }
    const notable = moves.filter((m) => m.notable);
    // one line per aircraft
    const seen = new Set();
    const uniq = notable.filter((m) => (seen.has(m.hex) ? false : seen.add(m.hex)));
    $("notable").innerHTML = uniq.length
      ? uniq.slice(0, 10).map((m) =>
          `<li data-hex="${esc(m.hex)}" data-t="${m.t}"><span class="ty">${esc(m.type || "?")}</span><span>${esc(m.cs)} <small>${esc(m.reg)}${m.mil ? " · military" : ""}</small></span><span class="when">${m.kind === "ARR" ? "in" : "out"} ${hhmm(m.t)}</span></li>`,
        ).join("")
      : `<li class="empty">Nothing heavy or unusual yet.</li>`;
  }

  function jumpTo(hex, t) {
    if (state.mode !== "replay") setMode("replay");
    state.playing = false; updatePlayButton();
    state.playT = Math.max(state.tMin, t - 90);
    renderReplay(true);
    setTimeout(() => openPopup(hex), 50);
  }
  for (const id of ["board", "notable"]) {
    $(id).addEventListener("click", (e) => {
      const row = e.target.closest("[data-hex]");
      if (row) jumpTo(row.dataset.hex, Number(row.dataset.t));
    });
  }

  // ---------- live mode ----------
  // Same filtering as the collector (netlify/lib/adsb.mts).
  const PRIVACY_FLAGS = 4 | 8; // PIA, LADD: owners asked not to be tracked
  function parseAdsb(data) {
    const t = Math.round((data.now || Date.now()) / 1000);
    const rows = [], meta = {};
    for (const a of data.ac || []) {
      if (a.lat == null || a.lon == null) continue;
      if ((a.dbFlags || 0) & PRIVACY_FLAGS) continue;
      const cat = a.category || "";
      if (cat.startsWith("C") || a.t === "TWR" || a.t === "GND") continue;
      if ((a.seen_pos || 0) > 30) continue;
      const alt = a.alt_baro === "ground" ? null : Math.round(Number(a.alt_baro ?? a.alt_geom ?? 0));
      const cs = (a.flight || "").trim() || (a.r || "").replace("-", "") || a.hex.toUpperCase();
      rows.push([a.hex, cs, a.lat, a.lon, alt, Math.round(a.gs || 0), Math.round(a.track ?? a.true_heading ?? 0), Math.round(a.baro_rate ?? a.geom_rate ?? 0)]);
      meta[a.hex] = [a.t || "", a.r || "", cat, (a.dbFlags || 0) & 1];
    }
    return { t, rows, meta };
  }

  async function pollLive() {
    const code = state.airport;
    const ap = AIRPORTS[code];
    if (document.hidden) return;
    try {
      const res = await fetch(`/api/adsb/lat/${ap.lat}/lon/${ap.lon}/dist/${ap.radiusNm}`);
      if (!res.ok) throw new Error(res.status);
      const d = parseAdsb(await res.json());
      if (code !== state.airport) return;
      const now = performance.now();
      const fresh = new Map();
      for (const r of d.rows) {
        fresh.set(r[0], { row: r, meta: d.meta[r[0]], at: now });
        const tr = state.liveTrail.get(r[0]) || [];
        tr.push([d.t, r[2], r[3]]);
        while (tr.length && d.t - tr[0][0] > TRAIL_SECONDS) tr.shift();
        state.liveTrail.set(r[0], tr);
      }
      state.live = fresh;
      $("n-air").textContent = d.rows.filter((r) => r[4] != null).length;
      hideNotice();
    } catch (e) {
      showNotice("Live data is taking a breather. Retrying…");
    }
  }

  function renderLive() {
    const now = performance.now();
    for (const [hex, { row, meta, at }] of state.live) {
      const [, cs, lat, lon, alt, gs, trk, vr] = row;
      // dead-reckon forward from the last fix so planes glide between updates
      const dt = Math.min((now - at) / 1000, 15);
      let plat = lat, plon = lon;
      if (alt != null && gs > 30) {
        const dnm = (gs * dt) / 3600;
        plat = lat + (dnm * Math.cos(toRad(trk))) / 60;
        plon = lon + (dnm * Math.sin(toRad(trk))) / (60 * Math.cos(toRad(lat)));
      }
      const hist = state.tracks.get(hex);
      const trailPts = [];
      if (hist) for (const p of hist.pts) if (p[0] > Date.now() / 1000 - TRAIL_SECONDS) trailPts.push([p[1], p[2]]);
      for (const p of state.liveTrail.get(hex) || []) trailPts.push([p[1], p[2]]);
      trailPts.push([plat, plon]);
      placeMarker(hex, meta, { lat: plat, lon: plon, alt, gs, trk, vr, cs }, trailPts);
    }
    sweepMarkers();
    if (popupHex && markers.has(popupHex)) map.eachLayer((l) => l instanceof L.Popup && l.setLatLng(markers.get(popupHex).marker.getLatLng()));
  }

  // ---------- replay mode ----------
  function sampleAt(pts, t) {
    // binary search for last point <= t
    let lo = 0, hi = pts.length - 1;
    if (t < pts[0][0] || t > pts[hi][0] + 30) return null;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (pts[mid][0] <= t) lo = mid; else hi = mid - 1; }
    const a = pts[lo], b = pts[lo + 1];
    if (!b) return { idx: lo, p: a, f: 0 };
    if (b[0] - a[0] > GAP_SECONDS) return t - a[0] < 30 ? { idx: lo, p: a, f: 0 } : null;
    const f = (t - a[0]) / (b[0] - a[0]);
    return {
      idx: lo, f,
      p: [t, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f,
        a[3] == null || b[3] == null ? (f < 0.5 ? a[3] : b[3]) : Math.round(a[3] + (b[3] - a[3]) * f),
        Math.round(a[4] + (b[4] - a[4]) * f), Math.round(lerpAngle(a[5], b[5], f)), a[6], a[7]],
    };
  }

  let lastPanelT = 0;
  function renderReplay(force) {
    const t = state.playT;
    let inAir = 0;
    for (const [hex, tr] of state.tracks) {
      const s = sampleAt(tr.pts, t);
      if (!s) continue;
      const p = s.p;
      const trailPts = [];
      for (let i = s.idx; i >= 0 && t - tr.pts[i][0] < TRAIL_SECONDS; i--) {
        if (i < s.idx && tr.pts[i + 1][0] - tr.pts[i][0] > GAP_SECONDS) break;
        trailPts.push([tr.pts[i][1], tr.pts[i][2]]);
      }
      trailPts.reverse(); trailPts.push([p[1], p[2]]);
      if (p[3] != null) inAir++;
      placeMarker(hex, tr.meta, { lat: p[1], lon: p[2], alt: p[3], gs: p[4], trk: p[5], vr: p[6], cs: p[7] }, trailPts);
    }
    sweepMarkers();
    if (popupHex && markers.has(popupHex)) map.eachLayer((l) => l instanceof L.Popup && l.setLatLng(markers.get(popupHex).marker.getLatLng()));
    $("n-air").textContent = inAir;
    $("replay-time").textContent = t ? hhmm(t) : "--:--";
    $("replay-day").textContent = t ? fmtDay.format(new Date(t * 1000)) : "";
    const span = state.tMax - state.tMin || 1;
    $("scrub").value = Math.round(((t - state.tMin) / span) * 1000);
    if (force || Math.abs(t - lastPanelT) > 60) { lastPanelT = t; renderPanels(); }
    drawHistogram();
  }

  function drawTicks() {
    const el = $("ticks");
    el.innerHTML = "";
    if (!state.tMax) return;
    const span = state.tMax - state.tMin;
    const step = span > 12 * 3600 ? 3 * 3600 : span > 4 * 3600 ? 3600 : 1800;
    for (let t = Math.ceil(state.tMin / step) * step; t <= state.tMax; t += step) {
      const s = document.createElement("span");
      s.style.left = `${((t - state.tMin) / span) * 100}%`;
      s.textContent = hhmm(t);
      el.appendChild(s);
    }
  }

  function drawHistogram() {
    const c = $("histo");
    if (!c || $("replay-bar").hidden) return;
    const w = (c.width = c.clientWidth * devicePixelRatio), h = (c.height = 34 * devicePixelRatio);
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const span = state.tMax - state.tMin;
    if (span <= 0) return;
    const bins = Math.max(12, Math.min(96, Math.round(span / 900)));
    const arr = new Array(bins).fill(0), dep = new Array(bins).fill(0);
    for (const m of state.movements) {
      const b = Math.min(bins - 1, Math.floor(((m.t - state.tMin) / span) * bins));
      if (b < 0) continue;
      (m.kind === "ARR" ? arr : dep)[b]++;
    }
    const max = Math.max(1, ...arr.map((a, i) => a + dep[i]));
    const bw = w / bins;
    const playX = ((state.playT - state.tMin) / span) * w;
    for (let i = 0; i < bins; i++) {
      const x = i * bw, past = x + bw <= playX + bw;
      const ha = (arr[i] / max) * (h - 2), hd = (dep[i] / max) * (h - 2);
      ctx.globalAlpha = past ? 1 : 0.35;
      ctx.fillStyle = "#46c8ff"; ctx.fillRect(x + 1, h - ha, bw - 2, ha);
      ctx.fillStyle = "#ff9a3c"; ctx.fillRect(x + 1, h - ha - hd, bw - 2, hd);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffc629"; ctx.fillRect(playX - 1, 0, 2 * devicePixelRatio, h);
  }

  function tick(ts) {
    const dt = state.lastFrame ? (ts - state.lastFrame) / 1000 : 0;
    state.lastFrame = ts;
    if (state.mode === "live") {
      renderLive();
    } else if (state.tMax) {
      if (state.playing) {
        state.playT += dt * state.speed;
        if (state.playT >= state.tMax) { state.playT = state.tMax; state.playing = false; updatePlayButton(); }
      }
      renderReplay(false);
    }
    requestAnimationFrame(tick);
  }

  // ---------- UI wiring ----------
  function showNotice(msg) { const n = $("notice"); n.textContent = msg; n.hidden = false; }
  function hideNotice() { $("notice").hidden = true; }

  function updatePlayButton() { $("play").textContent = state.playing ? "❚❚" : "▶"; $("play").setAttribute("aria-label", state.playing ? "Pause" : "Play"); }
  $("play").addEventListener("click", () => {
    if (!state.tMax) return;
    if (!state.playing && state.playT >= state.tMax) state.playT = state.tMin;
    state.playing = !state.playing; updatePlayButton();
  });
  $("scrub").addEventListener("input", (e) => {
    state.playT = state.tMin + (Number(e.target.value) / 1000) * (state.tMax - state.tMin);
    renderReplay(true);
  });
  $("speeds").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    state.speed = Number(b.dataset.speed);
    for (const x of $("speeds").children) x.classList.toggle("on", x === b);
  });
  $("labels").addEventListener("change", (e) => document.body.classList.toggle("no-labels", !e.target.checked));

  function setMode(mode) {
    state.mode = mode;
    for (const b of document.querySelectorAll(".mode")) b.classList.toggle("on", b.dataset.mode === mode);
    $("replay-bar").hidden = mode !== "replay";
    $("clock-label").textContent = "NZ time";
    clearMarkers(); popupHex = null; map.closePopup();
    if (mode === "replay") {
      const span = state.tMax - state.tMin;
      if (!state.tMax) showNotice("No recorded data yet. The collector saves a new snapshot every few seconds; check back shortly.");
      else if (span < 23 * 3600) showNotice(`Recording started ${hhmm(state.tMin)}. The replay grows until it covers a full 24 hours.`);
      else hideNotice();
      if (!state.playT || state.playT > state.tMax) state.playT = state.tMin;
      state.playing = !!state.tMax; updatePlayButton();
      drawTicks(); renderReplay(true);
    } else {
      hideNotice(); state.playing = false; renderPanels();
    }
    history.replaceState(null, "", `#${state.airport.toLowerCase()}${mode === "replay" ? "/replay" : ""}`);
  }
  for (const b of document.querySelectorAll(".mode")) b.addEventListener("click", () => setMode(b.dataset.mode));

  function buildAirportButtons() {
    $("airports").innerHTML = Object.values(AIRPORTS).map((a) =>
      `<button data-code="${a.code}" class="${a.code === state.airport ? "on" : ""}">${a.code}<span>${a.name}</span></button>`).join("");
    $("airports").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.dataset.code === state.airport) return;
      selectAirport(b.dataset.code, state.mode);
    });
  }

  async function selectAirport(code, mode) {
    state.airport = code;
    for (const b of $("airports").children) b.classList.toggle("on", b.dataset.code === code);
    const ap = AIRPORTS[code];
    map.setView([ap.lat, ap.lon], ap.zoom);
    document.title = `Runway 24 Live – ${ap.name} Airport live and 24-hour replay`;
    $("alerts-airport").value = code;
    state.tracks = new Map(); state.hoursLoaded = new Map(); state.movements = [];
    state.live = new Map(); state.liveTrail = new Map(); state.tMin = state.tMax = 0; state.playT = 0;
    clearMarkers(); renderPanels();
    await Promise.all([pollLive(), loadHistory(code)]);
    setMode(mode);
  }

  // alerts waitlist (Netlify Forms)
  $("alerts-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = new URLSearchParams(new FormData(f)).toString();
    try {
      await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
      $("alerts-ok").hidden = false; f.querySelector(".row").hidden = true;
    } catch { $("alerts-ok").textContent = "Couldn't send. Please try again."; $("alerts-ok").hidden = false; }
  });

  // clock
  setInterval(() => ($("clock").textContent = fmtTime.format(new Date())), 1000);
  $("clock").textContent = fmtTime.format(new Date());

  // ---------- start ----------
  const [hashAp, hashMode] = location.hash.replace("#", "").split("/");
  const startAp = AIRPORTS[(hashAp || "").toUpperCase()] ? hashAp.toUpperCase() : "AKL";
  buildAirportButtons();
  selectAirport(startAp, hashMode === "replay" ? "replay" : "live");
  setInterval(() => state.mode === "live" && pollLive(), LIVE_POLL_MS);
  setInterval(() => loadHistory(state.airport, true), HISTORY_REFRESH_MS);
  window.addEventListener("resize", () => { drawHistogram(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.mode === "live") pollLive(); });
  requestAnimationFrame(tick);
})();
