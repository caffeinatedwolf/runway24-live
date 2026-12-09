// ISS passes (#82): where the International Space Station is, and when it next passes over this airport.
// Orbit from /api/iss (NORAD two-line elements, cached for hours); everything else is worked out here with
// satellite.js, so it costs nothing per visitor.
(() => {
  const $ = (id) => document.getElementById(id);
  const rad = Math.PI / 180, RE = 6371;
  let rec = null, ap = null, marker = null, timer = null, wasSeen = false;
  const WORDS = { N: "north", NE: "north-east", E: "east", SE: "south-east", S: "south", SW: "south-west", W: "west", NW: "north-west" };
  const compass = (b) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(b / 45) % 8];

  // rough sun direction in the same frame as the satellite's position (good to a degree; enough for shadow)
  function sunEci(date) {
    const d = date.valueOf() / 864e5 - 10957.5, g = rad * (357.529 + 0.98560028 * d), q = 280.459 + 0.98564736 * d;
    const L = rad * (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)), e = rad * (23.439 - 0.00000036 * d);
    return [Math.cos(L), Math.cos(e) * Math.sin(L), Math.sin(e) * Math.sin(L)];
  }
  function sunlit(p, date) {
    const s = sunEci(date), dot = p.x * s[0] + p.y * s[1] + p.z * s[2];
    if (dot > 0) return true; // on the sun's side of Earth
    const perp = Math.sqrt(Math.max(0, p.x * p.x + p.y * p.y + p.z * p.z - dot * dot));
    return perp > RE; // outside Earth's shadow cylinder
  }
  function look(date) {
    const pv = satellite.propagate(rec, date);
    if (!pv.position) return null;
    const gmst = satellite.gstime(date);
    const geo = satellite.eciToGeodetic(pv.position, gmst);
    const obs = { latitude: ap.lat * rad, longitude: ap.lon * rad, height: (ap.elev || 0) * 0.0003048 };
    const la = satellite.ecfToLookAngles(obs, satellite.eciToEcf(pv.position, gmst));
    return { lat: satellite.degreesLat(geo.latitude), lon: satellite.degreesLong(geo.longitude), km: geo.height, el: la.elevation / rad, az: ((la.azimuth / rad) + 360) % 360, pos: pv.position };
  }
  function passes(from, hours = 36) {
    const out = []; let cur = null;
    for (let t = from.getTime(); t < from.getTime() + hours * 3600e3; t += 20e3) {
      const d = new Date(t), l = look(d);
      if (!l) continue;
      if (l.el >= 10) {
        if (!cur) cur = { start: d, startAz: l.az, max: l, maxAt: d };
        if (l.el > cur.max.el) { cur.max = l; cur.maxAt = d; }
        cur.end = d; cur.endAz = l.az;
      } else if (cur) {
        const sunEl = window.R24_LIGHT ? window.R24_LIGHT.sun(cur.maxAt, ap.lat, ap.lon).el : 0;
        cur.visible = sunEl < -6 && sunlit(cur.max.pos, cur.maxAt);
        out.push(cur); cur = null;
        if (out.length >= 8) break;
      }
    }
    return out;
  }
  const fmtT = () => new Intl.DateTimeFormat("en-NZ", { timeZone: ap.tz, weekday: "short", hour: "numeric", minute: "2-digit" });
  function describe(p) {
    const mins = Math.max(1, Math.round((p.end - p.start) / 60000));
    return `${fmtT().format(p.start)}, ${mins} min, up to ${Math.round(p.max.el)}° high, ${compass(p.startAz)} → ${compass(p.endAz)}`;
  }
  function render() {
    if (!rec || !ap || !window.satellite) return;
    const now = new Date(), l = look(now);
    if (!l) return;
    const map = window.R24MAP;
    const near = Math.hypot((l.lat - ap.lat) * 111, (l.lon - ap.lon) * 111 * Math.cos(ap.lat * rad)) < 2500;
    if (map && near) {
      if (!marker) marker = L.marker([l.lat, l.lon], { interactive: false, icon: L.divIcon({ className: "", html: '<div class="iss-pin">🛰<span>ISS</span></div>', iconSize: [60, 24], iconAnchor: [12, 12] }) }).addTo(map);
      marker.setLatLng([l.lat, l.lon]);
    } else if (marker) { marker.remove(); marker = null; }
    const sunEl = window.R24_LIGHT ? window.R24_LIGHT.sun(now, ap.lat, ap.lon).el : 0;
    const seeNow = l.el >= 10 && sunEl < -6 && sunlit(l.pos, now);
    if (seeNow && !wasSeen && window.R24_SAY) window.R24_SAY(`The Space Station is passing over now. Look up to the ${WORDS[compass(l.az)]}!`);
    wasSeen = seeNow;
    const btn = $("iss-saw");
    if (seeNow && !btn) $("iss").insertAdjacentHTML("beforeend", '<p class="iss-act"><button type="button" id="iss-saw" class="iss-saw">🛰 I saw it!</button> <span id="iss-msg" class="iss-msg"></span></p>');
    else if (!seeNow && btn && !btn.dataset.done) btn.parentNode.remove();
    $("iss-now").innerHTML = seeNow ? `<b class="iss-vis">Look up now! ✨</b> ${Math.round(l.el)}° up in the ${compass(l.az)}, moving fast and steady, no blinking lights.` : l.el > 0
      ? `<b>Above the horizon now</b>: ${Math.round(l.el)}° up in the ${compass(l.az)}, ${Math.round(l.km)} km high.`
      : `Now over ${l.lat >= 0 ? Math.round(l.lat) + "°N" : Math.round(-l.lat) + "°S"}, ${l.lon >= 0 ? Math.round(l.lon) + "°E" : Math.round(-l.lon) + "°W"}, ${Math.round(l.km)} km up, at about 27,600 km/h.`;
  }
  function plan() {
    if (!rec || !ap || !window.satellite) return;
    const ps = passes(new Date());
    const next = ps[0], vis = ps.find((p) => p.visible);
    let html = next ? `Next pass over ${ap.code}: <b>${describe(next)}</b>${next.visible ? " · <b class=\"iss-vis\">may be visible ✨</b>" : " (daylight, not visible)"}` : "No passes over this airport in the next day and a half.";
    if (vis && vis !== next) html += `<br>Next one you could see: <b>${describe(vis)}</b> ✨`;
    $("iss-next").innerHTML = html;
    $("iss").hidden = false;
  }
  async function start() {
    try {
      const d = await (await fetch("/api/iss")).json();
      if (!d.tle) return;
      const ready = () => window.satellite ? Promise.resolve() : new Promise((r) => setTimeout(() => ready().then(r), 300));
      await ready();
      rec = satellite.twoline2satrec(d.tle[0], d.tle[1]);
      plan(); render();
      clearInterval(timer); timer = setInterval(render, 3000);
      setInterval(plan, 5 * 60e3);
    } catch {}
  }
  // the Space Station badge for My Hangar: the server checks the pass really is happening over this airport
  document.addEventListener("click", async (e) => {
    if (!e.target.closest || !e.target.closest("#iss-saw")) return;
    const b = $("iss-saw"), m = $("iss-msg");
    b.disabled = true;
    try {
      const r = await fetch("/api/hangar/iss", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ airport: ap.code }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { b.dataset.done = "1"; b.textContent = "🛰 Seen!"; m.textContent = j.already ? `Already in your hangar from ${ap.code}.` : "Space station spotter badge added to My Hangar."; }
      else if (r.status === 401) {
        try { localStorage.setItem("r24-iss-claim", JSON.stringify({ airport: ap.code, at: Date.now() })); } catch {}
        m.innerHTML = 'Saved! <a href="/hangar.html">Sign in to My Hangar</a> within 2 hours and the badge will be waiting.'; b.dataset.done = "1";
      }
      else { m.textContent = j.error || "Couldn't save that. Try again."; b.disabled = false; }
    } catch { m.textContent = "Couldn't save that. Try again."; b.disabled = false; }
  });
  document.addEventListener("r24:airport", (e) => { ap = e.detail; wasSeen = false; $("iss-saw")?.parentNode.remove(); if (marker) { marker.remove(); marker = null; } if (rec) { plan(); render(); } });
  ap = window.R24AIRPORT || null;
  start();
})();
