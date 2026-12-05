/* runway24.live home page: airport filters and search, live counts and local times, rarest visitor,
   the latest Shorts and "Want your airport?" votes. The airport cards themselves are written into the page
   at deploy (scripts/share-pages.mjs) from the airport list, so a new airport appears here by itself. */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const cards = [...document.querySelectorAll(".ap[data-code]")];
  const myTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
  let now = null, filter = "all", q = "";

  // ---- Near you: same time zone, else same country, else same region (no location permission needed)
  const countryOfTz = (tz) => ({ "Pacific/Auckland": "New Zealand", "Europe/London": "United Kingdom", "Europe/Amsterdam": "Netherlands" })[tz]
    || (tz.startsWith("Australia/") ? "Australia" : tz.startsWith("America/") ? "United States" : tz.split("/")[0]);
  const near = (() => {
    if (!myTz) return [];
    const exact = cards.filter((c) => c.dataset.tz === myTz);
    if (exact.length) return exact;
    const same = cards.filter((c) => c.dataset.country === countryOfTz(myTz));
    if (same.length) return same;
    return cards.filter((c) => c.dataset.tz.split("/")[0] === myTz.split("/")[0]);
  })();

  // ---- filters and search
  const countries = [...new Set(cards.map((c) => c.dataset.country))];
  const chipList = ["all", ...(near.length ? ["near"] : []), "busy", ...countries];
  const label = (f) => (f === "all" ? "All airports" : f === "near" ? "Near you" : f === "busy" ? "Busiest now" : f);
  const drawChips = () => {
    $("ap-chips").innerHTML = chipList.map((f) => `<button type="button" data-f="${esc(f)}" class="${f === filter ? "on" : ""}">${esc(label(f))}</button>`).join("");
  };
  const apply = () => {
    const t = q.trim().toLowerCase();
    let shown = 0;
    for (const c of cards) {
      const hit = !t || [c.dataset.code, c.dataset.name, c.dataset.country].some((v) => v.toLowerCase().includes(t));
      const inFilter = filter === "all" || filter === "busy" || (filter === "near" ? near.includes(c) : c.dataset.country === filter);
      c.hidden = !(hit && inFilter);
      if (!c.hidden) shown++;
    }
    const grid = $("ap-grid");
    const order = filter === "busy" ? [...cards].sort((a, b) => (now?.airports?.[b.dataset.code]?.air ?? 0) - (now?.airports?.[a.dataset.code]?.air ?? 0))
      : [...near, ...cards.filter((c) => !near.includes(c))];
    for (const c of order) grid.insertBefore(c, $("vote"));
    $("ap-none").hidden = shown > 0;
  };
  $("ap-chips").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-f]"); if (!b) return;
    filter = b.dataset.f; drawChips(); apply();
  });
  $("ap-search").addEventListener("input", (e) => { q = e.target.value; apply(); });
  drawChips(); apply();

  // ---- live counts, local time and day/night on every card
  const timeIn = (tz) => new Intl.DateTimeFormat("en-NZ", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date());
  const night = (tz) => { const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date())); return h < 6 || h >= 20; };
  const drawLive = () => {
    for (const c of cards) {
      const n = now?.airports?.[c.dataset.code];
      c.querySelector(".t").textContent = `${night(c.dataset.tz) ? "🌙" : "☀️"} ${timeIn(c.dataset.tz)}`;
      c.querySelector(".live").innerHTML = `<i class="dot"></i>${n ? `${n.air} in the air` : "Live"}`;
    }
    // the hero shows whichever airport is busiest right now (it's always daytime somewhere)
    const busiest = Object.entries(now?.airports || {}).sort((a, b) => b[1].air - a[1].air)[0];
    const bc = busiest && cards.find((c) => c.dataset.code === busiest[0]);
    if (bc) {
      const slug = bc.dataset.code.toLowerCase(), hero = document.querySelector(".hero-map");
      hero.href = `/live#${slug}`;
      hero.setAttribute("aria-label", `Open ${bc.dataset.name} live`);
      // airports added recently may not have their picture yet: fall back to Heathrow's
      const img = hero.querySelector("img");
      img.onerror = () => { img.onerror = null; img.src = "/og/lhr.png"; };
      img.src = `/og/${slug}.png`;
      hero.querySelector("img").alt = `A day of flights around ${bc.dataset.name}`;
      hero.querySelector(".tag b").textContent = bc.dataset.code;
      hero.querySelector(".tag b").nextSibling.textContent = ` ${bc.dataset.name} · `;
      $("hero-air").textContent = `busiest right now · ${busiest[1].air} in the air`;
    }
    const r = now?.rarest;
    if (r && window.R24) {
      // the public database lists the new Air Force One (25-3300) as a 747-200: name the presidential jets
      const VIP = { "25-3300": "Air Force One (Boeing 747)", "82-8000": "Air Force One (VC-25A)", "92-9000": "Air Force One (VC-25A)" };
      const what = VIP[r.reg] || R24.typeName(r.type) || r.type;
      const who = R24.operator ? R24.operator(r.cs, r.reg, r.mil) : "";
      const ap = cards.find((c) => c.dataset.code === r.airport)?.dataset.name || r.airport;
      $("t-rare-what").textContent = `${what} at ${ap}`;
      $("t-rare-why").textContent = [who, r.reg, `rarity ${r.score}`, (r.why || [])[0]].filter(Boolean).join(" · ");
      $("t-rare").href = `/aircraft/${encodeURIComponent(r.reg || r.hex)}`;
      $("t-rare-more").textContent = "Its Aircraft DNA →";
      const hr = $("hero-rare");
      hr.innerHTML = `<small>Rarest visitor this week</small><b>${esc(what)}</b> at ${esc(ap)} <span style="color:#8a9bb5">· ${esc(r.reg || r.cs || "")}</span>`;
      hr.hidden = false;
    }
  };
  const loadNow = async () => {
    try { now = await (await fetch("/api/now")).json(); } catch {}
    drawLive();
    if (filter === "busy") apply();
  };
  drawLive(); loadNow(); setInterval(loadNow, 60000);

  // ---- the latest Shorts from YouTube
  const kind = (t) => (/^Can you spot/i.test(t) ? "Spot the plane" : / vs .* who flew more/i.test(t) ? "Airline battle" : /record day|busiest day/i.test(t) ? "Record day" : "Today's Short");
  const clean = (t) => t.replace(/\s#\S+/g, "").trim();
  const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  fetch("/api/shorts").then((r) => r.json()).then(({ shorts }) => {
    if (!shorts?.length) return;
    const [latest] = shorts;
    $("t-short").href = `https://www.youtube.com/shorts/${latest.id}`;
    $("t-short-kick").textContent = kind(latest.title);
    $("t-short-title").textContent = clean(latest.title);
    $("t-short-thumb").style.backgroundImage = `url(${thumb(latest.id)})`;
    $("t-short-thumb").textContent = " ";
    $("yt-row").innerHTML = shorts.slice(0, 4).map((s) =>
      `<a class="short" href="https://www.youtube.com/shorts/${esc(s.id)}" rel="noopener"><span class="th" style="background-image:url(${thumb(esc(s.id))})"></span>${esc(clean(s.title).split(":")[0])}</a>`).join("");
  }).catch(() => {});

  // ---- "Want your airport?"
  $("vote").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = $("vote-in"), ok = $("vote-ok");
    try {
      const r = await fetch("/api/vote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ airport: inp.value }) });
      if (!r.ok) throw new Error();
      ok.textContent = `Thanks! Vote counted for ${inp.value}. ✈`;
      inp.value = "";
    } catch { ok.textContent = "Couldn't count that vote just now. Try again in a minute."; }
    ok.hidden = false;
  });

  // ---- Air Force One watch: a banner while anything is flying as "AF1" (the President's aircraft)
  (() => {
    const el = document.getElementById("af1-banner");
    if (!el) return;
    const check = async () => {
      try {
        const d = await (await fetch("/api/af1")).json();
        if (!d.up) { el.hidden = true; return; }
        // ADS-B Exchange opens a plane by its transponder id (Flightradar24 links by registration don't find this jet)
        const fr24 = `<a class="cd fr" href="https://globe.adsbexchange.com/?icao=${encodeURIComponent(d.hex)}" target="_blank" rel="noopener">ADS-B Exchange ↗</a>`;
        el.innerHTML = `<span class="e">🇺🇸</span><span><b>Air Force One is in the air</b> at ${Number(d.alt).toLocaleString()} ft.</span><a class="cd" href="/follow/${d.hex}?af1">Follow on our map →</a>${fr24}`;
        el.querySelector("a").onclick = () => window.r24t?.("feature", "af1");
        el.hidden = false;
      } catch {}
    };
    check(); setInterval(check, 120000);
  })();

  // ---- Santa's on our radar: countdown to SANTA1's pass at the nearest airport (18-25 Dec, or ?santa)
  (() => {
    const el = document.getElementById("santa-banner");
    if (!el) return;
    const force = /[?&]santa\b/.test(location.search);
    const nz = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", month: "numeric", day: "numeric" }).formatToParts(new Date()).reduce((o, p) => ((o[p.type] = Number(p.value)), o), {});
    if (!force && !(nz.month === 12 && nz.day >= 18 && nz.day <= 25)) return;
    const card = near[0] || cards.find((c) => c.dataset.code === "AKL") || cards[0];
    const tz = card.dataset.tz, name = card.dataset.name, code = card.dataset.code;
    // when is 23:45 on 24 Dec at that airport, in real time?
    const year = new Date().getUTCFullYear();
    const guess = Date.UTC(year, 11, 24, 23, 45);
    const off = (() => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(guess)).reduce((o, x) => ((o[x.type] = Number(x.value)), o), {});
      return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess; })();
    const eta = guess - off;
    el.href = `/live#${code.toLowerCase()}`;
    const draw = () => {
      const ms = eta - Date.now();
      let txt;
      if (ms > 0) { const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000); txt = d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`; }
      else if (ms > -30 * 60000) txt = "Overhead now!";
      else txt = "Delivered 🎁";
      el.innerHTML = `<img class="e" src="/santa/portrait.svg" width="44" height="44" alt=""><span><b>Santa's on our radar.</b> SANTA1 is due over ${name} on Christmas Eve, around midnight local time. Watch for him on the live map!</span><span class="cd">${txt}</span>`;
    };
    el.hidden = false; draw(); setInterval(draw, 30000);
  })();
})();
