/* Follow this flight: runway24.live/follow/<hex>
   Polls /api/follow/<hex> every 10 s, draws the path flown since the page opened (kept in this browser),
   the great-circle line to the destination and the VOR/NDB beacons near it. */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const hex = (location.pathname.split("/")[2] || new URLSearchParams(location.search).get("hex") || "").toLowerCase();
  const from = new URLSearchParams(location.search).get("from");
  const IS_AF1 = new URLSearchParams(location.search).has("af1"); // opened from the Air Force One banner
  if (from && /^[a-z]{3}$/i.test(from)) $("back-live").href = `/${from.toLowerCase()}`;

  const toRad = (d) => (d * Math.PI) / 180, toDeg = (r) => (r * 180) / Math.PI;
  const distNm = (a, b, c, d) => {
    const x = Math.sin(toRad(c - a) / 2) ** 2 + Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(toRad(d - b) / 2) ** 2;
    return 3440.065 * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
  };
  // points along the great circle from A to B
  function greatCircle(a, b, n = 64) {
    const [la1, lo1, la2, lo2] = [a[0], a[1], b[0], b[1]].map(toRad);
    const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
    if (!d) return [a, b];
    const out = [];
    let prevLon = null;
    for (let i = 0; i <= n; i++) {
      const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
      const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
      const z = A * Math.sin(la1) + B * Math.sin(la2);
      let lon = toDeg(Math.atan2(y, x));
      if (prevLon != null) while (lon - prevLon > 180) lon -= 360; // keep the line continuous across the date line
      if (prevLon != null) while (prevLon - lon > 180) lon += 360;
      prevLon = lon;
      out.push([toDeg(Math.atan2(z, Math.hypot(x, y))), lon]);
    }
    return out;
  }

  const map = L.map("fmap", { zoomControl: false, worldCopyJump: true }).setView([0, 0], 2);
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.maplibreGL({
    style: "https://tiles.openfreemap.org/styles/dark",
    attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · Flight data © <a href="https://adsb.lol" target="_blank">adsb.lol</a> (ODbL)',
  }).addTo(map);

  const JET = '<path d="M16 2c1 0 1.6 1.2 1.6 3v7.2l11 6.4v2.4l-11-3.4v6.6l3.2 2.4v1.9L16 27.3l-4.8 1.2v-1.9l3.2-2.4v-6.6l-11 3.4v-2.4l11-6.4V5c0-1.8.6-3 1.6-3z"/>';
  const plane = L.marker([0, 0], { icon: L.divIcon({ className: "plane-icon", html: `<div class="plane f-plane"><svg viewBox="0 0 32 32">${JET}</svg></div>`, iconSize: [0, 0] }), keyboard: false });
  const flown = L.polyline([], { color: "#4dd0e1", weight: 3, opacity: 0.9 }).addTo(map);
  const ahead = L.polyline([], { color: "#ffd84d", weight: 2, opacity: 0.8, dashArray: "6 8" }).addTo(map);
  // where it came from: we only see the path flown since this page opened, so the part before that is the
  // shortest line from the departure airport (fainter, so it's clearly not the real track)
  const behind = L.polyline([], { color: "#4dd0e1", weight: 2, opacity: 0.45, dashArray: "2 7" }).addTo(map);
  const apDot = (lat, lon, code) => L.marker([lat, lon], { icon: L.divIcon({ className: "", html: `<div class="f-ap"><i></i><span>${esc(code)}</span></div>`, iconSize: [0, 0] }), keyboard: false, interactive: false }).addTo(map);
  let apsDrawn = false;
  const beaconLayer = L.layerGroup().addTo(map);
  // when receivers can only say roughly where it is: a soft circle instead of the plane, and no line
  const area = L.circle([0, 0], { radius: 15000, color: "#ffd84d", weight: 1.5, opacity: 0.7, fillColor: "#ffd84d", fillOpacity: 0.12, dashArray: "4 6", interactive: false });
  const areaLbl = L.marker([0, 0], { icon: L.divIcon({ className: "", html: '<div class="f-area">somewhere around here</div>', iconSize: [0, 0] }), keyboard: false, interactive: false });
  const bearing = (a, b) => { const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0])), x = Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) - Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1])); return (toDeg(Math.atan2(y, x)) + 360) % 360; };

  // the path flown, kept for this flight in this browser so a reload doesn't lose it
  const KEY = `r24-follow2-${hex}`; // v2: paths saved before 6 Dec could include rough-area points
  let path = [];
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && Date.now() - s.at < 18 * 3600e3) path = s.path; } catch {}
  flown.setLatLngs(path.map((p) => [p[1], p[2]]));

  const NOTE = $("f-note").textContent;
  let route, navaids, beacons = [], first = true, last = null;

  async function lookupRoute(cs) {
    if (!cs || /^ZK[A-Z]{3}$/.test(cs)) return null;
    try {
      const j = await (await fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cs)}`)).json();
      return j?.response?.flightroute || null;
    } catch { return null; }
  }
  async function loadBeacons() {
    if (!route?.destination?.latitude || !last) return;
    try { navaids ??= await (await fetch("/data/navaids.json")).json(); } catch { return; }
    const line = greatCircle([last.lat, last.lon], [route.destination.latitude, route.destination.longitude], 48);
    const near = (b) => line.some((p) => distNm(p[0], p[1], b[2], b[3]) < 15);
    // a quick box check first: 10,000 beacons against 49 points is fine, but no need to test them all
    const lats = line.map((p) => p[0]);
    const [s, n] = [Math.min(...lats) - 1, Math.max(...lats) + 1];
    beacons = navaids.filter((b) => b[2] > s && b[2] < n && near(b));
    beaconLayer.clearLayers();
    for (const b of beacons) {
      L.marker([b[2], b[3]], { icon: L.divIcon({ className: "", html: `<div class="beacon ${b[1] === "V" ? "vor" : "ndb"}"><i></i><span>${esc(b[0])}</span></div>`, iconSize: [0, 0] }), keyboard: false, interactive: false }).addTo(beaconLayer);
    }
  }

  function render() {
    const d = last;
    if (!d) return;
    $("f-cs").innerHTML = /^AF1$/i.test(d.cs) || IS_AF1 ? "AF1" : `${window.R24?.badge ? R24.badge(d.cs) : ""}${esc(d.cs)}`;
    const air = window.R24?.airline?.(d.cs);
    const af1 = /^AF1$/i.test(d.cs) || IS_AF1;
    $("f-op").textContent = af1 ? "Air Force One · US Air Force" : air ? air.name : route?.airline?.name || window.R24?.operator?.(d.cs, d.reg, d.mil) || "";
    document.title = `Follow ${d.cs} – Runway 24 Live`;
    const o = route?.origin, de = route?.destination;
    if (!apsDrawn && (o?.latitude || de?.latitude)) {
      apsDrawn = true;
      if (o?.latitude) apDot(o.latitude, o.longitude, o.iata_code || o.icao_code || "");
      if (de?.latitude) apDot(de.latitude, de.longitude, de.iata_code || de.icao_code || "");
    }
    if (o?.latitude && path.length) behind.setLatLngs(greatCircle([o.latitude, o.longitude], [path[0][1], path[0][2]]));
    $("f-route").className = af1 ? "" : "route";
    $("f-route").innerHTML = af1 ? '<p class="f-af1">Air Force One: the President is on board. Its route and GPS position aren\'t broadcast, so we show where receivers place it. ' + (d.reg ? `<a href="https://www.flightradar24.com/data/aircraft/${encodeURIComponent(d.reg.toLowerCase())}" target="_blank" rel="noopener">This jet on Flightradar24 ↗</a>` : "") + '</p>' : route ? `<div><b>${esc(o?.iata_code || o?.icao_code || "?")}</b><span>${esc(o?.municipality || o?.name || "")}</span></div><div class="arrow">✈</div><div><b>${esc(de?.iata_code || de?.icao_code || "?")}</b><span>${esc(de?.municipality || de?.name || "")}</span></div>` : '<div class="muted">No published route for this callsign</div>';
    $("f-alt").textContent = d.alt == null ? "On ground" : `${d.alt.toLocaleString()} ft`;
    $("f-gs").innerHTML = d.gs ? `${d.gs} kt <small>${Math.round(d.gs * 1.852)} km/h</small>` : "—";
    // the public database still lists the new Air Force One as a 747-200 (B742): name it instead
    $("f-ac").textContent = af1 ? "Boeing 747 · Air Force One" : [window.R24?.typeName?.(d.type) || d.type || "Unknown", d.reg].filter(Boolean).join(" · ");
    if (de?.latitude) {
      const left = distNm(d.lat, d.lon, de.latitude, de.longitude);
      $("f-left").innerHTML = `${Math.round(left).toLocaleString()} nm <small>${Math.round(left * 1.852).toLocaleString()} km</small>`;
      const mins = d.gs > 60 && d.alt != null ? Math.round((left / d.gs) * 60) : null;
      $("f-eta").textContent = mins == null ? "—" : mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} m` : `${mins} min`;
      if (o?.latitude) {
        const total = distNm(o.latitude, o.longitude, de.latitude, de.longitude);
        $("f-prog").hidden = !total;
        $("f-prog").firstElementChild.style.width = `${Math.max(0, Math.min(100, (1 - left / total) * 100)).toFixed(1)}%`;
      }
      ahead.setLatLngs(greatCircle([d.lat, d.lon], [de.latitude, de.longitude]));
      // next beacon: the nearest one ahead (closer to the destination than we are)
      const nb = beacons.map((b) => ({ b, dd: distNm(d.lat, d.lon, b[2], b[3]), toDest: distNm(b[2], b[3], de.latitude, de.longitude) }))
        .filter((x) => x.toDest < left - 2).sort((a, b) => a.dd - b.dd)[0];
      $("f-next").textContent = nb ? `${nb.b[0]} (${nb.b[1] === "V" ? "VOR" : "NDB"}), ${Math.round(nb.dd)} nm away` : beacons.length ? "None left before arrival" : "—";
    }
  }

  async function poll() {
    try {
      const r = await fetch(`/api/follow/${hex}`);
      const j = await r.json();
      if (j.found) {
        const [, cs, lat, lon, alt, gs, trk] = j.row, m = j.meta || [];
        last = { cs, lat, lon, alt, gs, trk, type: m[0], reg: m[1], mil: !!m[3] };
        const lp = path.at(-1);
        if (j.approx === "area") {
          // rough area only: show the circle, keep the line to real positions
          plane.remove(); area.setLatLng([lat, lon]).addTo(map); areaLbl.setLatLng([lat, lon]).addTo(map);
        } else {
          area.remove(); areaLbl.remove();
          plane.setLatLng([lat, lon]).addTo(map);
          // estimated fixes carry no heading: point along the last stretch flown instead
          const hdg = j.approx && !trk && lp ? bearing([lp[1], lp[2]], [lat, lon]) : trk;
          plane.getElement()?.querySelector("svg")?.style.setProperty("transform", `rotate(${hdg}deg)`);
          if (!lp || lp[1] !== lat || lp[2] !== lon) { path.push([j.t, lat, lon]); flown.addLatLng([lat, lon]); }
        }
        try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), path: path.slice(-3000) })); } catch {}
        if (route === undefined) { route = /^AF1$/i.test(cs) || IS_AF1 ? null : await lookupRoute(cs); await loadBeacons(); }
        if (first) { map.setView([lat, lon], 7); first = false; }
        else if ($("f-keep").checked && !map.getBounds().pad(-0.2).contains([lat, lon])) map.panTo([lat, lon]);
        render();
        $("f-note").classList.toggle("warn", !!j.approx);
        $("f-note").textContent = j.approx === "area" ? "Receivers can only place this aircraft roughly right now, so we show the area instead of a line. The line resumes with the next accurate position."
          : j.approx ? "Position worked out by receivers on the ground (this aircraft doesn't broadcast its GPS), so it can lag by a few minutes." : NOTE;
      } else if (!last) {
        $("f-cs").textContent = "Not in the air right now";
        $("f-op").textContent = "We'll keep looking. It shows up here as soon as a receiver hears it.";
      } else {
        $("f-note").textContent = "Out of receiver range for the moment (over the ocean, or landed). Its last position is shown.";
        $("f-note").classList.add("warn");
      }
    } catch {}
    setTimeout(poll, 10000);
  }

  $("f-share").onclick = async () => {
    const url = `https://runway24.live/follow/${hex}`;
    const text = last ? `Follow ${last.cs} live on Runway 24 Live` : "Follow this flight on Runway 24 Live";
    try { if (navigator.share) await navigator.share({ title: text, url }); else { await navigator.clipboard.writeText(url); $("f-share").textContent = "Link copied"; } } catch {}
    window.r24t?.("feature", "follow-share");
  };

  if (!/^[0-9a-f]{6}$/.test(hex)) { $("f-cs").textContent = "That flight link doesn't look right"; return; }
  window.r24t?.("feature", "follow");
  poll();
})();
