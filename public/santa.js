/* "Santa's on our radar": a bit of Christmas fun on the live map. Not real flight data.
   On Christmas Eve, SANTA1 makes a low pass over each airport around local midnight
   (23:45 to 00:15), heading roughly south-west, the way the world turns.
   Try it any time with ?santa (the pass then starts straight away and loops). */
(() => {
  // the map tidies the address bar on load, so look at the address the page was opened with
  const opened = (performance.getEntriesByType?.("navigation")[0]?.name) || location.href;
  const FORCE = /[?&]santa\b/.test(new URL(opened).search);
  const SLEIGH = `<img src="/santa/sleigh.svg" width="72" height="45" alt="Santa's sleigh" draggable="false">`; // Dave's drawing, facing left
  let marker = null, trail = null, timer = null, card = null;

  function localParts(tz, d = new Date()) {
    const p = {};
    for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(d)) p[x.type] = Number(x.value);
    return p;
  }
  // seconds into the pass (0..1800), or null when Santa isn't here
  function passSeconds(ap) {
    if (FORCE) return (Date.now() / 1000 * 6) % 1800; // preview: 6x speed, a pass every 5 minutes
    const p = localParts(ap.tz || "Pacific/Auckland");
    const s = p.hour * 3600 + p.minute * 60 + p.second;
    if (p.month === 12 && p.day === 24 && s >= 23 * 3600 + 45 * 60) return s - (23 * 3600 + 45 * 60);
    if (p.month === 12 && p.day === 25 && s < 15 * 60) return s + 15 * 60;
    return null;
  }
  function place(ap, t) {
    // straight pass from NE to SW over the field, ~20 nm in 30 minutes (slow and low: chimney work)
    const f = t / 1800, R = 7 / 60; // ~7 nm either side, in degrees of latitude
    const k = Math.cos((ap.lat * Math.PI) / 180);
    const lat = ap.lat + R * (0.75 - 1.5 * f), lon = ap.lon + (R * (0.75 - 1.5 * f) * 1.1) / k;
    return [lat, lon];
  }
  function showCard(ap) {
    if (card) { card.remove(); card = null; return; }
    card = document.createElement("div");
    card.className = "santa-card";
    card.innerHTML = `<button aria-label="Close">×</button><img class="santa-face" src="/santa/portrait.svg" width="56" height="56" alt=""><b>SANTA1</b> <span class="sp">SUPER RARE</span>
      <dl><dt>Type</dt><dd>R9 reindeer sleigh</dd><dt>Registration</dt><dd>NP-HOHO</dd><dt>From</dt><dd>North Pole (NPOL)</dd>
      <dt>To</dt><dd>Everywhere</dd><dt>Altitude</dt><dd>2,412 ft (chimney height on approach)</dd><dt>Cargo</dt><dd>Lots</dd></dl>
      <p>Spotted over ${ap.name} on Christmas Eve. Merry Christmas from Runway 24 Live! 🎄<br><button class="santa-saw" type="button">🎅 I saw him! <small>add to My Hangar</small></button><span class="santa-msg"></span><br><small>Just for fun: not real flight data. The official tracker is at <a href="https://www.noradsanta.org" target="_blank" rel="noopener">noradsanta.org</a>.</small></p>`;
    card.querySelector("button").onclick = () => { card.remove(); card = null; };
    // "I saw him!": the Santa spotter badge in My Hangar (the server only accepts it during his pass)
    card.querySelector(".santa-saw").onclick = async (e) => {
      const btn = e.currentTarget, msg = card.querySelector(".santa-msg");
      btn.disabled = true;
      try {
        const r = await fetch("/api/hangar/santa", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ airport: ap.code }) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) msg.innerHTML = `<a href="/hangar.html" target="_blank" rel="noopener">Sign in to My Hangar</a>, then tap again to collect the badge.`;
        else if (r.ok) msg.innerHTML = d.already ? "Already in your hangar 🎄" : `Santa spotter badge added! <a href="/hangar.html">See it in My Hangar</a>`;
        else msg.textContent = d.error || "Couldn't add that just now.";
        window.r24t?.("feature", "santa-saw");
      } catch { msg.textContent = "Couldn't add that just now."; }
      btn.disabled = false;
    };
    document.body.appendChild(card);
    window.r24t?.("feature", "santa");
  }
  function tick() {
    const map = window.R24MAP, ap = window.R24AIRPORT;
    if (!map || !ap || !window.L) return;
    const t = passSeconds(ap);
    if (t == null) { if (marker) { marker.remove(); trail?.remove(); marker = trail = null; } return; }
    const pos = place(ap, t);
    if (!marker) {
      marker = L.marker(pos, { icon: L.divIcon({ className: "santa-icon", html: SLEIGH, iconSize: [72, 45], iconAnchor: [36, 22] }), zIndexOffset: 2000, title: "SANTA1" }).addTo(map);
      marker.on("click", () => showCard(ap));
      trail = L.polyline([], { color: "#ffd84d", weight: 2, opacity: 0.7, dashArray: "2 6", interactive: false }).addTo(map);
    }
    marker.setLatLng(pos);
    const pts = []; for (let s = Math.max(0, t - 300); s <= t; s += 15) pts.push(place(ap, s));
    trail.setLatLngs(pts);
  }
  const css = document.createElement("style");
  css.textContent = `.santa-icon{filter:drop-shadow(0 0 6px #ffd84d)}
  .santa-card{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2000;max-width:340px;background:#081734;border:1px solid #ffd84d;border-radius:14px;padding:14px 16px;color:#eef4fb;font:14px/1.4 Inter,system-ui,sans-serif;box-shadow:0 10px 40px #0008}
  .santa-card button{position:absolute;right:8px;top:4px;background:none;border:0;color:#8a9bb5;font-size:22px;cursor:pointer}
  .santa-card .sp{background:#ff4fa3;color:#fff;font:800 10px monospace;padding:2px 6px;border-radius:4px;margin-left:6px}
  .santa-card dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:8px 0}.santa-card dt{color:#8a9bb5}.santa-card dd{margin:0}
  .santa-card .santa-face{float:left;margin:0 10px 4px 0}.santa-card dl{clear:left}
  .santa-icon img{display:block;pointer-events:auto}.santa-card a{color:#00e5f5}.santa-card .santa-saw{display:block;width:100%;margin:6px 0 4px;padding:9px;border:0;border-radius:9px;background:#ffd84d;color:#1a1400;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}.santa-card .santa-saw small{color:#5a4a00;font-weight:500}.santa-card .santa-msg{display:block;font-size:13px;margin-bottom:4px}.santa-card small{color:#8a9bb5}`;
  document.head.appendChild(css);
  document.addEventListener("r24:airport", () => { if (marker) { marker.remove(); trail?.remove(); marker = trail = null; } tick(); });
  timer = setInterval(tick, 1000);
})();
