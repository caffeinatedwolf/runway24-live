// Space Station badge tapped while signed out: the sighting is kept on this device for 2 hours and
// claimed here once the person is signed in. The server checks a visible pass was happening at that time.
(async () => {
  let c = null;
  try { c = JSON.parse(localStorage.getItem("r24-iss-claim") || "null"); } catch {}
  if (!c || !c.airport || !c.at) return;
  if (Date.now() - c.at > 2 * 3600e3) { try { localStorage.removeItem("r24-iss-claim"); } catch {} return; }
  try {
    const r = await fetch("/api/hangar/iss", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ airport: c.airport, at: c.at }) });
    if (r.status === 401) return; // not signed in yet: try again on the next page
    try { localStorage.removeItem("r24-iss-claim"); } catch {}
    if (r.ok && location.pathname.startsWith("/hangar")) location.reload();
  } catch {}
})();
