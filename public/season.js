/* Wrapped season: 15 December to 15 January, New Zealand time (shared by every page). */
(() => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", year: "numeric", month: "numeric", day: "numeric" })
    .formatToParts(new Date()).reduce((o, p) => ((o[p.type] = Number(p.value)), o), {});
  const { year: y, month: m, day: d } = parts;
  const open = (m === 12 && d >= 15) || (m === 1 && d <= 15);
  const edition = m === 1 ? y - 1 : y; // the year being wrapped (or about to be)
  const preview = /[?&]preview\b/.test(location.search);
  window.R24 = Object.assign(window.R24 || {}, {
    wrapped: { open, edition, preview, show: open || preview },
  });
  // header links only appear in season
  document.addEventListener("DOMContentLoaded", () => {
    if (!(open || preview)) for (const a of document.querySelectorAll(".wrapped-link, .nav-link.wrapped-only")) a.hidden = true;
  });
})();
