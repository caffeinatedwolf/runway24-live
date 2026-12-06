/* Signed in? Then the Sign in / My Hangar button shows your pilot rank: "Captain Dave", "★ Captain Dave" for
   Founding Spotters, a PLUS tag for Plus members, and "★ Founder Dave" for the founder. Read from this browser
   (My Hangar saves it when it loads), so it costs no request. Forgotten after 30 days or on sign out. */
(() => {
  let me;
  try { me = JSON.parse(localStorage.getItem("r24-me") || "null"); } catch {}
  if (!me || !me.name || Date.now() - (me.at || 0) > 30 * 86400000) return;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // the rank word hides on narrow phones (home page header), leaving "★ Dave" or "Dave PLUS"
  const label = me.founder ? `★ <span class="me-rank">Founder </span>${esc(me.name)}` : `${me.founding ? "★ " : ""}<span class="me-rank">${esc(me.rank || "Cadet")} </span>${esc(me.name)}${me.plus && !me.founding ? ' <i class="me-plus">PLUS</i>' : ""}`;
  for (const el of document.querySelectorAll("[data-me]")) {
    el.innerHTML = label;
    el.classList.add("me-in");
    if (me.founder || me.founding) el.classList.add("me-gold");
    el.title = "My Hangar";
  }
})();
