// What just flew over me? Uses the phone's location once, asks /api/overhead for the aircraft nearest to straight
// above, and offers "I saw it" when the spot is inside one of our airports' recorded areas.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const R = window.R24 || {};
  const typeName = (t) => (R.typeName ? R.typeName(t) : t) || "Unknown type";
  const compass = (b) => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(b / 45) % 8];
  let last = null;

  async function route(cs) {
    if (!cs) return null;
    try {
      const r = await fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(cs)}`);
      if (!r.ok) return null;
      const fr = (await r.json())?.response?.flightroute;
      return fr ? { airline: fr.airline?.name, from: fr.origin, to: fr.destination } : null;
    } catch { return null; }
  }

  function where(p) {
    if (p.elev >= 70) return "Right above you";
    return `${p.km} km to the ${compass(p.bearing)}, ${p.elev}° up`;
  }

  async function show(d) {
    const [p, ...rest] = d.planes;
    if (!p) { $("oh-status").textContent = "Nothing in the air within 20 nm right now. Try again in a minute."; return; }
    $("oh-status").textContent = "";
    const rt = await route(p.cs);
    const who = rt?.airline || (R.operator ? R.operator(p.cs) : "") || (p.mil ? "Military" : "");
    const fromTo = rt?.from && rt?.to ? `${esc(rt.from.municipality || rt.from.iata_code)} → ${esc(rt.to.municipality || rt.to.iata_code)}` : "";
    const climbing = p.vrate > 300 ? "climbing" : p.vrate < -300 ? "descending" : "level";
    const canSee = d.airport && last;
    $("oh-top").innerHTML = `
      <h2>${esc(typeName(p.type))}</h2>
      <p class="oh-sub">${esc([who, p.cs, p.reg].filter(Boolean).join(" · "))}${fromTo ? `<br>${fromTo}` : ""}</p>
      <div class="oh-dir"><div class="oh-arrow" aria-hidden="true"><span style="transform:rotate(${p.bearing}deg)">↑</span></div><div><b>${esc(where(p))}</b><br><small>Heading ${compass(p.track)}, ${climbing}</small></div></div>
      <dl class="oh-stats">
        <div><dt>Height</dt><dd>${Math.round(p.alt).toLocaleString()} ft</dd></div>
        <div><dt>Speed</dt><dd>${Math.round(p.gs)} kt</dd></div>
        <div><dt>Away</dt><dd>${p.km} km</dd></div>
      </dl>
      <div class="oh-btns">
        ${canSee ? `<button type="button" class="primary" id="oh-saw">I saw it</button>` : ""}
        <a href="/follow/${p.hex}">Follow this flight →</a>
        <a href="/aircraft/${encodeURIComponent(p.reg || p.hex)}">About this aircraft</a>
      </div>
      ${canSee ? "" : `<p class="fine">"I saw it" works inside the areas of the airports we record. You're outside them, so this one can't be checked. Plus members can log it by hand in My Hangar.</p>`}`;
    $("oh-top").hidden = false;
    $("oh-more-h").hidden = !rest.length; $("oh-note").hidden = false;
    $("oh-more").innerHTML = rest.map((q) => `<li><div><b>${esc(q.cs || q.reg || q.hex.toUpperCase())}</b> ${esc(typeName(q.type))}<small>${esc(where(q))} · ${Math.round(q.alt).toLocaleString()} ft</small></div><a href="/follow/${q.hex}" aria-label="Follow ${esc(q.cs || q.hex)}">→</a></li>`).join("");
    const saw = $("oh-saw");
    if (saw) saw.onclick = async () => {
      saw.disabled = true;
      const r = await fetch("/api/hangar/sightings", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ airport: d.airport, hex: p.hex, t: Math.floor(Date.now() / 1000) }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { location.href = "/hangar.html"; return; }
      saw.textContent = r.ok ? "✈ In your hangar!" : j.already ? "Already in your hangar" : (j.error || "Couldn't add it");
    };
  }

  async function go() {
    const btn = $("oh-go");
    if (!navigator.geolocation) { $("oh-status").textContent = "Your browser can't share its location."; return; }
    btn.disabled = true; $("oh-status").textContent = "Finding you…";
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude.toFixed(2), lon = pos.coords.longitude.toFixed(2);
      $("oh-status").textContent = "Looking up…";
      try {
        const r = await fetch(`/api/overhead/${lat}/${lon}`);
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        last = Date.now();
        await show(d);
      } catch (e) { $("oh-status").textContent = e.message || "Flight data is unavailable for a moment."; }
      btn.disabled = false; btn.textContent = "↻ Check again";
    }, () => { btn.disabled = false; $("oh-status").textContent = "We need your location to see what's above you. Allow it in your browser and try again."; },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  }
  $("oh-go").onclick = go;
})();
