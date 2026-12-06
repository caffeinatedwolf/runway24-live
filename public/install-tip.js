/* "Add Runway 24 to your phone": a small tip on phones only, with the steps for iPhone or Android.
   Hidden once it's added (opened from the home screen) or after "Got it" (remembered in this browser). */
(() => {
  const el = document.getElementById("install-tip");
  if (!el) return;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone;
  let done = false;
  try { done = localStorage.getItem("r24-install-tip") === "done"; } catch {}
  if ((!ios && !android) || standalone || done) return;
  const steps = ios
    ? "In <b>Safari</b>, tap <b>Share</b> (the square with the arrow), then <b>Add to Home Screen</b> → <b>Add</b>."
    : "In <b>Chrome</b>, tap the <b>⋮</b> menu, then <b>Add to Home screen</b> (or <b>Install app</b>) → <b>Add</b>.";
  el.innerHTML = `<div class="it-text"><b>Add Runway 24 to your phone</b><span>${steps} It opens like an app, straight to the live map.</span></div><button type="button" class="it-close">Got it</button>`;
  el.hidden = false;
  el.querySelector(".it-close").onclick = () => { el.hidden = true; try { localStorage.setItem("r24-install-tip", "done"); } catch {} window.r24t?.("feature", "install-tip-close"); };
  window.r24t?.("feature", ios ? "install-tip-ios" : "install-tip-android");
})();
