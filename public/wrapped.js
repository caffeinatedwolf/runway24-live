/* Runway 24 Live – Aviation Wrapped */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n = (x) => Number(x || 0).toLocaleString("en-NZ");
  const params = new URLSearchParams(location.search);
  const YEAR = Number(params.get("year")) || new Date().getFullYear();
  $("year-label").textContent = YEAR;

  // keep in step with the live map
  const AIRPORTS = [["AKL", "Auckland"], ["WLG", "Wellington"], ["CHC", "Christchurch"], ["PMR", "Palmerston North"], ["LAX", "Los Angeles"]];

  const AIRLINES = {
    ANZ: "Air New Zealand", JST: "Jetstar", QFA: "Qantas", VOZ: "Virgin Australia", SDA: "Sounds Air", QLK: "QantasLink", NZM: "Air New Zealand (Mount Cook)",
    ALK: "SriLankan", SIA: "Singapore Airlines", CPA: "Cathay Pacific", UAE: "Emirates", QTR: "Qatar Airways", AAL: "American Airlines", UAL: "United Airlines",
    DAL: "Delta Air Lines", SWA: "Southwest", ASA: "Alaska Airlines", JBU: "JetBlue", ACA: "Air Canada", WJA: "WestJet", AAR: "Asiana", KAL: "Korean Air",
    JAL: "Japan Airlines", ANA: "ANA", CCA: "Air China", CES: "China Eastern", CSN: "China Southern", CAL: "China Airlines", EVA: "EVA Air", FJI: "Fiji Airways",
    ANG: "Air Niugini", ACI: "Aircalin", THT: "Air Tahiti Nui", HAL: "Hawaiian Airlines", LAN: "LATAM", AFR: "Air France", BAW: "British Airways",
    DLH: "Lufthansa", KLM: "KLM", VIR: "Virgin Atlantic", ETD: "Etihad", THY: "Turkish Airlines", MXY: "Breeze", NKS: "Spirit", FFT: "Frontier",
    FDX: "FedEx", UPS: "UPS", GTI: "Atlas Air", CLX: "Cargolux", GBA: "Gulf Air", CVA: "Air Chathams", MDK: "Air Napier", RXA: "Rex",
    TAI: "Avianca El Salvador", ELY: "El Al", SJX: "Starlux", AMX: "Aeroméxico", VOI: "Volaris", SKW: "SkyWest", ENY: "Envoy", RPA: "Republic",
    LFT: "Life Flight", GBY: "Garden City Helicopters", KZR: "Air Astana", NZB: "Air NZ (Bombardier)",
  };
  const TYPES = {
    B789: "Boeing 787-9", B788: "Boeing 787-8", B78X: "Boeing 787-10", B77W: "Boeing 777-300ER", B772: "Boeing 777-200", B77L: "Boeing 777-200LR",
    B744: "Boeing 747-400", B748: "Boeing 747-8", B738: "Boeing 737-800", B38M: "Boeing 737 MAX 8", B39M: "Boeing 737 MAX 9", B739: "Boeing 737-900",
    B737: "Boeing 737-700", B763: "Boeing 767-300", B752: "Boeing 757-200", A320: "Airbus A320", A20N: "Airbus A320neo", A321: "Airbus A321",
    A21N: "Airbus A321neo", A319: "Airbus A319", BCS3: "Airbus A220-300", A332: "Airbus A330-200", A333: "Airbus A330-300", A339: "Airbus A330neo",
    A359: "Airbus A350-900", A35K: "Airbus A350-1000", A388: "Airbus A380", AT76: "ATR 72-600", AT75: "ATR 72-500", DH8C: "Dash 8-300",
    DH8D: "Dash 8-400", SF34: "Saab 340", B190: "Beech 1900", C208: "Cessna Caravan", E75L: "Embraer 175", E75S: "Embraer 175", E190: "Embraer 190",
    CRJ9: "CRJ-900", CRJ7: "CRJ-700", C17: "Boeing C-17", C30J: "C-130J Hercules", P8: "Boeing P-8 Poseidon", PC12: "Pilatus PC-12",
  };
  const airline = (c) => AIRLINES[c] || c;
  const typeName = (c) => TYPES[c] || c;
  const tierOf = (s) => (s >= 80 ? 4 : s >= 60 ? 3 : s >= 40 ? 2 : s >= 20 ? 1 : 0);
  const dayFmt = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  const hourLbl = (h) => `${String(h).padStart(2, "0")}:00`;

  // ---------- tabs ----------
  let tab = params.get("tab") === "me" ? "me" : "airport";
  function showTab(t) {
    tab = t;
    for (const b of document.querySelectorAll(".tabs button")) b.classList.toggle("on", b.dataset.tab === t);
    $("tab-airport").hidden = t !== "airport";
    $("tab-me").hidden = t !== "me";
    if (t === "me") loadMe();
  }
  for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => showTab(b.dataset.tab));

  // ---------- airport ----------
  let apCode = (params.get("airport") || "AKL").toUpperCase();
  if (!AIRPORTS.some(([c]) => c === apCode)) apCode = "AKL";
  $("w-airports").innerHTML = AIRPORTS.map(([c, name]) => `<button data-code="${c}"${c === apCode ? ' class="on"' : ""}>${c}<span>${esc(name)}</span></button>`).join("");
  $("w-airports").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    apCode = b.dataset.code;
    for (const x of $("w-airports").children) x.classList.toggle("on", x === b);
    loadAirport();
  });

  let apData = null, meData = null;
  async function loadAirport() {
    $("ap-body").innerHTML = '<p class="muted">Loading…</p>';
    const code = apCode;
    const d = await fetch(`/api/wrapped/airport/${code}?year=${YEAR}`).then((r) => r.json()).catch(() => null);
    if (code !== apCode) return;
    apData = d;
    if (!d || !d.days) {
      $("ap-body").innerHTML = `<div class="w-empty">We're still putting together the first day for ${esc(d?.name || code)}. Summaries are added every hour, so check back soon.</div>`;
      return;
    }
    const partial = d.firstDay > `${YEAR}-01-01`;
    const topHour = d.hours.indexOf(Math.max(...d.hours));
    const maxH = Math.max(1, ...d.hours);
    $("ap-body").innerHTML = `
      ${partial ? `<p class="w-note">Recording at ${esc(d.name)} started on ${esc(dayFmt(d.firstDay))}, so this covers ${d.days} day${d.days === 1 ? "" : "s"} so far. It grows every day until the end of the year.</p>` : ""}
      <dl class="w-grid">
        <div class="w-card big"><dt>Movements</dt><dd>${n(d.movements)}<small>${n(d.arrivals)} arrivals · ${n(d.departures)} departures</small></dd></div>
        <div class="w-card"><dt>Busiest day</dt><dd>${d.busiestDay ? n(d.busiestDay.movements) : "—"}<small>${d.busiestDay ? esc(dayFmt(d.busiestDay.day)) : ""}</small></dd></div>
        <div class="w-card"><dt>Busiest hour</dt><dd>${hourLbl(topHour)}<small>local time</small></dd></div>
        <div class="w-card"><dt>Airlines</dt><dd>${n(d.airlineCount)}<small>different airlines</small></dd></div>
        <div class="w-card"><dt>Aircraft types</dt><dd>${n(d.typeCount)}<small>different types</small></dd></div>
        <div class="w-card"><dt>Military</dt><dd>${n(d.military)}<small>military visits</small></dd></div>
        <div class="w-card"><dt>Per day</dt><dd>${n(Math.round(d.movements / d.days))}<small>movements on average</small></dd></div>
        <div class="w-card wide"><dt>When it's busy</dt>
          <div class="hours">${d.hours.map((v, i) => `<i style="height:${Math.round((v / maxH) * 100)}%"${i === topHour ? ' class="top"' : ""} title="${hourLbl(i)}: ${v}"></i>`).join("")}</div>
          <div class="hours-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div></div>
        <div class="w-card" style="grid-column: span 2"><dt>Top airlines</dt>
          <ul class="w-list">${d.topAirlines.map((a) => `<li><span>${esc(airline(a.code))}</span><b>${n(a.count)}</b></li>`).join("") || "<li><span>None yet</span></li>"}</ul></div>
        <div class="w-card" style="grid-column: span 2"><dt>Top aircraft</dt>
          <ul class="w-list">${d.topTypes.map((a) => `<li><span>${esc(typeName(a.code))}</span><b>${n(a.count)}</b></li>`).join("") || "<li><span>None yet</span></li>"}</ul></div>
        <div class="w-card wide"><dt>Rarest visitors</dt>
          <ul class="w-list w-rare">${d.rarest.map((r) => `<li><span class="rpill t${tierOf(r.score)}">${r.score}</span> <b>${esc(typeName(r.type) || "?")}</b> <span><a href="/aircraft/${encodeURIComponent(r.reg || r.hex)}">${esc(r.reg || r.cs)}</a> · ${esc(r.why)} · ${esc(dayFmt(r.day))}</span></li>`).join("") || "<li><span>Nothing rare yet</span></li>"}</ul></div>
      </dl>
      <button class="make-card" id="ap-card">Make a share card</button>`;
    $("ap-card").addEventListener("click", () => shareCard(airportCard(d)));
  }

  // ---------- personal ----------
  let meLoaded = false;
  async function loadMe() {
    if (meLoaded) return;
    meLoaded = true;
    const r = await fetch(`/api/wrapped/me?year=${YEAR}`, { credentials: "same-origin" }).catch(() => null);
    if (!r || r.status === 401) {
      meLoaded = false;
      $("me-body").innerHTML = `<div class="w-empty"><b>Sign in to see your year.</b><br>Your Wrapped is built from the planes you collect in <a href="/hangar.html">My Hangar</a>. Sign in there, tap “I saw it” on planes you spot, and your year fills in here.</div>`;
      return;
    }
    const d = await r.json();
    meData = d;
    if (!d.totals.sightings) {
      $("me-body").innerHTML = `<div class="w-empty"><b>Nothing logged in ${YEAR} yet, ${esc(d.name)}.</b><br>Open the <a href="/">live map</a>, tap a plane you can see, and press “I saw it”. Every plane you collect adds to your Wrapped.</div>`;
      return;
    }
    $("me-body").innerHTML = `
      <dl class="w-grid">
        <div class="w-card big"><dt>${esc(d.name)}, you spotted</dt><dd>${n(d.totals.aircraft)}<small>different aircraft · ${n(d.totals.sightings)} sightings</small></dd></div>
        <div class="w-card"><dt>Level</dt><dd>${d.level}<small>${esc(d.title)} · ${n(d.points)} pts</small></dd></div>
        <div class="w-card"><dt>Ranking</dt><dd>${d.rank ? `Top ${d.rank.topPercent}%` : "—"}<small>${d.rank ? `#${n(d.rank.position)} of ${n(d.rank.of)} spotters` : ""}</small></dd></div>
        <div class="w-card"><dt>Types</dt><dd>${n(d.totals.types)}<small>aircraft types</small></dd></div>
        <div class="w-card"><dt>Airlines</dt><dd>${n(d.totals.airlines)}<small>airlines</small></dd></div>
        <div class="w-card"><dt>Best day</dt><dd>${d.bestDay ? n(d.bestDay.sightings) : "—"}<small>${d.bestDay ? esc(dayFmt(d.bestDay.day)) : ""}</small></dd></div>
        <div class="w-card"><dt>Airports</dt><dd>${n(d.airports.length)}<small>${esc(d.airports.map((a) => a.code).join(", "))}</small></dd></div>
        ${d.rarest ? `<div class="w-card wide"><dt>Your rarest catch</dt><dd><span class="rpill t${tierOf(d.rarest.rarity)}">${d.rarest.rarity}</span> ${esc(typeName(d.rarest.type) || "?")}<small>${esc(d.rarest.reg || d.rarest.callsign || "")} at ${esc(d.rarest.airport)} · ${esc(d.rarest.rarity_label || "")}</small></dd></div>` : ""}
        <div class="w-card" style="grid-column: span 2"><dt>Your top aircraft</dt><ul class="w-list">${d.topTypes.map((a) => `<li><span>${esc(typeName(a.code))}</span><b>${n(a.count)}</b></li>`).join("")}</ul></div>
        <div class="w-card" style="grid-column: span 2"><dt>Your top airlines</dt><ul class="w-list">${d.topAirlines.map((a) => `<li><span>${esc(airline(a.code))}</span><b>${n(a.count)}</b></li>`).join("")}</ul></div>
        ${d.badges.length ? `<div class="w-card wide"><dt>Badges earned</dt><div class="w-badges">${d.badges.map((b) => `<span>${esc(b)}</span>`).join("")}</div></div>` : ""}
      </dl>
      <button class="make-card" id="me-card">Make a share card</button>`;
    $("me-card").addEventListener("click", () => shareCard(meCard(d)));
  }

  // ---------- share cards: drawn in the browser, 1080 × 1920 ----------
  const logo = new Image(); logo.src = "/logo.png";
  const C = { bg: "#010c24", panel: "#081734", line: "#17294a", cyan: "#00e5f5", green: "#3ddc84", text: "#f2f4f7", muted: "#8b98ad" };
  const FONT = "'Inter', system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

  function airportCard(d) {
    const top = d.topAirlines[0], type = d.topTypes[0], rare = d.rarest[0];
    return {
      kicker: `${d.airport} · ${d.name}`, title: `${YEAR} Wrapped`,
      hero: n(d.movements), heroLabel: "arrivals and departures",
      rows: [
        ["Busiest day", d.busiestDay ? `${n(d.busiestDay.movements)} movements · ${dayFmt(d.busiestDay.day)}` : "—"],
        ["Top airline", top ? `${airline(top.code)} (${n(top.count)})` : "—"],
        ["Top aircraft", type ? `${typeName(type.code)} (${n(type.count)})` : "—"],
        ["Rarest visitor", rare ? `${typeName(rare.type)} ${rare.reg ? "· " + rare.reg : ""} (${rare.score})` : "—"],
        ["Airlines · types", `${n(d.airlineCount)} airlines · ${n(d.typeCount)} types`],
      ],
      foot: d.firstDay > `${YEAR}-01-01` ? `Recorded since ${dayFmt(d.firstDay)}` : "",
    };
  }
  function meCard(d) {
    const type = d.topTypes[0], al = d.topAirlines[0];
    return {
      kicker: `${d.name}'s year in planes`, title: `${YEAR} Wrapped`,
      hero: n(d.totals.aircraft), heroLabel: "different aircraft spotted",
      rows: [
        ["Rarest catch", d.rarest ? `${typeName(d.rarest.type)} ${d.rarest.reg ? "· " + d.rarest.reg : ""} (${d.rarest.rarity})` : "—"],
        ["Top aircraft", type ? `${typeName(type.code)} (${n(type.count)})` : "—"],
        ["Top airline", al ? `${airline(al.code)} (${n(al.count)})` : "—"],
        ["Level", `${d.level} · ${d.title}`],
        ["Ranking", d.rank ? `Top ${d.rank.topPercent}% of spotters` : `${n(d.badges.length)} badges earned`],
      ],
      foot: `${n(d.totals.sightings)} sightings · ${n(d.airports.length)} airport${d.airports.length === 1 ? "" : "s"}`,
    };
  }

  function fitText(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    while (text.length > 1 && ctx.measureText(text + "…").width > max) text = text.slice(0, -1);
    return text + "…";
  }

  async function shareCard(card) {
    if (!logo.complete) await new Promise((r) => { logo.onload = logo.onerror = r; });
    const W = 1080, H = 1920, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    // background with runway-light streaks
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#03204a"); g.addColorStop(0.55, C.bg); g.addColorStop(1, "#010714");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.18; ctx.strokeStyle = C.cyan; ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(-100, 260 + i * 46); ctx.lineTo(W + 100, 60 + i * 46); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // logo
    if (logo.naturalWidth) { const lw = 520, lh = (logo.naturalHeight / logo.naturalWidth) * lw; ctx.drawImage(logo, 80, 110, lw, lh); }
    // headings
    ctx.fillStyle = C.muted; ctx.font = `600 40px ${FONT}`; ctx.fillText(fitText(ctx, card.kicker.toUpperCase(), W - 160), 80, 360);
    ctx.fillStyle = C.text; ctx.font = `800 104px ${FONT}`; ctx.fillText(card.title, 80, 470);
    // hero number
    ctx.fillStyle = C.cyan; ctx.font = `900 260px ${MONO}`; ctx.fillText(fitText(ctx, card.hero, W - 160), 72, 790);
    ctx.fillStyle = C.text; ctx.font = `500 46px ${FONT}`; ctx.fillText(card.heroLabel, 80, 860);
    // rows
    let y = 980;
    for (const [k, v] of card.rows) {
      ctx.fillStyle = C.panel; roundRect(ctx, 80, y, W - 160, 132, 22); ctx.fill();
      ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = `600 30px ${FONT}`; ctx.fillText(k.toUpperCase(), 116, y + 50);
      ctx.fillStyle = C.text; ctx.font = `700 44px ${FONT}`; ctx.fillText(fitText(ctx, v, W - 232), 116, y + 104);
      y += 152;
    }
    // footer
    ctx.fillStyle = C.muted; ctx.font = `500 34px ${FONT}`; if (card.foot) ctx.fillText(card.foot, 80, H - 150);
    ctx.fillStyle = C.cyan; ctx.font = `800 48px ${MONO}`; ctx.fillText("runway24.live", 80, H - 84);
    ctx.fillStyle = C.muted; ctx.font = `500 30px ${FONT}`; const mk = "Made in New Zealand"; ctx.fillText(mk, W - 80 - ctx.measureText(mk).width, H - 88);

    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    const url = URL.createObjectURL(blob);
    $("share-img").src = url;
    $("share-download").href = url;
    const file = new File([blob], "runway24-wrapped.png", { type: "image/png" });
    const canShare = navigator.canShare && navigator.canShare({ files: [file] });
    $("share-native").hidden = !canShare;
    $("share-native").onclick = () => navigator.share({ files: [file], title: `${YEAR} Wrapped`, text: "My year in planes on runway24.live" }).catch(() => {});
    $("share-modal").hidden = false;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  $("share-close").addEventListener("click", () => ($("share-modal").hidden = true));
  $("share-modal").addEventListener("click", (e) => { if (e.target === $("share-modal")) $("share-modal").hidden = true; });

  loadAirport();
  showTab(tab);
})();
