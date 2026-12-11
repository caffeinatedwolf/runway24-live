// runway24.live private dashboard (only accounts in ADMIN_EMAILS can load the numbers)
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nf = new Intl.NumberFormat("en-NZ");
const num = (n) => nf.format(Math.round(n || 0));
let regionName = (c) => c;
try { const dn = new Intl.DisplayNames(["en"], { type: "region" }); regionName = (c) => (c && c.length === 2 ? dn.of(c) : c) || c; } catch {}
const flag = (c) => (c && c.length === 2 ? String.fromCodePoint(...[...c.toUpperCase()].map((x) => 127397 + x.charCodeAt(0))) : "🌐");
const typeName = (t) => (window.R24?.typeName?.(t) || t);
const FEATURE_NAMES = { replay: "24-hour replay", live: "Live view", sawit: "“I saw it” (My Hangar)", alerts: "Alert sign-up", then: "Then & Now", board: "Airport board", share: "Shared a flight", filters: "Filters", quiz: "Squawk played", myshort: "Your own Short", tip: "Tip button", youtube: "Clicked to YouTube", instagram: "Clicked to Instagram", vote: "Voted for an airport" };
const PAGE_NAMES = { home: "Home", live: "Live map", hangar: "My Hangar", squawk: "Squawk quiz", compare: "Compare", aircraft: "Aircraft DNA", wrapped: "Wrapped", other: "Other" };
let days = 30;

function bars(rows, { label = (r) => esc(r[0]), color = "var(--acc)", max = 10 } = {}) {
  rows = (rows || []).slice(0, max);
  if (!rows.length) return `<p class="empty">Nothing yet. Numbers appear as visits come in.</p>`;
  const top = Math.max(...rows.map((r) => r[1]));
  return `<div class="bars">${rows.map((r) => `<div class="bar"><span class="lab">${label(r)}</span><span class="track"><i style="width:${(r[1] / top) * 100}%;background:${color}"></i></span><span class="n">${num(r[1])}</span></div>`).join("")}</div>`;
}
function lineChart(series, keys, colors, W = 760) {
  const H = 220, P = 30;
  const max = Math.max(4, ...series.flatMap((d) => keys.map((k) => d[k] || 0)));
  const x = (i) => P + (i * (W - P - 8)) / Math.max(1, series.length - 1);
  const y = (v) => H - 22 - (v / max) * (H - 40);
  const grid = [0, 0.5, 1].map((f) => `<line x1="${P}" x2="${W - 8}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#17294a"/><text x="${P - 6}" y="${y(max * f) + 4}" fill="#8a9bb5" font-size="11" text-anchor="end">${num(max * f)}</text>`).join("");
  const lines = keys.map((k, j) => {
    const pts = series.map((d, i) => `${x(i)},${y(d[k] || 0)}`).join(" ");
    const area = j === 0 ? `<polygon points="${P},${y(0)} ${pts} ${x(series.length - 1)},${y(0)}" fill="${colors[j]}" opacity=".12"/>` : "";
    return `${area}<polyline points="${pts}" fill="none" stroke="${colors[j]}" stroke-width="2.5" stroke-linejoin="round"/>`;
  }).join("");
  const step = Math.ceil(series.length / 6);
  const labels = series.map((d, i) => (i % step === 0 || i === series.length - 1)
    ? `<text x="${x(i)}" y="${H - 4}" fill="#8a9bb5" font-size="11" text-anchor="${i === series.length - 1 ? "end" : i === 0 ? "start" : "middle"}">${new Date(d.day + "T12:00:00Z").toLocaleDateString("en-NZ", { day: "numeric", month: "short" })}</text>` : "").join("");
  return `<svg viewBox="0 0 ${W} ${H}">${grid}${lines}${labels}</svg>`;
}
function kpi(label, value, sub, trend) {
  const cls = trend == null ? "" : trend >= 0 ? "up" : "down";
  const t = trend == null ? (sub || "") : `${trend >= 0 ? "▲" : "▼"} ${Math.abs(trend)}% vs previous ${days} days`;
  return `<div class="kpi"><span>${label}</span><b>${value}</b><small class="${cls}">${esc(t)}</small></div>`;
}

const SOURCES = { SHORTS: "Shorts feed", YT_SEARCH: "YouTube search", SUBSCRIBER: "Subscribers", EXT_URL: "Other websites", YT_CHANNEL: "Channel page", RELATED_VIDEO: "Suggested videos", NO_LINK_OTHER: "Direct / unknown", PLAYLIST: "Playlists", NOTIFICATION: "Notifications", YT_OTHER_PAGE: "Other YouTube pages" };
function youtubeSection(y) {
  if (!y) return `<div class="card"><p class="empty">YouTube numbers appear here once the read-only YouTube connection is set up (they update every morning).</p></div>`;
  const L = y.last28, mins = (m) => (m >= 120 ? `${num(m / 60)} h` : `${num(m)} min`);
  return `<div class="kpis">
      ${kpi("Subscribers", num(y.channel.subscribers), `+${num(L.subsGained - L.subsLost)} in 28 days`)}
      ${kpi("Views (28 days)", num(L.views), `${num(y.channel.views)} all time`)}
      ${kpi("Watch time (28 days)", mins(L.minutes), `avg ${Math.round(L.avgViewSecs)}s a view`)}
      ${kpi("Likes · shares", `${num(L.likes)} · ${num(L.shares)}`, "28 days")}
      ${kpi("Videos", num(y.channel.videos), "on the channel")}
    </div>
    <div class="grid" style="margin-top:12px">
      <div class="card c8 chart"><h3>Views per day <small>${esc(y.period.start)} to ${esc(y.period.end)}</small></h3>${y.daily.length ? lineChart(y.daily, ["views"], ["#ff4f4f"]) : `<p class="empty">No views yet.</p>`}</div>
      <div class="card c4"><h3>Viewers' countries</h3>${bars(y.countries, { label: (r) => `${flag(r[0])} ${esc(regionName(r[0]))}`, color: "#ff4f4f" })}</div>
      <div class="card c4"><h3>Top Shorts <small>28 days</small></h3>${bars(y.top.map((t) => [t.title, t.views, t.id]), { label: (r) => `<a href="https://youtube.com/shorts/${esc(r[2])}" target="_blank" rel="noopener" style="color:inherit">${esc(r[0])}</a>`, color: "#ff4f4f", max: 8 })}</div>
      <div class="card c4"><h3>How viewers find us</h3>${bars(y.sources, { label: (r) => esc(SOURCES[r[0]] || r[0].replace(/_/g, " ").toLowerCase()), color: "#ff4f4f" })}</div>
      <div class="card c4"><h3>Viewer ages <small>% of views</small></h3>${bars(y.ages.map((a) => [a[0], Math.round(a[1] * 10) / 10]), { color: "#ff4f4f" })}</div>
    </div>
    <p class="note">YouTube's figures lag by about two days. Updated ${new Date(y.at).toLocaleString("en-NZ", { weekday: "short", hour: "numeric", minute: "2-digit" })}.</p>`;
}

function moneySection(s) {
  const m = s.money;
  if (!m) return `<div class="card"><p class="empty">${s.moneyReady ? "Couldn't reach Stripe just now. Try refreshing." : "Tips and Plus payments appear here once the read-only Stripe key is added to Netlify (STRIPE_READ_KEY)."}</p></div>`;
  const $$ = (n) => `$${(n || 0).toLocaleString("en-NZ", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  const KIND = { tip: "Tip", founding: "Founding Spotter", plus: "Plus subscription" };
  return `<div class="kpis">
      ${kpi(`Money in (${m.currency})`, $$(m.total), `${num(m.payers)} payments in ${days} days`)}
      ${kpi("Tips", num(m.tips.n), `${$$(m.tips.sum)} in ${days} days`)}
      ${kpi("Plus subscribers", num(m.subs.active), `${m.subs.monthly} monthly · ${m.subs.yearly} yearly`)}
      ${kpi("On free trial", num(m.subs.trialing), m.subs.cancelled ? `${m.subs.cancelled} cancelled in ${days} days` : "no cancellations")}
      ${kpi("Monthly recurring", $$(m.subs.mrr), `about ${$$(m.subs.mrr * 12)} a year`)}
      ${kpi("Founding Spotters", `${num(m.founding.allTime)} / 100`, `${100 - m.founding.allTime} spots left`)}
    </div>
    <div class="grid" style="margin-top:12px">
      <div class="card c6"><h3>Recent payments</h3>${m.recent.length ? `<div class="bars">${m.recent.map((r) => `<div class="bar" style="grid-template-columns:1fr auto auto"><span class="lab">${esc(KIND[r.kind] || r.kind)}${r.email ? ` <small>${esc(r.email)}</small>` : ""} <small>${new Date(r.at).toLocaleString("en-NZ", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${r.country ? ` · ${flag(r.country)}` : ""}</small></span><span></span><span class="n">${$$(r.amount)}</span></div>`).join("")}</div>` : `<p class="empty">No payments yet in this period.</p>`}</div>
      <div class="card c6"><h3>By kind <small>${days} days</small></h3>${bars([["Tips", m.tips.sum], ["Founding Spotter", m.founding.sum], ["Plus (new subscriptions)", m.plusNew.sum]].filter((r) => r[1] > 0), { color: "var(--gold)" }).replace(/<span class="n">([\d,]+)<\/span>/g, (_, v) => `<span class="n">$${v}</span>`)}</div>
    </div>`;
}

// ---- Members: who has signed up, their plan, trial and renewal ----
const M_LABEL = { trial: "Free trial", paying: "Paying", founding: "Founding", comp: "Comp", past_due: "Payment failed", cancelled: "Cancelled", free: "Free" };
let mFilter = "all";
const d8 = (iso) => (iso ? new Date(iso).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "2-digit" }) : "");
function membersSection(list) {
  const count = (k) => list.filter((m) => m.status === k).length;
  const chips = [["all", "All", list.length], ["trial", "Free trial", count("trial")], ["paying", "Paying", count("paying")], ["founding", "Founding", count("founding")],
    ["past_due", "Payment failed", count("past_due")], ["cancelled", "Cancelled", count("cancelled")], ["comp", "Comp", count("comp")], ["free", "Free", count("free")]]
    .filter((c) => c[0] === "all" || c[2]);
  const rows = list.filter((m) => mFilter === "all" || m.status === mFilter);
  return `<div class="card c12">
    <div class="m-top"><div class="m-chips">${chips.map((c) => `<button class="m-chip${mFilter === c[0] ? " on" : ""}" data-f="${c[0]}">${c[1]} <b>${c[2]}</b></button>`).join("")}</div>
      <span class="m-gift-box"><input id="m-gift-email" type="email" placeholder="email for a year of Plus" aria-label="Email to gift a year of Plus"><button class="m-csv" id="m-gift">🎁 Gift a year of Plus</button></span>
      <button class="m-csv" id="m-csv">Download CSV</button></div>
    ${rows.length ? `<div class="m-wrap"><table class="m-table"><thead><tr><th>Member</th><th>Status</th><th>Plan</th><th>Joined</th><th>Trial ends</th><th>Renews / ends</th><th>Last seen</th><th>Sightings</th></tr></thead><tbody>
      ${rows.map((m) => `<tr><td><b>${esc(m.name || m.email.split("@")[0])}</b>${m.callsign ? ` <span class="m-cs">${esc(m.callsign)} <button class="m-cs-reset" data-email="${esc(m.email)}" title="Reset this callsign">✕</button></span>` : ""}<small>${esc(m.email)} · ${esc(m.via)}</small></td>
        <td><span class="m-st ${m.status}">${M_LABEL[m.status] || m.status}</span></td><td>${esc(m.plan || "—")}</td><td>${d8(m.joined)}</td>
        <td>${d8(m.trialEnds) || "—"}</td><td>${m.ends ? `ends ${d8(m.ends)}` : d8(m.renews) || "—"}</td><td>${d8(m.lastLogin) || "—"}</td><td>${m.sightings}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="empty">Nobody here yet.</p>`}
  </div>`;
}
function wireMembers(list) {
  document.querySelectorAll(".m-chip").forEach((b) => (b.onclick = () => { mFilter = b.dataset.f; $("members").innerHTML = membersSection(list); wireMembers(list); }));
  document.querySelectorAll(".m-cs-reset").forEach((b) => (b.onclick = async () => {
    if (!confirm(`Reset the callsign for ${b.dataset.email}? They can pick a new one.`)) return;
    const r = await fetch("/api/admin/stats", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reset-callsign", email: b.dataset.email }) });
    if (r.ok) { const m = list.find((x) => x.email === b.dataset.email); if (m) m.callsign = null; $("members").innerHTML = membersSection(list); wireMembers(list); }
  }));
  const gift = $("m-gift");
  if (gift) gift.onclick = async () => {
    const email = ($("m-gift-email").value || "").trim();
    if (!email) return alert("Type their email first.");
    if (!confirm(`Give ${email} Runway 24 Plus free for 12 months?`)) return;
    const r = await fetch("/api/admin/stats", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "gift-plus", email, months: 12 }) });
    const j = await r.json().catch(() => ({}));
    alert(j.ok ? `Done: ${email} has Plus until ${new Date(j.until).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" })}.` : (j.note || j.error || "That didn't work."));
    if (j.ok) location.reload();
  };
  const csv = $("m-csv");
  if (csv) csv.onclick = () => {
    const cols = ["email", "name", "callsign", "via", "status", "plan", "joined", "trialEnds", "renews", "ends", "lastLogin", "sightings"];
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const text = [cols.join(","), ...list.map((m) => cols.map((c) => q(m[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = `runway24-members-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
}

// ---- Social posts: the Facebook group post for any airport, ready to copy ----
let postAp = "LHR";
function postsSection(count) {
  const codes = Object.keys(window.R24_POSTS || {});
  if (!codes.length) return "";
  return `<div class="card c12">
    <div class="m-top"><label class="p-pick">Airport <select id="p-ap">${codes.map((c) => `<option value="${c}"${c === postAp ? " selected" : ""}>${esc(window.R24_POSTS[c].name)} (${c})</option>`).join("")}</select></label>
      <button class="m-csv p-copy" id="p-copy">Copy post</button></div>
    <textarea class="p-text" id="p-text" readonly rows="24">${esc(window.R24_POST(postAp, null, count))}</textarea>
    <p class="note">Check each group's rules on self-promotion before posting. The wording lives in admin-posts.js.</p>
  </div>`;
}
function wirePosts(count) {
  const sel = $("p-ap"); if (!sel) return;
  sel.onchange = () => { postAp = sel.value; $("p-text").value = window.R24_POST(postAp, null, count); };
  $("p-copy").onclick = async () => {
    const t = $("p-text").value;
    try { await navigator.clipboard.writeText(t); } catch { $("p-text").select(); document.execCommand("copy"); }
    $("p-copy").textContent = "Copied ✓"; setTimeout(() => ($("p-copy").textContent = "Copy post"), 1800);
  };
}

function render(s) {
  const h = s.headline;
  $("updated").textContent = `Updated ${new Date(s.generated).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit" })}`;
  $("app").innerHTML = `
    <div class="kpis">
      ${kpi("Visits", num(h.visits), null, h.visitsTrend)}
      ${kpi("New visitors", num(h.newVisitors), `${h.visits ? Math.round((h.newVisitors / h.visits) * 100) : 0}% of visits`)}
      ${kpi("Returning visitors", num(h.visits - h.newVisitors), "came back at least once")}
      ${kpi("Avg time on a page", `${Math.floor(h.avgSecs / 60)}m ${String(Math.round(h.avgSecs % 60)).padStart(2, "0")}s`, "while it's on screen")}
      ${kpi("Countries", num(s.countries.length), "visitors came from")}
      ${kpi("Members", num(h.members), `+${num(h.newMembers)} in ${days} days`)}
      ${kpi("Plus members", num(h.plus), h.founding ? `${h.founding} Founding Spotters` : "Stripe not switched on yet")}
      ${kpi("Alert subscribers", num(h.alertSubs), `${num(h.alertSubsConfirmed)} confirmed`)}
      ${kpi("Squawk players", num(h.squawkPlayers), `signed-in, ${days} days`)}
      ${kpi("Sightings logged", num(h.sightings), `${days} days`)}
      ${kpi("Planes tapped", num(h.taps), "on the live map")}
      ${kpi("Your own Shorts", num(h.shorts), `${days} days`)}
    </div>

    <h2>Money</h2>
    ${moneySection(s)}

    <h2>Social posts <small style="text-transform:none;letter-spacing:0">Facebook group intro, per airport</small></h2>
    <div class="grid">${postsSection(s.airportCount)}</div>

    <h2>Members <small style="text-transform:none;letter-spacing:0">who has signed up · private to you</small></h2>
    <div class="grid" id="members">${membersSection(s.members || [])}</div>

    <h2>Traffic</h2>
    <div class="grid">
      <div class="card c8 chart"><h3>Visits per day <small>last ${days} days</small></h3>${lineChart(s.daily, ["visits", "newVisitors"], ["#00e5f5", "#f2c94c"])}
        <div class="legend"><span><i style="background:#00e5f5"></i>Visits</span><span><i style="background:#f2c94c"></i>New visitors</span></div></div>
      <div class="card c4"><h3>Where visitors come from <small>referrers</small></h3>${bars(s.referrers, { color: "var(--gold)", max: 9 })}</div>
      <div class="card c4"><h3>Countries</h3>${bars(s.countries, { label: (r) => `${flag(r[0])} ${esc(regionName(r[0]))}`, max: 10 })}</div>
      <div class="card c4"><h3>Devices</h3>${bars(s.devices, { label: (r) => esc(r[0][0].toUpperCase() + r[0].slice(1)), color: "var(--violet)" })}
        <h3 style="margin-top:20px">Pages <small>visits · avg time</small></h3>${bars(s.pages.map((p) => [p[0], p[1], p[2]]), { label: (r) => `${esc(PAGE_NAMES[r[0]] || r[0])} <small>${Math.round(r[2] / 60)}m ${Math.round(r[2] % 60)}s</small>`, color: "var(--violet)" })}</div>
      <div class="card c4"><h3>When people visit <small>their local time</small></h3>
        <div class="hours">${(() => { const m = Math.max(1, ...s.hours); return s.hours.map((v, i) => `<i title="${i}:00 · ${v} visits" style="height:${(v / m) * 100}%"></i>`).join(""); })()}</div>
        <div class="hours-x"><span>midnight</span><span>6am</span><span>noon</span><span>6pm</span></div>
        <h3 style="margin-top:20px">Time zones <small>top</small></h3>${bars(s.timezones, { label: (r) => esc(r[0].replace(/_/g, " ")), color: "var(--violet)", max: 6 })}</div>
    </div>

    <h2>What people watch</h2>
    <div class="grid">
      <div class="card c4"><h3>Airports watched <small>live map</small></h3>${bars(s.airports, { max: 12 })}</div>
      <div class="card c4"><h3>Aircraft types tapped</h3>${bars(s.types, { label: (r) => `${esc(typeName(r[0]))} <small>${esc(r[0])}</small>`, color: "var(--dep)", max: 12 })}</div>
      <div class="card c4"><h3>Features used</h3>${bars(s.features, { label: (r) => esc(FEATURE_NAMES[r[0]] || r[0]), color: "var(--arr)", max: 12 })}</div>
      <div class="card c4"><h3>Sightings by airport <small>My Hangar</small></h3>${bars(s.sightingsByAirport, { color: "var(--arr)" })}</div>
      <div class="card c4"><h3>Alert subscribers by airport</h3>${bars(s.alertsByAirport, { color: "var(--pink)" })}</div>
      <div class="card c4"><h3>Next-airport votes <small>all time</small></h3>${bars(s.votes, { label: (r) => esc(r[0][0] + r[0].slice(1).toLowerCase()), color: "var(--pink)" })}</div>
      <div class="card c12 chart"><h3>Members <small>new sign-ups per day</small></h3>${lineChart(s.daily, ["members"], ["#3ddc84"], 1500)}</div>
    </div>

    <h2>YouTube <small style="text-transform:none;letter-spacing:0">@runway24live</small></h2>
    ${youtubeSection(s.youtube)}

    <h2>Sponsor sheet</h2>
    <div class="sponsor">
      <header><div><b>Runway 24 Live · audience</b><br><small>${days} days to ${new Date(s.generated).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" })}</small></div><img src="/logo.png" alt="" height="34"></header>
      <div class="big">
        <div><b>${num(h.visits)}</b><span>visits</span></div>
        <div><b>${num(s.countries.length)}</b><span>countries</span></div>
        <div><b>${Math.floor(h.avgSecs / 60)}m ${String(Math.round(h.avgSecs % 60)).padStart(2, "0")}s</b><span>average time on a page</span></div>
        <div><b>${num(h.members + h.alertSubsConfirmed)}</b><span>members and email subscribers</span></div>
        <div><b>${num(s.airportCount)}</b><span>airports live, 24/7</span></div>
        <div><b>${num(h.taps)}</b><span>aircraft looked up</span></div>
        ${s.youtube ? `<div><b>${num(s.youtube.channel.subscribers)}</b><span>YouTube subscribers</span></div><div><b>${num(s.youtube.last28.views)}</b><span>YouTube views (28 days)</span></div>` : ""}
      </div>
      <p>Top markets: ${s.countries.slice(0, 4).map((c) => `${flag(c[0])} ${esc(regionName(c[0]))}`).join(" · ") || "—"}. Most-watched airports: ${s.airports.slice(0, 4).map((a) => esc(a[0])).join(", ") || "—"}.
      Plus a daily YouTube Short and Instagram Reel. All figures are anonymous totals; no personal details are shared.</p>
    </div>
    <p class="note">Visits are counted anonymously (no cookies, no IP addresses). "New visitor" means the first visit on that browser. Counting started on 5 December 2026.</p>`;
  wireMembers(s.members || []);
  wirePosts(s.airportCount);
}

async function load() {
  $("refresh").classList.add("busy"); $("refresh").textContent = "↻ Refreshing…";
  try { await loadInner(); } finally { $("refresh").classList.remove("busy"); $("refresh").textContent = "↻ Refresh"; }
}
async function loadInner() {
  document.querySelectorAll("#range button").forEach((b) => b.classList.toggle("on", Number(b.dataset.d) === days));
  if (window.R24_DEMO) return render(window.R24_DEMO);
  const r = await fetch(`/api/admin/stats?days=${days}`, { credentials: "same-origin" });
  if (r.status === 401 || r.status === 403) {
    $("app").innerHTML = `<p class="msg">This page is private. <a href="/hangar.html">Sign in</a> with the dashboard account.</p>`;
    return;
  }
  if (!r.ok) { $("app").innerHTML = `<p class="msg">Couldn't load the numbers. Try refreshing.</p>`; return; }
  render(await r.json());
}
$("refresh").addEventListener("click", () => load());
// also refresh by itself every 5 minutes while the tab is open and visible
setInterval(() => { if (document.visibilityState === "visible") load(); }, 5 * 60 * 1000);
$("range").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { days = Number(b.dataset.d); load(); } });
load();
