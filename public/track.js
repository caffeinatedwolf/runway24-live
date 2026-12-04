// Anonymous visit counter for runway24.live.
// One small report per page visit, sent when the page is hidden or closed: which page, how long it was
// on screen, which airports were watched, which aircraft types were tapped and which features were used.
// No cookies, no personal details, no third parties. Only "first visit on this browser" is remembered
// (localStorage), so we can count new and returning visitors without identifying anyone.
(() => {
  if (navigator.webdriver || /bot|crawl|spider|headless|preview/i.test(navigator.userAgent)) return;
  const path = location.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  const page = path === "/" || path === "/index" ? "home"
    : /^\/(live|hangar|compare|wrapped|admin)$/.test(path) ? path.slice(1)
    : /^\/(quiz|squawk)$/.test(path) ? "squawk"
    : path.startsWith("/aircraft") ? "aircraft"
    : /^\/[a-z]{3}$/.test(path) ? "live" : "other";
  if (page === "admin") return;
  const ev = { airports: new Set(), types: [], taps: 0, features: new Set() };
  let isNew = false;
  try { if (!localStorage.getItem("r24v")) { isNew = true; localStorage.setItem("r24v", new Date().toISOString().slice(0, 10)); } } catch {}
  let ref = null;
  try {
    const u = new URLSearchParams(location.search).get("utm_source");
    if (u) ref = u.slice(0, 40);
    else if (document.referrer) { const h = new URL(document.referrer).hostname.replace(/^www\./, ""); if (h && h !== location.hostname) ref = h; }
  } catch {}
  const w = Math.min(screen.width, screen.height);
  const device = w < 600 ? "phone" : w < 1000 ? "tablet" : "desktop";
  let shownMs = 0, shownAt = document.visibilityState === "visible" ? Date.now() : null, sent = 0;

  // pages call this: r24t("airport", "AKL"), r24t("tap", "B789"), r24t("feature", "replay")
  window.r24t = (kind, v) => {
    if (kind === "airport" && v) ev.airports.add(String(v).toUpperCase().slice(0, 4));
    else if (kind === "tap") { ev.taps++; if (v && ev.types.length < 40) ev.types.push(String(v).toUpperCase().slice(0, 5)); }
    else if (kind === "feature" && v) ev.features.add(String(v).slice(0, 24));
  };
  // clicks worth counting anywhere on the site
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a, button");
    if (!a) return;
    const href = a.getAttribute("href") || "";
    if (href.includes("buy.stripe.com")) window.r24t("feature", "tip");
    else if (a.id === "saw-it") window.r24t("feature", "sawit");
    else if (a.id === "ms-go") window.r24t("feature", "myshort");
    else if (/youtube\.com|youtu\.be/.test(href)) window.r24t("feature", "youtube");
    else if (/instagram\.com/.test(href)) window.r24t("feature", "instagram");
  }, true);
  document.addEventListener("submit", (e) => {
    const id = e.target?.id || "";
    if (/alert/i.test(id)) window.r24t("feature", "alerts");
    else if (/vote/i.test(id)) window.r24t("feature", "vote");
  }, true);
  if (page === "squawk") window.r24t("feature", "quiz");
  const m = /^\/([a-z]{3})$/.exec(path); if (m) window.r24t("airport", m[1]);

  function send() {
    if (shownAt != null) { shownMs += Date.now() - shownAt; shownAt = null; }
    if (sent && !ev.taps && !ev.airports.size && !ev.features.size) return;
    if (sent >= 5) return;
    const body = JSON.stringify({
      page, cont: sent > 0, isNew: sent ? null : isNew, ref: sent ? null : ref, device,
      tz: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } })(),
      hour: new Date().getHours(), secs: Math.round(shownMs / 1000),
      airports: [...ev.airports], types: ev.types, taps: ev.taps, features: [...ev.features],
    });
    try { navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" })); } catch {}
    sent++; shownMs = 0;
    ev.airports.clear(); ev.types = []; ev.taps = 0; ev.features.clear();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") send(); else shownAt = Date.now();
  });
  addEventListener("pagehide", send);
})();
