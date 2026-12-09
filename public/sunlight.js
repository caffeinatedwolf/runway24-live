// Photo light at spotting spots (#78). Where the sun is, and when it's behind you as you look at the runway.
// Sun position from the standard astronomical formulas (as used by SunCalc): no data, no network.
(() => {
  const rad = Math.PI / 180, dayMs = 864e5, J1970 = 2440588, J2000 = 2451545, e = rad * 23.4397;
  const toDays = (d) => d.valueOf() / dayMs - 0.5 + J1970 - J2000;
  function sun(date, lat, lon) {
    const d = toDays(date), M = rad * (357.5291 + 0.98560028 * d);
    const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const L = M + C + rad * 102.9372 + Math.PI;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
    const lw = rad * -lon, phi = rad * lat, H = rad * (280.16 + 360.9856235 * d) - lw - ra;
    const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)); // from south, west positive
    return { el: el / rad, az: ((az / rad) + 180 + 360) % 360 }; // compass bearing
  }
  function bearing(lat1, lon1, lat2, lon2) {
    const y = Math.sin((lon2 - lon1) * rad) * Math.cos(lat2 * rad);
    const x = Math.cos(lat1 * rad) * Math.sin(lat2 * rad) - Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos((lon2 - lon1) * rad);
    return (Math.atan2(y, x) / rad + 360) % 360;
  }
  const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  // good light: sun up (5° or more) and within 75° of straight behind you as you face the runway
  function rate(s, look) {
    if (s.el < 5) return "dark";
    return diff(s.az, (look + 180) % 360) <= 75 ? "good" : diff(s.az, look) <= 45 ? "into" : "side";
  }
  // a spot looks towards the airport (lookAt = [lat, lon]); today's good-light windows in the airport's time zone
  function windows(spot, lookAt, tz, now = new Date()) {
    const look = bearing(spot.lat, spot.lon, lookAt[0], lookAt[1]);
    const fmt = new Intl.DateTimeFormat("en-NZ", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true });
    const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    const today = dayKey.format(now);
    let t = new Date(now.getTime() - 36 * 3600e3);
    const out = []; let open = null;
    for (; t < now.getTime() + 36 * 3600e3; t = new Date(t.getTime() + 10 * 60e3)) {
      if (dayKey.format(t) !== today) { if (open) { out.push([open, t]); open = null } continue; }
      const good = rate(sun(t, spot.lat, spot.lon), look) === "good";
      if (good && !open) open = t;
      if (!good && open) { out.push([open, t]); open = null; }
    }
    if (open) out.push([open, t]);
    const nowRate = rate(sun(now, spot.lat, spot.lon), look);
    return {
      look, now: nowRate,
      text: out.length ? out.map(([a, b]) => `${fmt.format(a)}–${fmt.format(b)}`.replace(/ ?([ap])\.?m\.?/gi, "$1m")).join(", ") : "Sun isn't behind you here today",
      nowText: { good: "Sun behind you now: good light ☀️", into: "Shooting into the sun right now", side: "Side light right now", dark: "Sun is down or very low" }[nowRate],
    };
  }
  // where you point the camera from a spot: aircraft on short final to (or just after take-off from) that runway end,
  // about 2 km out from the airport on the approach side. "34" = landing heading 340°, so they come from 160°.
  function target(ap, end) {
    const hdg = parseInt(end, 10) * 10, b = ((hdg + 180) % 360) * rad, d = 2 / 6371;
    const la = ap.lat * rad, lo = ap.lon * rad;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    return [la2 / rad, lo2 / rad];
  }
  window.R24_LIGHT = { sun, windows, target };
})();
