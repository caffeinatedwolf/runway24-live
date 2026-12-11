// runway24.live/plus: live prices, Founding places left, and checkout buttons.
(() => {
  const $ = (id) => document.getElementById(id);
  let st = null;
  const money = (n) => (n == null ? "" : `$${Number.isInteger(n) ? n : n.toFixed(2)}`);
  const msg = (t, err) => { const m = $("p-msg"); m.hidden = !t; m.textContent = t || ""; m.classList.toggle("err", !!err); };

  async function load() {
    try { st = await (await fetch("/api/plus/status", { credentials: "same-origin" })).json(); } catch { return; }
    if (st.prices) {
      if (st.prices.monthly != null) $("pr-m").textContent = money(st.prices.monthly);
      if (st.prices.yearly != null) { $("pr-y").textContent = money(st.prices.yearly); $("trial-y").textContent = `${st.me?.trialUsed ? "" : "7 days free, then yearly. "}About ${money(Math.round((st.prices.yearly / 12) * 100) / 100)} a month.`; }
      if (st.prices.founding != null) $("pr-f").textContent = money(st.prices.founding);
    }
    $("f-left").textContent = st.founding.left;
    if (st.me?.trialUsed) {
      $("trial-m").textContent = "Billed monthly. Cancel any time.";
      document.querySelectorAll('[data-plan="monthly"],[data-plan="yearly"]').forEach((b) => (b.textContent = "Get Plus"));
    }
    const fb = document.querySelector('[data-plan="founding"]');
    if (!st.founding.left) { fb.disabled = true; fb.textContent = "All 100 places have gone"; }
    if (st.me?.signedIn) $("me-btn").textContent = "My Hangar";
    const p = st.me?.plus;
    if (p?.active) {
      $("p-note").textContent = p.kind === "founding" ? `You're Founding Spotter #${p.founding}. Plus is yours for life. Thank you!` : p.kind === "gift" && p.until ? `Plus is our gift to you until ${new Date(p.until).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" })}. Thank you for helping make Runway 24 Live better!` : "You have Plus. Thank you for supporting Runway 24 Live!";
      if (p.kind === "founding") document.querySelectorAll("[data-plan]").forEach((b) => (b.disabled = true));
    } else if (!st.canBuy) {
      $("p-note").textContent = "Plus opens on 15 December. Everything on the free site is yours to use now.";
      document.querySelectorAll("[data-plan]").forEach((b) => { b.disabled = true; });
    }
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-plan]");
    if (!b || b.disabled) return;
    if (!st?.me?.signedIn) { location.href = "/hangar.html?then=plus"; return; }
    b.disabled = true; const label = b.textContent; b.textContent = "Opening secure checkout…"; msg("");
    try {
      const r = await fetch("/api/plus/checkout", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: b.dataset.plan }) });
      const d = await r.json();
      if (d.url) { window.r24t?.("feature", "plus-" + b.dataset.plan); location.href = d.url; return; }
      msg(d.error || "Couldn't open checkout. Please try again.", true);
    } catch { msg("Couldn't open checkout. Please try again.", true); }
    b.disabled = false; b.textContent = label;
  });
  load();
})();
