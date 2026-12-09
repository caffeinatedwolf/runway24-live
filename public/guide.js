/* Airport guide: runway24.live/guide/akl
   Everything here comes from our own recordings (via /api/guide) plus the shared spotting spots and radio list. */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const code = (location.pathname.split("/")[2] || new URLSearchParams(location.search).get("ap") || "").toUpperCase();
  const slug = code.toLowerCase();
  const hourName = (h) => `${((h + 11) % 12) + 1}${h < 12 ? "am" : "pm"}`;
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function airlineRow(a) {
    const al = window.R24?.AIRLINES?.[a.id];
    const name = al ? al[1] : a.id;
    const badge = al ? `<span class="al-badge" style="background:${al[2]};color:${al[3]}">${esc(al[0] || a.id)}</span>` : `<span class="al-badge plain">${esc(a.id)}</span>`;
    return `<li>${badge}<span>${esc(name)}</span><b>${a.perDay}<small>/day</small></b></li>`;
  }
  function typeRow(t) {
    return `<li><span class="code">${esc(t.id)}</span><span>${esc(window.R24?.typeName?.(t.id) || t.id)}</span><b>${t.perDay}<small>/day</small></b></li>`;
  }

  async function start() {
    if (!/^[A-Z]{3}$/.test(code)) { $("guide").innerHTML = '<p class="muted">Pick an airport from the <a href="/">home page</a>.</p>'; return; }
    let g, radio;
    try {
      const r = await fetch(`/api/guide/${code}`);
      if (!r.ok) throw new Error(r.status);
      g = await r.json();
    } catch { $("guide").innerHTML = '<p class="muted">Couldn\'t load this guide. Try again in a minute.</p>'; return; }
    try { radio = (await (await fetch("/data/radio.json")).json()).airports?.[code]; } catch {}
    const ap = g.airport, spots = window.R24_SPOTS?.[code] || [];
    $("g-live-top").href = `/${slug}`;
    const local = new Date().toLocaleTimeString("en-NZ", { timeZone: ap.tz, hour: "numeric", minute: "2-digit" });
    const max = Math.max(1, ...g.hours);
    const busiest = g.hours.indexOf(Math.max(...g.hours));
    const quiet = g.hours.map((v, h) => ({ v, h })).filter((x) => x.h >= 7 && x.h <= 21).sort((a, b) => a.v - b.v)[0];
    const wd = g.weekday.map((v, i) => ({ v, i })).filter((x) => x.v != null).sort((a, b) => b.v - a.v)[0];
    const ends = ap.runways.flatMap((r) => r.ends).join(", ");

    $("guide").innerHTML = `
      <section class="g-hero">
        <h1>${esc(ap.name)} spotting guide</h1>
        <p class="g-codes"><b>${esc(ap.code)}</b> · ${esc(ap.icao)}${ap.elev != null ? ` · elevation ${ap.elev.toLocaleString()} ft` : ""} · ${ap.runways.length} runway${ap.runways.length > 1 ? "s" : ""} (${esc(ends)}) · local time ${esc(local)}</p>
        <div class="g-btns"><a class="btn" href="/${slug}">Watch it live</a><a class="btn ghost" href="/hangar.html">Log what you see</a></div>
      </section>

      ${g.days ? `<section class="g-glance">
        <div><b>${g.perDay}</b><span>flights a day</span></div>
        <div><b>${hourName(busiest)}</b><span>busiest hour</span></div>
        ${wd ? `<div><b>${DAYS[wd.i].slice(0, 3)}</b><span>busiest day</span></div>` : ""}
        <div><b>${g.militaryPerDay}</b><span>military a day</span></div>
      </section>
      <p class="g-note">From ${g.days} full day${g.days > 1 ? "s" : ""} we recorded, ${esc(g.from)} to ${esc(g.to)}. Flights = landings plus take-offs.</p>` : '<p class="g-note">We started recording here recently, so the numbers below fill in over the next few days.</p>'}

      ${g.days ? `<section class="g-card">
        <h2>When to go</h2>
        <p>The busiest hour is <b>${hourName(busiest)}–${hourName((busiest + 1) % 24)}</b> with about ${g.hours[busiest]} movements.${quiet ? ` In daylight the quietest is around ${hourName(quiet.h)}.` : ""} Local time.</p>
        <div class="g-hours" role="img" aria-label="Average movements per hour of the day">
          ${g.hours.map((v, h) => `<div title="${hourName(h)}: ${v} a day on average"><i style="height:${Math.max(2, (v / max) * 100).toFixed(0)}%" class="${h === busiest ? "top" : ""}"></i>${h % 6 === 0 ? `<span>${hourName(h)}</span>` : ""}</div>`).join("")}
        </div>
      </section>` : ""}

      <section class="g-card">
        <h2>Where to stand</h2>
        ${spots.length ? `<ul class="g-spots">${spots.map((s) => `<li>
            <div><b>${esc(s.name)}</b>${s.official ? ' <span class="g-tag">official</span>' : ""} <span class="g-ends">${esc(s.ends.join(" · "))}</span></div>
            <p>${esc(s.sees)}</p>
            <p class="muted">Best time: ${esc(s.best)} · <a href="https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=17/${s.lat}/${s.lon}" target="_blank" rel="noopener">Map</a></p>
            ${window.R24_LIGHT ? (() => { const w = window.R24_LIGHT.windows(s, window.R24_LIGHT.target(ap, s.ends[0]), ap.tz); return `<p class="g-light">☀️ Sun behind you today (facing incoming planes): <b>${esc(w.text)}</b> <span class="muted">(${esc(w.nowText.toLowerCase())})</span></p>`; })() : ""}
          </li>`).join("")}</ul>
          <p class="g-note">Which spot works depends on the runway in use. The live map shows it, and the spots light up when they're the right ones. Respect fences, parking rules and the airport's own spotting rules.</p>`
          : `<p class="muted">We haven't mapped spotting spots here yet. The live map still shows which runway is in use right now.</p>`}
      </section>

      ${g.airlines.length ? `<section class="g-card two">
        <div><h2>Who flies here</h2><ul class="g-list">${g.airlines.map(airlineRow).join("")}</ul></div>
        <div><h2>Common types</h2><ul class="g-list">${g.types.map(typeRow).join("")}</ul></div>
      </section>` : ""}

      ${g.rarest.length ? `<section class="g-card">
        <h2>Rare visitors we've logged</h2>
        <ul class="g-list rare">${g.rarest.map((r) => `<li><span class="g-score">${r.score}</span><span>${esc(window.R24?.typeName?.(r.type) || r.type || "Unknown")}${r.reg ? ` · <a href="/aircraft/${encodeURIComponent(r.reg)}">${esc(r.reg)}</a>` : ""}<small>${esc(r.label || "")} · ${esc(r.day)}</small></span></li>`).join("")}</ul>
        <p class="g-note"><a href="/plus">Get an email</a> when the next one is inbound, or see <a href="/rarity.html">how rarity scores work</a>.</p>
      </section>` : ""}

      ${radio?.freqs?.length ? `<section class="g-card">
        <h2>Radio</h2>
        <ul class="radio-list">${radio.freqs.map((f) => `<li><span>${esc(f.role)}${f.name ? ` <i>· ${esc(f.name)}</i>` : ""}</span><b>${esc(f.mhz)}</b></li>`).join("")}</ul>
        <p class="g-note">From <a href="https://ourairports.com" target="_blank" rel="noopener">OurAirports</a>, a community list; check official charts. <a href="https://www.liveatc.net/search/?icao=${encodeURIComponent(radio.icao)}" target="_blank" rel="noopener">Listen on LiveATC</a>.</p>
      </section>` : ""}

      <section class="g-card g-more">
        <a href="/${slug}">Live map and weather</a> · <a href="/squawk">Today's Squawk quiz</a> · <a href="https://www.youtube.com/@runway24live" target="_blank" rel="noopener">24 hours in 38 seconds on YouTube</a>
      </section>
      <p class="g-note">Flight data © <a href="https://adsb.lol" target="_blank" rel="noopener">adsb.lol</a> contributors (ODbL). Aircraft whose owners have opted out of tracking are left out.</p>`;
    window.r24t?.("feature", "guide-" + slug);
  }
  start();
})();
