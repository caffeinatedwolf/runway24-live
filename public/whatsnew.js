// A one-time "What's new" card at the top of the live map and My Hangar. Bump NEW_ID when there's something new.
(() => {
  const NEW_ID = "2026-12-09b", KEY = "r24-whatsnew";
  let seen = null;
  try { seen = localStorage.getItem(KEY); } catch {}
  if (seen === NEW_ID) return;
  const box = document.createElement("aside");
  box.className = "whatsnew"; box.setAttribute("role", "status");
  box.innerHTML = `<b>New:</b> 🛰 a Space Station spotter badge, 🗣 Call-outs in a Kiwi voice, 📻 Live ATC, <a href="/overhead">What flew over me?</a> and best light at spotting spots. <a class="wn-more" href="/new">See what's new →</a><button type="button" class="wn-x" aria-label="Close">×</button>`;
  const close = () => { box.remove(); try { localStorage.setItem(KEY, NEW_ID); } catch {} };
  box.querySelector(".wn-x").addEventListener("click", close);
  box.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => { try { localStorage.setItem(KEY, NEW_ID); } catch {} }));
  const main = document.querySelector("main");
  if (main) main.parentNode.insertBefore(box, main);
})();
