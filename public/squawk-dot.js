/* "Today's Squawk": a small pulsing dot on every Squawk link until you've played today's quiz.
   Squawk days start at midnight NZ time; what you've played is kept in this browser (r24-quiz). */
(() => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  let played = false;
  try { played = !!JSON.parse(localStorage.getItem("r24-quiz") || "{}")[today]; } catch {}
  if (played) return;
  const css = document.createElement("style");
  css.textContent = `a.sq-due{position:relative}
a.sq-due::after{content:"";position:absolute;top:-4px;right:-4px;width:10px;height:10px;border-radius:50%;background:#ff4f6d;box-shadow:0 0 0 2px #010c24;animation:sqpulse 1.8s ease-out infinite}
@keyframes sqpulse{0%{box-shadow:0 0 0 2px #010c24,0 0 0 2px rgba(255,79,109,.7)}100%{box-shadow:0 0 0 2px #010c24,0 0 0 10px rgba(255,79,109,0)}}
@media (prefers-reduced-motion: reduce){a.sq-due::after{animation:none}}`;
  document.head.appendChild(css);
  const mark = () => document.querySelectorAll('a[href="/squawk"], a[href="/quiz"]').forEach((a) => {
    if (a.classList.contains("sq-due")) return;
    a.classList.add("sq-due");
    a.title = (a.title ? a.title + " – " : "") + "today's Squawk is waiting";
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mark); else mark();
})();
