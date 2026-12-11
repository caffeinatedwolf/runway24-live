/* Runway 24 Live – Aircraft DNA lite: runway24.live/aircraft/ZK-NZE */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n = (x) => Number(x || 0).toLocaleString("en-NZ");
  const NAMES = { AKL: "Auckland", WLG: "Wellington", CHC: "Christchurch", PMR: "Palmerston North", SYD: "Sydney", MEL: "Melbourne", BNE: "Brisbane", PER: "Perth", LAX: "Los Angeles", SFO: "San Francisco", LHR: "London Heathrow", AMS: "Amsterdam Schiphol", SAN: "San Diego", BUR: "Burbank", DEN: "Denver", DFW: "Dallas/Fort Worth", JFK: "New York JFK", ATL: "Atlanta", MAN: "Manchester", SEA: "Seattle", LAS: "Las Vegas", WSI: "Western Sydney" };
  const TZ = { SAN: "America/Los_Angeles", BUR: "America/Los_Angeles", DEN: "America/Denver", DFW: "America/Chicago", JFK: "America/New_York", ATL: "America/New_York", MAN: "Europe/London", LHR: "Europe/London", AMS: "Europe/Amsterdam", LAX: "America/Los_Angeles", SFO: "America/Los_Angeles", SYD: "Australia/Sydney", WSI: "Australia/Sydney", SEA: "America/Los_Angeles", LAS: "America/Los_Angeles", MEL: "Australia/Melbourne", BNE: "Australia/Brisbane", PER: "Australia/Perth" };
  const tierOf = (s) => (s >= 80 ? 4 : s >= 60 ? 3 : s >= 40 ? 2 : s >= 20 ? 1 : 0);
  const labelOf = (s) => (s >= 80 ? "Extremely rare" : s >= 60 ? "Very rare" : s >= 40 ? "Rare" : s >= 20 ? "Uncommon" : "Common");
  const when = (iso, ap) => new Date(iso).toLocaleString("en-NZ", { timeZone: TZ[ap] || "Pacific/Auckland", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const dayOnly = (d) => new Date(String(d).slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const time = (iso, ap) => new Date(iso).toLocaleTimeString("en-NZ", { timeZone: TZ[ap] || "Pacific/Auckland", hour: "2-digit", minute: "2-digit", hour12: false });

  const id = decodeURIComponent(location.pathname.split("/aircraft/")[1] || "").replace(/\/$/, "");
  $("ac-q").value = id;
  $("ac-search").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("ac-q").value.trim().toUpperCase().replace(/\s+/g, "");
    if (q) location.href = `/aircraft/${encodeURIComponent(q)}`;
  });

  if (!id) {
    $("ac-body").innerHTML = `<div class="w-empty">Type a registration to see an aircraft's story: where it's been seen at the airports we cover, the flights it has operated, and how rare it is. Tap a registration anywhere on the site to jump here.</div>`;
    return;
  }
  load();

  async function load() {
    const r = await fetch(`/api/aircraft/${encodeURIComponent(id)}`).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (!r || !r.ok || !d) {
      $("ac-body").innerHTML = `<div class="w-empty">${esc(d?.error || "Couldn't load that aircraft. Try again in a moment.")}</div>`;
      return;
    }
    document.title = `${d.reg}${d.model ? " · " + d.model : ""} – Runway 24 Live`;
    if (d.reg && id.toUpperCase() !== d.reg) history.replaceState(null, "", `/aircraft/${encodeURIComponent(d.reg)}`);
    const s = d.seen;
    const reg = d.register;
    const regCard = reg ? `<div class="w-card wide"><dt>NZ register</dt>
      <ul class="w-list ac-reg">
        <li><span>Manufacturer and model</span><b>${esc(reg.manufacturer)} ${esc(reg.model)}</b></li>
        <li><span>Serial number (MSN)</span><b>${esc(reg.serial || "—")}</b></li>
        <li><span>On the NZ register since</span><b>${reg.registered ? esc(dayOnly(reg.registered)) : "—"}</b></li>
        <li><span>Category</span><b>${esc(reg.category)}</b></li>
        ${reg.mtowKg ? `<li><span>Max take-off weight</span><b>${n(reg.mtowKg)} kg</b></li>` : ""}
      </ul></div>` : "";
    const lastAp = s?.recent?.[0]?.airport;
    $("ac-body").innerHTML = `
      <div class="ac-hero">
        <div>
          <h1>${esc(d.reg || d.hex)}</h1>
          <div class="model">${esc(d.model || d.type || "Unknown type")}</div>
          <div class="sub">${[d.operator, d.country].filter(Boolean).map(esc).join(" · ")}${d.hex ? ` · Mode S ${esc(d.hex.toUpperCase())}` : ""}</div>
          <div class="ac-tags">
            ${d.livery ? `<span class="liv">Special livery: ${esc(d.livery)}</span>` : ""}
            ${d.military ? '<span class="mil">Military</span>' : ""}
            ${d.collectors ? `<span>In ${n(d.collectors)} spotter${d.collectors === 1 ? "'s" : "s'"} Hangar${d.collectors === 1 ? "" : "s"}</span>` : ""}
          </div>
        </div>
        <div class="ac-links">
          ${d.reg ? `<a href="https://www.jetphotos.com/registration/${encodeURIComponent(d.reg)}" target="_blank" rel="noopener">Photos on JetPhotos</a>
          <a href="https://www.planespotters.net/search?q=${encodeURIComponent(d.reg)}" target="_blank" rel="noopener">Planespotters</a>` : ""}
          ${d.hex ? `<a href="https://globe.adsb.lol/?icao=${encodeURIComponent(d.hex)}" target="_blank" rel="noopener">Live and past tracks</a>` : ""}
          ${R24.SPECS?.[d.type] ? `<a href="/compare/${d.type}-vs-${R24.RIVAL[d.type] || "A320"}">Compare its size</a>` : ""}
        </div>
      </div>
      ${s ? `
      <dl class="w-grid">
        <div class="w-card"><dt>First seen</dt><dd style="font-size:20px">${esc(dayOnly(s.first))}<small>at our airports</small></dd></div>
        <div class="w-card"><dt>Last seen</dt><dd style="font-size:20px">${esc(dayOnly(s.last))}<small>${esc(NAMES[lastAp] || lastAp || "")}</small></dd></div>
        <div class="w-card"><dt>Days seen</dt><dd>${n(s.days)}<small>${n(s.arrivals)} arrival${s.arrivals === 1 ? "" : "s"} · ${n(s.departures)} departure${s.departures === 1 ? "" : "s"}</small></dd></div>
        <div class="w-card"><dt>Rarity</dt><dd><span class="rpill t${tierOf(s.maxRarity)}" style="font-size:20px;color:var(--on-sign)">${s.maxRarity}</span><small>${labelOf(s.maxRarity)} at its rarest</small></dd></div>
        ${reg ? regCard : ""}
        <div class="w-card" style="grid-column: span 2"><dt>Airports</dt>
          <ul class="w-list">${s.airports.map((a) => `<li><span>${esc(a.code)} · ${esc(NAMES[a.code] || "")}</span><b>${n(a.days)} day${a.days === 1 ? "" : "s"}</b></li>`).join("")}</ul></div>
        <div class="w-card" style="grid-column: span 2"><dt>Flights operated</dt>
          <ul class="w-list">${s.callsigns.map((c) => `<li><span>${esc(c.callsign)}</span><b>${n(c.days)} day${c.days === 1 ? "" : "s"}</b></li>`).join("") || "<li><span>No flight numbers seen</span></li>"}</ul></div>
        <div class="w-card wide"><dt>Visit log</dt>
          <table class="ac-table"><thead><tr><th>Date</th><th>Airport</th><th>Flights</th><th class="hide-sm">In the area</th><th>Arr / Dep</th></tr></thead><tbody>
          ${s.recent.map((v) => `<tr><td>${esc(dayOnly(v.day))}</td><td class="mono">${esc(v.airport)}</td><td class="mono">${esc(String(v.callsigns || "—").replace(/,/g, ", "))}</td>
            <td class="hide-sm">${esc(time(v.first, v.airport))}–${esc(time(v.last, v.airport))}</td><td class="mono">${v.arrivals} / ${v.departures}</td></tr>`).join("")}
          </tbody></table></div>
      </dl>` : `${regCard ? `<dl class="w-grid">${regCard}</dl>` : ""}<div class="w-empty">We haven't recorded ${esc(d.reg || id)} at our airports yet. When it visits one of the airports we cover, its visits will show up here.</div>`}
      <p class="ac-source">Registration details from <a href="https://www.adsbdb.com" target="_blank" rel="noopener">adsbdb.com</a>${reg ? ` and the <a href="https://www.aviation.govt.nz/aircraft/aircraft-registration/aircraft-register-search/" target="_blank" rel="noopener">NZ CAA aircraft register</a> (as at ${esc(dayOnly(reg.updated))})` : ""}. Visits come from our own recordings of the airports we cover (aircraft positions from adsb.lol, ODbL), from 30 November 2026. Times are local to each airport. Owners of private aircraft aren't shown, and aircraft whose owners have opted out of tracking are never recorded.</p>`;
  }
})();
