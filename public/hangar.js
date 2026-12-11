// My Hangar page
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tier = (s) => (s >= 80 ? 4 : s >= 60 ? 3 : s >= 40 ? 2 : s >= 20 ? 1 : 0);
const fmt = new Intl.DateTimeFormat("en-NZ", { timeZone: "Pacific/Auckland", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
// Badge artwork: an image when one has been drawn (public/badges/<id>.svg), otherwise the emoji
// what the Sign in / My Hangar buttons show on other pages once signed in (public/me.js); kept in this browser only
function rememberMe(part) {
  try { const old = JSON.parse(localStorage.getItem("r24-me") || "{}"); localStorage.setItem("r24-me", JSON.stringify({ ...old, ...part, at: Date.now() })); } catch {}
}
const BADGE_ART = Object.fromEntries(["first", "ten", "fifty", "hundred", "heavy", "rare", "vrare", "unicorn", "brass", "paint", "photo", "twocity", "owl"].map((id) => [id, `/badges/${id}.svg`]));
BADGE_ART.iss = "/badges/iss.svg"; // Dave's drawing, 9 Dec 2026
BADGE_ART.santa = "/santa/portrait.svg"; // Dave's drawings, 5 Dec 2026
const badgeIcon = (id) => (BADGE_ART[id] ? `<img src="${BADGE_ART[id]}" alt="" width="32" height="32">` : BADGE_ICONS[id] || "🏅");
const BADGE_ICONS = { iss: "🛰", santa: "🎅", first: "🛬", ten: "🔟", fifty: "🎯", hundred: "💯", heavy: "🐋", rare: "💎", vrare: "🔮", unicorn: "🦄", brass: "🎖️", paint: "🎨", photo: "📸", twocity: "🗺️", owl: "🦉" };

function toast(msg, err = false) {
  const t = $("toast");
  t.textContent = msg; t.classList.toggle("err", err); t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), 5000);
}

// Google sign-in runs through Netlify Identity. Loaded on demand; if Identity
// isn't switched on for the site, the Google button just stays hidden.
let identity = null;
async function loadIdentity() {
  try {
    identity = await import("https://esm.sh/@netlify/identity@2.0.1");
    return identity;
  } catch { return null; }
}

async function api(path, opts = {}) {
  const r = await fetch(path, { credentials: "same-origin", ...opts });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data: j };
}

// ---------- sign in ----------
async function setupSignin() {
  $("signin").hidden = false; $("mine").hidden = true; $("who").innerHTML = "";
  const id = await loadIdentity();
  if (id) {
    try {
      const settings = await id.getSettings();
      const providers = settings?.providers || settings?.external || {};
      if (providers.google) { $("google-btn").hidden = false; $("or").hidden = false; }
    } catch {}
  }
  $("google-btn").onclick = () => {
    sessionStorage.setItem("r24-after", location.pathname + location.search);
    identity.oauthLogin("google");
  };
  $("email-form").onsubmit = async (e) => {
    e.preventDefault();
    const msg = $("signin-msg");
    const r = await api("/api/auth/email", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: $("email").value, next: location.pathname + location.search }) });
    msg.hidden = false; msg.classList.toggle("err", !r.ok);
    msg.textContent = r.ok ? "Check your email for a sign-in link (it works for 20 minutes)." : r.data.error || "Couldn't send the link. Try again.";
  };
  const q = new URLSearchParams(location.search).get("signin");
  if (q) { const m = $("signin-msg"); m.hidden = false; m.classList.add("err"); m.textContent = q === "expired" ? "That sign-in link has expired or was already used. Send a new one." : "That sign-in link wasn't valid."; }
}

// Returning from Google: swap the Identity session for ours.
async function finishGoogle() {
  if (!/(access_token|confirmation_token|error)=/.test(location.hash)) return false;
  const id = await loadIdentity();
  if (!id) return false;
  try {
    const res = await id.handleAuthCallback();
    if (res?.user) {
      const r = await api("/api/auth/identity", { method: "POST" });
      if (r.ok) {
        const after = sessionStorage.getItem("r24-after") || "/hangar.html";
        sessionStorage.removeItem("r24-after");
        location.replace(after);
        return true;
      }
    }
  } catch (e) { toast("Google sign-in didn't complete. Please try again.", true); }
  history.replaceState(null, "", location.pathname + location.search);
  return false;
}

// ---------- a sighting passed in from the live map (?collect=hex&ap=AKL&t=…) ----------
async function collectFromLink() {
  const p = new URLSearchParams(location.search);
  const hex = p.get("collect");
  if (!hex) return;
  history.replaceState(null, "", location.pathname);
  const r = await api("/api/hangar/sightings", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ hex, airport: p.get("ap"), t: Number(p.get("t")) || undefined }) });
  if (r.ok) toast(`✈ Added ${r.data.sighting.callsign || r.data.sighting.reg} to your hangar${r.data.points ? ` (+${r.data.points} points)` : ""}`);
  else toast(r.data.error || "Couldn't add that sighting.", !r.data.already);
}

// ---------- render ----------
async function render() {
  const r = await api("/api/hangar");
  if (r.status === 401) return setupSignin();
  if (!r.ok) return toast("Couldn't load your hangar. Try refreshing.", true);
  const h = r.data;
  $("signin").hidden = true; $("mine").hidden = false;
  // came from the Plus page to sign in: go back there
  if (new URLSearchParams(location.search).get("then") === "plus") { location.replace("/plus"); return; }
  if (new URLSearchParams(location.search).get("plus") === "welcome") {
    toast("✈ Welcome to Runway 24 Plus! It can take a minute to switch on.");
    history.replaceState(null, "", location.pathname);
  }
  $("who").innerHTML = `<span>${esc(h.user.email)}</span><button id="logout">Sign out</button>`;
  $("logout").onclick = async () => { try { localStorage.removeItem("r24-me"); } catch {} await api("/api/auth/logout", { method: "POST" }); try { await identity?.logout(); } catch {} location.reload(); };
  $("hello").textContent = `Kia ora, ${h.user.name}`;
  // each year's Wrapped is saved once it's been opened in the Wrapped season
  api("/api/wrapped/saved").then((w) => {
    const years = w.ok ? w.data.years || [] : [];
    $("past-wrapped").hidden = !years.length;
    $("past-list").innerHTML = years.map((y) => `<a href="/wrapped.html?tab=me&year=${y.year}"><b>${y.year}</b><span>Wrapped</span></a>`).join("");
  });
  $("level-n").textContent = h.level;
  $("level-title").textContent = h.user.founder ? "★ Founder" : h.title;
  renderCallsign(h);
  renderNews(h);
  renderFounderAdd(h);
  rememberMe({ name: String(h.user.name || "").trim().split(/\s+/)[0], rank: h.title, founder: !!h.user.founder });
  const span = h.nextLevelAt - h.levelFrom;
  $("xp-bar").style.width = `${Math.min(100, ((h.points - h.levelFrom) / span) * 100)}%`;
  $("xp-txt").textContent = `${h.points} points · ${h.nextLevelAt - h.points} to level ${h.level + 1}`;
  $("t-aircraft").textContent = h.totals.aircraft;
  $("t-types").textContent = h.totals.types;
  $("t-airlines").textContent = h.totals.airlines;
  $("t-points").textContent = h.points;

  const rr = h.rarest;
  $("rarest").hidden = !rr || rr.rarity < 20;
  if (rr) $("rarest").innerHTML = `<span class="rpill t${tier(rr.rarity)}">${rr.rarity}</span><div><b>Your rarest sighting: ${esc(rr.type)} <a class="dna" href="/aircraft/${encodeURIComponent(rr.reg || rr.hex)}">${esc(rr.reg || "DNA")}</a></b><small>${esc(rr.callsign || "")} at ${esc(rr.airport)} · ${fmt.format(new Date(rr.seen_at))} · ${esc(rr.rarity_label || "")}</small></div>`;

  $("badges").innerHTML = h.badges.map((b) =>
    `<div class="badge-tile ${b.got ? "got" : ""}" title="${esc(b.desc)}"><i>${badgeIcon(b.id)}</i><div><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div></div>`).join("");

  $("collections").innerHTML = h.collections.map((c) => {
    const pct = c.total ? (c.have / c.total) * 100 : 0;
    return `<div class="coll ${c.have && c.have === c.total ? "done" : ""}"><header><b>${esc(c.name)}</b><span>${c.have}/${c.total}</span></header>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="tiles">${c.items.map((i) => `<span class="tile ${i.got ? "got" : ""}" title="${esc(i.label)}">${esc(i.code === i.label ? i.code : (i.label.split(" · ")[0] === i.code ? i.code : i.label))}</span>`).join("")}</div>
      ${c.growing ? "<small>Grows as we record more of this fleet.</small>" : ""}</div>`;
  }).join("");

  $("s-count").textContent = h.sightings.length ? `(${h.sightings.length})` : "";
  $("empty").hidden = !!h.sightings.length;
  $("sightings").innerHTML = h.sightings.map((s) => `
    <div class="s-row" data-id="${s.id}">
      <span class="rpill t${tier(s.rarity)}">${s.manual ? "✍" : s.rarity}</span>
      <div><b>${esc(s.callsign || s.reg || s.hex.toUpperCase())}</b> ${esc(s.type || "")} <a class="dna" href="/aircraft/${encodeURIComponent(s.reg || s.hex)}">${esc(s.reg || "DNA")}</a>
        <small>${esc(s.airport)} · ${fmt.format(new Date(s.seen_at))} · ${esc(s.rarity_label || "")}${s.military ? " · military" : ""}${s.manual ? ' · <span class="s-manual" title="Logged by hand: not checked against our recordings, no points">✍ logged by hand</span>' : ""}</small></div>
      <div class="s-actions">
        ${s.has_photo ? `<img src="/api/hangar/photo/${s.id}" alt="Your photo" loading="lazy" data-zoom>` : `<button data-photo>📷 Add photo</button>`}
        <button data-del title="Remove">✕</button>
      </div>
    </div>`).join("");
}

// ---------- Your own Short (Plus) ----------
async function renderSmartAlerts(d) {
  $("smart-alerts").hidden = false;
  $("sa-locked").hidden = d.plus.active; $("sa-form").hidden = !d.plus.active;
  if (!d.plus.active || $("sa-rows").children.length) return;
  const r = await api("/api/plus-alerts");
  const mine = new Map((r.ok ? r.data.airports : []).map((a) => [a.airport, a]));
  $("sa-rows").innerHTML = d.airports.map((a) => { const m = mine.get(a.code);
    return `<tr data-ap="${a.code}"><td>${esc(a.name)} <small>${a.code}</small></td><td><input type="checkbox" data-k="goarounds"${m?.goarounds ? " checked" : ""} aria-label="Go-arounds at ${esc(a.name)}"></td><td><input type="checkbox" data-k="diversions"${m?.diversions ? " checked" : ""} aria-label="Diversions at ${esc(a.name)}"></td></tr>`; }).join("");
}
$("sa-save").addEventListener("click", async () => {
  const airports = [...$("sa-rows").querySelectorAll("tr")].map((tr) => ({ airport: tr.dataset.ap, goarounds: tr.querySelector('[data-k="goarounds"]').checked, diversions: tr.querySelector('[data-k="diversions"]').checked })).filter((a) => a.goarounds || a.diversions);
  const r = await api("/api/plus-alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ airports }) });
  toast(r.ok ? `✈ Alerts saved for ${airports.length} airport${airports.length === 1 ? "" : "s"}.` : r.data.error || "Couldn't save.", !r.ok);
});
async function renderBirthday(d) {
  $("bday").hidden = !d.plus.active;
  if (!d.plus.active || $("bd-airport").options.length) return;
  $("bd-airport").innerHTML = d.airports.map((a) => `<option value="${a.code}">${esc(a.name)} (${a.code})</option>`).join("");
  $("bd-month").innerHTML = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");
  $("bd-day").innerHTML = Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join("");
  const r = await api("/api/myshort/birthday");
  if (r.ok && r.data.day) { $("bd-day").value = r.data.day; $("bd-month").value = r.data.month; $("bd-airport").value = r.data.airport; $("bd-state").textContent = "Set. Your Birthday Short arrives the morning after your birthday."; $("bd-clear").hidden = false; }
  else { try { const last = localStorage.getItem("r24-last-airport"); if (last) $("bd-airport").value = last.toUpperCase(); } catch {} }
}
$("bd-save")?.addEventListener("click", async () => {
  const r = await api("/api/myshort/birthday", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day: $("bd-day").value, month: $("bd-month").value, airport: $("bd-airport").value }) });
  if (r.ok) { $("bd-state").textContent = "Saved. Your Birthday Short arrives the morning after your birthday."; $("bd-clear").hidden = false; toast("🎂 Birthday saved."); } else toast(r.data.error || "Couldn't save.", true);
});
$("bd-clear")?.addEventListener("click", async () => {
  const r = await api("/api/myshort/birthday", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clear: true }) });
  if (r.ok) { $("bd-state").textContent = "Removed."; $("bd-clear").hidden = true; }
});
async function managePlan() {
  $("plan-btn").disabled = true;
  const r = await api("/api/plus/portal", { method: "POST" });
  $("plan-btn").disabled = false;
  if (r.ok && r.data.url) location.href = r.data.url; else toast(r.data.error || "Couldn't open your plan just now.", true);
}
const THEME_NAMES = ["Runway blue", "Golden hour", "Aurora", "Twilight", "Rose", "Arctic"];
const STYLE_NAMES = { none: "Classic", battle: "Airline battle", spot: "Spot the plane", records: "Record check", birthday: "🎂 Birthday" };
let msTimer = null;
async function renderMyShorts() {
  const r = await api("/api/myshort");
  if (!r.ok) return;
  const d = r.data;
  $("my-shorts").hidden = false;
  // Plus and Founding Spotter badges next to the greeting
  const hello = $("hello");
  hello.querySelectorAll(".plus-pill,.founding-pill").forEach((x) => x.remove());
  if (d.plus.active) hello.insertAdjacentHTML("beforeend", ` <span class="plus-pill"><img src="/badges/plus.svg" alt="" width="14" height="14">PLUS</span>`);
  rememberMe({ plus: !!d.plus.active, founding: !!d.plus.founding });
  if (d.plus.founding) hello.insertAdjacentHTML("beforeend", `<span class="founding-pill" title="One of our first 100 supporters"><img src="/badges/founding.svg" alt="" width="14" height="14">FOUNDING SPOTTER #${d.plus.founding}</span>`);
  $("plan-btn").hidden = false;
  if (d.plus.active && d.plus.kind !== "comp" && d.plus.kind !== "founding") { $("plan-btn").textContent = "Manage my plan"; $("plan-btn").onclick = managePlan; }
  else if (d.plus.active) { $("plan-btn").hidden = true; }
  else { $("plan-btn").textContent = "Get Plus ✨"; $("plan-btn").onclick = () => (location.href = "/plus"); }
  renderSmartAlerts(d);
  renderBirthday(d);
  $("ms-locked").hidden = d.plus.active;
  $("ms-form").hidden = !d.plus.active;
  if (!d.plus.active) return;
  $("ms-usage").textContent = `${d.used} of ${d.perMonth} this month`;
  const sel = $("ms-airport");
  if (!sel.options.length) {
    sel.innerHTML = d.airports.map((a) => `<option value="${a.code}">${esc(a.name)} (${a.code})</option>`).join("");
    let last = null; try { last = localStorage.getItem("r24-last-airport"); } catch {}
    if (last && d.airports.some((a) => a.code === last.toUpperCase())) sel.value = last.toUpperCase();
    if (!$("ms-name").value) $("ms-name").value = (d.defaultName || "").split(/[ @]/)[0];
  }
  $("ms-list").innerHTML = d.shorts.map((s) => {
    const title = `${esc(s.airport)} · ${STYLE_NAMES[s.style] || "Classic"}`;
    const when = fmt.format(new Date(s.created_at));
    const media = s.status === "ready"
      ? `<video src="/api/myshort/video/${s.id}" controls playsinline preload="metadata"></video>`
      : s.status === "failed" ? `<div class="wait failed">This one didn't work out. It doesn't count towards your 10.</div>`
      : `<div class="wait"><div><i class="spin"></i>Making your Short…<br><small>about 10 minutes</small></div></div>`;
    const acts = s.status === "ready"
      ? `<a href="/api/myshort/video/${s.id}?dl=1">⬇ Download</a><button data-share="${s.id}">Share</button><button data-del="${s.id}" title="Delete">✕</button>`
      : s.status === "failed" ? `<button data-del="${s.id}" title="Delete">✕</button>` : "";
    return `<div class="ms-item">${media}<b>${title}</b><small>${esc(s.name_on_card || "")} · ${esc(THEME_NAMES[s.theme] || "")} · ${when}${s.arrivals != null && s.status === "ready" ? ` · ${s.arrivals + s.departures} flights` : ""}</small><div class="ms-actions">${acts}</div></div>`;
  }).join("");
  clearTimeout(msTimer);
  if (d.shorts.some((s) => s.status === "queued" || s.status === "rendering")) msTimer = setTimeout(renderMyShorts, 20000);
  if (location.hash === "#smart-alerts") { $("smart-alerts").scrollIntoView({ behavior: "smooth" }); history.replaceState(null, "", location.pathname); }
  if (location.hash === "#my-shorts") { $("my-shorts").scrollIntoView({ behavior: "smooth" }); history.replaceState(null, "", location.pathname); }
}
$("ms-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("ms-go").disabled = true;
  const r = await api("/api/myshort", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ airport: $("ms-airport").value, style: $("ms-style").value, theme: Number($("ms-theme").value), name: $("ms-name").value }) });
  $("ms-go").disabled = false;
  if (r.ok) { toast("✈ Your Short is being made. We'll email you when it's ready."); renderMyShorts(); }
  else toast(r.data.error || "Couldn't start your Short.", true);
});
$("ms-list").addEventListener("click", async (e) => {
  const share = e.target.closest("[data-share]"), del = e.target.closest("[data-del]");
  if (share) {
    const url = `${location.origin}/api/myshort/video/${share.dataset.share}`;
    if (navigator.share) { try { await navigator.share({ title: "My Runway 24 Short", text: "24 hours at the airport, made for me by runway24.live", url }); } catch {} }
    else { try { await navigator.clipboard.writeText(url); toast("Link copied. Anyone with the link can watch it."); } catch { prompt("Copy this link:", url); } }
  }
  if (del) {
    if (!confirm("Delete this Short? This can't be undone.")) return;
    const r = await api(`/api/myshort/item/${del.dataset.del}`, { method: "DELETE" });
    r.ok ? renderMyShorts() : toast("Couldn't delete it.", true);
  }
});

// sightings actions
let photoFor = null;
$("sightings").addEventListener("click", async (e) => {
  const row = e.target.closest(".s-row"); if (!row) return;
  const id = row.dataset.id;
  if (e.target.closest("[data-photo]")) { photoFor = id; $("photo-input").value = ""; $("photo-input").click(); }
  if (e.target.closest("[data-del]")) {
    if (!confirm("Remove this sighting from your hangar? Its photo will be deleted too.")) return;
    const r = await api(`/api/hangar/sightings/${id}`, { method: "DELETE" });
    r.ok ? render() : toast("Couldn't remove it.", true);
  }
  const img = e.target.closest("[data-zoom]");
  if (img) {
    const lb = document.createElement("div"); lb.className = "lightbox"; lb.innerHTML = `<img src="${img.src}" alt="">`;
    lb.onclick = () => lb.remove(); document.body.appendChild(lb);
  }
});
$("photo-input").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f || !photoFor) return;
  if (f.size > 5 * 1024 * 1024) return toast("Photos must be under 5 MB.", true);
  toast("Uploading photo…");
  const r = await fetch(`/api/hangar/photo/${photoFor}`, { method: "PUT", headers: { "content-type": f.type || "image/jpeg" }, body: f });
  const j = await r.json().catch(() => ({}));
  if (r.ok) { toast("📸 Photo added (+5 points)"); render(); } else toast(j.error || "Upload failed.", true);
});

// ---------- callsign: an approved word + a number, shown on the Squawk leaderboard ----------
async function renderCallsign(h) {
  const showNow = (cs) => {
    $("cs-now").innerHTML = cs ? `Your callsign is <b>${esc(cs)}</b>.` : "You don't have one yet. Pick a word and a number.";
    $("cs-clear").hidden = !cs;
  };
  showNow(h.user.callsign);
  // the founder's callsign is fixed (MAVERICK): no picker
  if (h.user.founder) { document.querySelector("#callsign-card .bd-row").hidden = true; $("cs-now").innerHTML = `Your callsign is <b>${esc(h.user.callsign || "MAVERICK")}</b>. Yours alone.`; return; }
  if ($("cs-word").options.length) return;
  const r = await api("/api/hangar/callsign");
  if (!r.ok) return;
  $("cs-word").innerHTML = r.data.words.map((w) => `<option>${w}</option>`).join("");
  $("cs-num").innerHTML = r.data.numbers.map((n) => `<option value="${n}">${String(n).padStart(2, "0")}</option>`).join("");
  const m = /^([A-Z]+)(\d\d)$/.exec(r.data.callsign || "");
  if (m) { $("cs-word").value = m[1]; $("cs-num").value = String(Number(m[2])); }
  else { $("cs-word").selectedIndex = Math.floor(Math.random() * r.data.words.length); $("cs-num").selectedIndex = Math.floor(Math.random() * r.data.numbers.length); }
  $("cs-save").onclick = async () => {
    const s = await api("/api/hangar/callsign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ word: $("cs-word").value, num: $("cs-num").value }) });
    if (s.ok) { showNow(s.data.callsign); toast(`✈ You're now ${s.data.callsign}`); } else toast(s.data.error || "Couldn't save.", true);
  };
  $("cs-clear").onclick = async () => {
    const s = await api("/api/hangar/callsign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clear: true }) });
    if (s.ok) { showNow(null); toast("Callsign removed."); }
  };
}

// ---------- founder only: add a sighting by hand ----------
function renderFounderAdd(h) {
  // the founder, and Plus members (marked "logged by hand", no points, a few a month)
  const can = h.user.founder || h.plusActive;
  $("founder-add").hidden = !can;
  if (!can) return;
  $("fa-pill").textContent = h.user.founder ? "FOUNDER" : "PLUS";
  $("fa-note").textContent = h.user.founder ? "Only you see this. For planes our recorder missed."
    : `For planes our recorder missed. Marked ✍ "logged by hand": no points, and they don't count towards badges or collections. ${h.manualLeft} of ${h.manualPerMonth} left this month.`;
  $("fa-save").disabled = !h.user.founder && h.manualLeft <= 0;
  if ($("fa-airport").options.length) return;
  const codes = ["AKL", "WLG", "PMR", "CHC", "SYD", "MEL", "BNE", "PER", "LAX", "SFO", "SAN", "BUR", "DEN", "DFW", "JFK", "ATL", "LHR", "MAN", "AMS", "SEA", "LAS", "WSI"];
  $("fa-airport").innerHTML = codes.map((c) => `<option>${c}</option>`).join("");
  try { const last = localStorage.getItem("r24-last-airport"); if (last) $("fa-airport").value = last.toUpperCase(); } catch {}
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  $("fa-when").value = d.toISOString().slice(0, 16);
  $("fa-save").onclick = async () => {
    const when = $("fa-when").value ? new Date($("fa-when").value).toISOString() : "";
    const r = await api("/api/hangar/manual", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      airport: $("fa-airport").value, reg: $("fa-reg").value, type: $("fa-type").value, callsign: $("fa-cs").value, t: when, military: $("fa-mil").checked }) });
    if (r.ok) { toast("✈ Added to your hangar."); $("fa-reg").value = $("fa-type").value = $("fa-cs").value = ""; render(); }
    else toast(r.data.error || "Couldn't add it.", true);
  };
}

// ---------- start ----------
(async () => {
  if (await finishGoogle()) return;
  const me = await api("/api/auth/me");
  if (!me.data.user) return setupSignin();
  await collectFromLink();
  await render();
  renderMyShorts();
})();

// ---------- "Send me news": opt-in only, off by default ----------
function renderNews(h) {
  const box = $("news-on"); if (!box) return;
  box.checked = !!h.user.news;
  if (box.dataset.wired) return; box.dataset.wired = "1";
  box.addEventListener("change", async () => {
    const r = await api("/api/hangar/news", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ on: box.checked }) });
    if (r.ok) toast(r.data.news ? "📬 You'll get our news. Untick any time." : "No news emails. You can tick it again any time.");
    else { box.checked = !box.checked; toast(r.data.error || "Couldn't save that. Try again.", true); }
  });
}
