/* Runway 24 Live – Aviation Wrapped */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n = (x) => Number(x || 0).toLocaleString("en-NZ");
  const params = new URLSearchParams(location.search);
  const W = R24.wrapped; // season: 15 Dec - 15 Jan NZ time (season.js)
  const YEAR = Number(params.get("year")) || W.edition;
  const PV = W.preview ? "&preview" : "";
  $("year-label").textContent = YEAR;

  // Out of season, this year's Wrapped is a surprise: show a countdown and the past editions instead.
  if (YEAR >= W.edition && !W.show) {
    const opens = new Date(`${W.edition}-12-15T00:00:00+13:00`);
    const days = Math.max(1, Math.ceil((opens - Date.now()) / 86400000));
    const past = []; for (let y = W.edition - 1; y >= 2026; y--) past.push(y);
    document.querySelector(".tabs").hidden = true;
    $("tab-me").hidden = true;
    $("tab-airport").innerHTML = `<div class="w-teaser">
      <div class="w-count">${days}<small>day${days === 1 ? "" : "s"}</small></div>
      <div><h2>Wrapped ${W.edition} lands on 15 December</h2>
      <p>Every airport's year in review, and yours: the planes you spotted, your rarest catch, your top airlines, and where you rank. Each plane you collect in <a href="/hangar.html">My Hangar</a> until then counts.</p>
      ${past.length ? `<p>Past editions: ${past.map((y) => `<a href="/wrapped.html?year=${y}">Wrapped ${y}</a>`).join(" · ")}</p>` : ""}</div></div>`;
    return;
  }

  // keep in step with the live map
  const AIRPORTS = [["AKL", "Auckland"], ["WLG", "Wellington"], ["CHC", "Christchurch"], ["PMR", "Palmerston North"], ["SYD", "Sydney"], ["MEL", "Melbourne"], ["BNE", "Brisbane"], ["PER", "Perth"], ["LAX", "Los Angeles"], ["SFO", "San Francisco"], ["LHR", "London Heathrow"], ["AMS", "Amsterdam Schiphol"], ["SAN", "San Diego"], ["BUR", "Burbank"], ["DEN", "Denver"], ["DFW", "Dallas/Fort Worth"], ["JFK", "New York JFK"], ["ATL", "Atlanta"], ["MAN", "Manchester"], ["SEA", "Seattle"], ["LAS", "Las Vegas"], ["WSI", "Western Sydney"]];

  // shared names from /airlines.js
  const airline = (c) => R24.AIRLINES[c]?.[1] || c;
  const typeName = (c) => R24.TYPES[c] || c;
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
    const d = await fetch(`/api/wrapped/airport/${code}?year=${YEAR}${PV}`).then((r) => r.json()).catch(() => null);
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
    const r = await fetch(`/api/wrapped/me?year=${YEAR}${PV}`, { credentials: "same-origin" }).catch(() => null);
    if (!r || r.status === 401) {
      meLoaded = false;
      $("me-body").innerHTML = `<div class="w-empty"><b>Sign in to see your year.</b><br>Your Wrapped is built from the planes you collect in <a href="/hangar.html">My Hangar</a>. Sign in there, tap “I saw it” on planes you spot, and your year fills in here.</div>`;
      return;
    }
    const d = await r.json();
    meData = d;
    if (!d.totals.sightings) {
      $("me-body").innerHTML = `<div class="w-empty"><b>Nothing logged in ${YEAR} yet, ${esc(d.name)}.</b><br>Open the <a href="/live">live map</a>, tap a plane you can see, and press “I saw it”. Every plane you collect adds to your Wrapped.</div>`;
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
    if (d.saved) $("me-card").insertAdjacentHTML("afterend", `<p class="w-note">Saved to your Hangar: you can look back at your ${YEAR} Wrapped any time under “Past Wrapped”.</p>`);
    $("me-body").insertAdjacentHTML("beforeend", d.deep ? wrappedPlus(d.deep) : d.teaser ? wrappedTeaser(d.teaser) : "");
  }

  // ---------- Wrapped+ (Runway 24 Plus) ----------
  const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  function bars(vals, labels, cls = "") {
    const m = Math.max(1, ...vals);
    return `<div class="wp-bars ${cls}">${vals.map((v, i) => `<div title="${esc(labels[i])}: ${n(v)}"><i style="height:${Math.max(2, (v / m) * 100)}%"></i><span>${esc(labels[i])}</span></div>`).join("")}</div>`;
  }
  function wrappedPlus(p) {
    const vs = p.vsEveryone;
    const hourLabels = p.hours.map((_, h) => (h % 6 === 0 ? (h === 0 ? "12a" : h === 12 ? "12p" : h < 12 ? `${h}a` : `${h - 12}p`) : ""));
    const peakHour = p.hours.indexOf(Math.max(...p.hours));
    const peakDay = DAYS[p.weekdays.indexOf(Math.max(...p.weekdays))];
    return `<section class="wplus"><h2>Wrapped+ <span class="plus-pill">PLUS</span></h2>
      <dl class="w-grid">
        <div class="w-card"><dt>Days out spotting</dt><dd>${n(p.daysOut)}<small>${vs ? `average spotter: ${n(vs.avgDays)}` : ""}</small></dd></div>
        <div class="w-card"><dt>Longest streak</dt><dd>${n(p.longestStreak)}<small>days in a row</small></dd></div>
        <div class="w-card"><dt>Your spotting hour</dt><dd>${peakHour % 12 || 12}${peakHour < 12 ? "am" : "pm"}<small>favourite day: ${peakDay}</small></dd></div>
        ${vs ? `<div class="w-card"><dt>You vs everyone</dt><dd>Top ${vs.typesTop}%<small>for aircraft types · ${n(vs.spotters)} spotters</small></dd></div>
        <div class="w-card"><dt>Rarest catch rank</dt><dd>Top ${vs.rareTop}%<small>of spotters this year</small></dd></div>
        <div class="w-card"><dt>Dedication</dt><dd>Top ${vs.daysTop}%<small>for days out spotting</small></dd></div>` : ""}
        <div class="w-card wide"><dt>Aircraft by month</dt>${bars(p.months, MONTHS)}</div>
        <div class="w-card" style="grid-column: span 2"><dt>When you spot</dt>${bars(p.hours, hourLabels, "thin")}</div>
        <div class="w-card" style="grid-column: span 2"><dt>Day of the week</dt>${bars(p.weekdays, DAYS)}</div>
        <div class="w-card wide"><dt>Your 10 rarest catches</dt><ul class="w-list w-rare">${p.rarest10.map((r) => `<li><span class="rpill t${tierOf(r.rarity)}">${r.rarity}</span> <b>${esc(typeName(r.type) || "?")}</b> <span>${r.reg ? `<a href="/aircraft/${encodeURIComponent(r.reg)}">${esc(r.reg)}</a>` : esc(r.callsign || "")} at ${esc(r.airport)} · ${esc(dayFmt(String(r.at).slice(0, 10)))}</span></li>`).join("") || "<li><span>Nothing rare yet</span></li>"}</ul></div>
        <div class="w-card" style="grid-column: span 2"><dt>Every type you saw (${n(p.types.length)})</dt><ul class="w-list wp-scroll">${p.types.map(([c, k]) => `<li><span>${esc(typeName(c))}</span><b>${n(k)}</b></li>`).join("")}</ul></div>
        <div class="w-card" style="grid-column: span 2"><dt>Every airline (${n(p.airlines.length)})</dt><ul class="w-list wp-scroll">${p.airlines.map(([c, k]) => `<li><span>${esc(airline(c))}</span><b>${n(k)}</b></li>`).join("")}</ul></div>
        <div class="w-card wide"><dt>Firsts: new types through the year</dt><ul class="wp-firsts">${p.newTypes.map((f) => `<li><b>${esc(typeName(f.type))}</b><span>${esc(dayFmt(String(f.at).slice(0, 10)))} · ${esc(f.reg || "")} at ${esc(f.airport)}</span></li>`).join("")}</ul></div>
      </dl>
      <p class="w-note">Your own Wrapped video is coming soon for Plus members.</p></section>`;
  }
  function wrappedTeaser(t) {
    return `<section class="wplus locked"><h2>Wrapped+ <span class="plus-pill">PLUS</span></h2>
      <p>There's more to your year: <b>${n(t.types)}</b> aircraft types and <b>${n(t.airlines)}</b> airlines to go through, <b>${n(t.daysOut)}</b> days out spotting, a <b>${n(t.longestStreak)}-day</b> streak, your ${n(t.rarest)} rarest catches, month-by-month charts and how you compare with every other spotter.</p>
      <a class="make-card" href="/plus">See it all with Runway 24 Plus</a></section>`;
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
