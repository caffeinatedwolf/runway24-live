/* Runway 24 Live – Comparison lab: runway24.live/compare/B789-vs-A388 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SPECS = R24.SPECS, name = (c) => R24.TYPES[c] || c;
  const CA = "#00e5f5", CB = "#f2c94c";

  // ---------- simplified true-scale planform (top view, nose up, metres) ----------
  function planform(code) {
    const s = SPECS[code], L = s.len, S = s.span;
    const prop = s.eng.startsWith("prop");
    const w = Math.min(7.2, Math.max(1.2, L * (prop ? 0.095 : 0.085))); // fuselage width
    const p = [];
    // fuselage: rounded nose, tapering tail
    const nose = Math.min(w * 1.6, L * 0.12);
    p.push(`M0 0 C${w / 2} 0 ${w / 2} ${nose * 0.6} ${w / 2} ${nose} L${w / 2} ${L * 0.72} L${w * 0.12} ${L} L${-w * 0.12} ${L} L${-w / 2} ${L * 0.72} L${-w / 2} ${nose} C${-w / 2} ${nose * 0.6} ${-w / 2} 0 0 0 Z`);
    // wing
    const le = L * (prop ? (s.eng === "prop1" ? 0.3 : 0.4) : 0.38);
    const c0 = L * (prop ? 0.11 : 0.2), ct = c0 * (prop ? 0.55 : 0.24);
    const half = S / 2, sw = Math.tan((s.sweep * Math.PI) / 180) * (half - w / 2);
    p.push(`M${w / 2} ${le} L${half} ${le + sw} L${half} ${le + sw + ct} L${w / 2} ${le + c0} Z`);
    p.push(`M${-w / 2} ${le} L${-half} ${le + sw} L${-half} ${le + sw + ct} L${-w / 2} ${le + c0} Z`);
    // tailplane
    const th = S * (prop ? 0.3 : 0.18), tl = L * 0.86, tc = L * (prop ? 0.09 : 0.075);
    const tsw = Math.tan(((s.sweep + 4) * Math.PI) / 180) * th;
    p.push(`M${w * 0.15} ${tl} L${th} ${tl + tsw} L${th} ${tl + tsw + tc * 0.45} L${w * 0.15} ${tl + tc} Z`);
    p.push(`M${-w * 0.15} ${tl} L${-th} ${tl + tsw} L${-th} ${tl + tsw + tc * 0.45} L${-w * 0.15} ${tl + tc} Z`);
    // engines
    const eng = [];
    const at = (f) => ({ x: half * f, y: le + sw * ((half * f - w / 2) / (half - w / 2)) });
    const pods = s.eng === "jet4" ? [0.38, 0.66] : s.eng === "jet2" ? [0.34] : s.eng === "prop4" ? [0.3, 0.58] : s.eng === "prop2" ? [0.3] : [];
    for (const f of pods) for (const sign of [1, -1]) {
      const { x, y } = at(f);
      const el = prop ? L * 0.13 : L * 0.085, ew = prop ? Math.max(0.9, S * 0.03) : Math.max(1.4, S * 0.045);
      eng.push(`<ellipse cx="${(sign * x).toFixed(2)}" cy="${(y - el * 0.35).toFixed(2)}" rx="${(ew / 2).toFixed(2)}" ry="${(el / 2).toFixed(2)}"/>`);
      if (prop) eng.push(`<line x1="${(sign * x - S * 0.07).toFixed(2)}" x2="${(sign * x + S * 0.07).toFixed(2)}" y1="${(y - el * 0.85).toFixed(2)}" y2="${(y - el * 0.85).toFixed(2)}" stroke-width="${(S * 0.006).toFixed(3)}"/>`);
    }
    if (s.eng === "prop1") eng.push(`<line x1="${(-S * 0.09).toFixed(2)}" x2="${(S * 0.09).toFixed(2)}" y1="-0.3" y2="-0.3" stroke-width="${(S * 0.008).toFixed(3)}"/>`);
    return { d: p.join(""), eng: eng.join(""), L, S };
  }

  function svgFor(views, maxL, maxS, pad = 6) {
    const W = maxS + pad * 2, H = maxL + pad * 2 + 8;
    return `<svg viewBox="${-W / 2} ${-pad} ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${views}</svg>`;
  }
  function draw(a, b) {
    const A = planform(a), B = planform(b);
    const maxS = Math.max(A.S, B.S), maxL = Math.max(A.L, B.L);
    const shape = (P, col, op) => `<g fill="${col}" fill-opacity="${op}" stroke="${col}" stroke-width="${(maxS * 0.004).toFixed(3)}" stroke-linejoin="round"><path d="${P.d}"/>${P.eng}</g>`;
    // overlay: bigger one underneath
    const [big, bigC, small, smallC] = A.S * A.L >= B.S * B.L ? [A, CA, B, CB] : [B, CB, A, CA];
    const scale = scaleBar(maxS, maxL);
    $("overlay").innerHTML = svgFor(shape(big, bigC, 0.18) + shape(small, smallC, 0.45) + scale, maxL, maxS);
    // side by side
    const gap = maxS * 0.08;
    const side = `<g transform="translate(${-(B.S / 2 + gap / 2)} 0)">${shape(A, CA, 0.35)}</g><g transform="translate(${A.S / 2 + gap / 2} 0)">${shape(B, CB, 0.35)}</g>`;
    $("side").innerHTML = `<svg viewBox="${-(A.S + B.S + gap) / 2 - 4} -6 ${A.S + B.S + gap + 8} ${maxL + 20}" xmlns="http://www.w3.org/2000/svg">${side}${scaleBar(A.S + B.S + gap, maxL)}</svg>`;
  }
  function scaleBar(width, maxL) {
    const m = width > 60 ? 20 : width > 25 ? 10 : 5;
    const y = maxL + 6, x = -width / 2;
    const fs = Math.max(1.2, width * 0.025);
    return `<g stroke="#8b98ad" stroke-width="${(width * 0.004).toFixed(3)}"><line x1="${x}" x2="${x + m}" y1="${y}" y2="${y}"/><line x1="${x}" x2="${x}" y1="${y - fs * 0.4}" y2="${y + fs * 0.4}"/><line x1="${x + m}" x2="${x + m}" y1="${y - fs * 0.4}" y2="${y + fs * 0.4}"/></g>
      <text x="${x + m + fs * 0.6}" y="${y + fs * 0.35}" font-size="${fs}" fill="#8b98ad" font-family="system-ui">${m} m</text>`;
  }

  // ---------- table ----------
  const ROWS = [
    ["Length", "len", (v) => `${v.toFixed(1)} m`, true],
    ["Wingspan", "span", (v) => `${v.toFixed(1)} m`, true],
    ["Height", "height", (v) => `${v.toFixed(1)} m`, true],
    ["Max take-off weight", "mtow", (v) => `${v >= 10 ? Math.round(v).toLocaleString() : v.toFixed(1)} t`, true],
    ["Range", "range", (v) => `${v.toLocaleString()} km`, true],
    ["Seats (typical)", "seats", (v) => v, false],
    ["Engines", "engines", (v) => v, false],
    ["Cruise speed", "cruise", (v) => v, false],
    ["First flight", "ff", (v) => v, false],
  ];
  function table(a, b) {
    const A = SPECS[a], B = SPECS[b];
    const rows = ROWS.map(([label, k, f, num]) => {
      const wa = num && A[k] > B[k], wb = num && B[k] > A[k];
      const cls = (w) => `${num ? "" : "text "}${w ? "win" : ""}`;
      return `<tr><th>${label}</th><td class="a ${cls(wa)}">${esc(f(A[k]))}</td><td class="b ${cls(wb)}">${esc(f(B[k]))}</td></tr>`;
    }).join("");
    $("cmp-table").innerHTML = `<thead><tr><th></th><td class="a text">${esc(name(a))}</td><td class="b text">${esc(name(b))}</td></tr></thead><tbody>${rows}</tbody>`;
    const ratio = (x, y) => (x / y >= 10 ? `${Math.round(x / y).toLocaleString()}×` : x / y >= 1.95 ? `${(x / y).toFixed(1)}×` : `${Math.round((x / y - 1) * 100)}%`);
    const [big, small] = A.mtow >= B.mtow ? [a, b] : [b, a];
    const heavier = SPECS[big].mtow / SPECS[small].mtow >= 1.05
      ? ` At take-off, the ${name(big)} can weigh ${ratio(SPECS[big].mtow, SPECS[small].mtow)}${SPECS[big].mtow / SPECS[small].mtow >= 1.95 ? " as much as" : " more than"} the ${name(small)}.` : "";
    $("cmp-notes").innerHTML = `<div><b class="a">${esc(name(a))}.</b> ${esc(A.note)}</div><div><b class="b">${esc(name(b))}.</b> ${esc(B.note)}${esc(heavier)}</div>`;
  }

  // ---------- pickers, presets, URL ----------
  const groups = [
    ["Widebodies", ["A388", "B748", "B744", "B77W", "B77L", "B772", "A35K", "A359", "B78X", "B789", "B788", "A339", "A333", "A332", "B763"]],
    ["Single-aisle jets", ["B752", "A21N", "A321", "B39M", "B38M", "B738", "A20N", "A320", "BCS3", "E190"]],
    ["Turboprops", ["DH8D", "AT76", "DH8C", "SF34", "B190"]],
    ["Light aircraft", ["BE20", "C208", "C172"]],
    ["Military", ["C17", "A400", "P8", "C30J"]],
  ];
  const opts = groups.map(([g, list]) => `<optgroup label="${g}">${list.map((c) => `<option value="${c}">${esc(name(c))}</option>`).join("")}</optgroup>`).join("");
  $("pick-a").innerHTML = opts; $("pick-b").innerHTML = opts;
  const PRESETS = [["B789", "A359"], ["A388", "B748"], ["B38M", "A20N"], ["AT76", "DH8D"], ["C17", "A388"], ["C172", "A388"], ["B77W", "A35K"], ["P8", "B738"]];
  $("presets").innerHTML = PRESETS.map(([a, b]) => `<a href="/compare/${a}-vs-${b}" data-a="${a}" data-b="${b}">${esc(name(a))} vs ${esc(name(b))}</a>`).join("");
  $("presets").addEventListener("click", (e) => { const l = e.target.closest("a"); if (!l) return; e.preventDefault(); show(l.dataset.a, l.dataset.b, true); });

  function fromUrl() {
    const m = location.pathname.match(/\/compare\/([A-Z0-9]+)-vs-([A-Z0-9]+)/i);
    const q = new URLSearchParams(location.search);
    let a = (m?.[1] || q.get("a") || "B789").toUpperCase(), b = (m?.[2] || q.get("b") || "").toUpperCase();
    if (!SPECS[a]) a = "B789";
    if (!SPECS[b] || b === a) b = R24.RIVAL[a] || "A359";
    return [a, b];
  }
  function show(a, b, push) {
    $("pick-a").value = a; $("pick-b").value = b;
    $("cmp-title").innerHTML = `<span class="a">${esc(name(a))}</span><span class="vs">vs</span><span class="b">${esc(name(b))}</span>`;
    document.title = `${name(a)} vs ${name(b)}: size and specs – Runway 24 Live`;
    draw(a, b); table(a, b);
    const url = `/compare/${a}-vs-${b}`;
    if (push && location.pathname !== url) history.pushState(null, "", url);
    else if (!push) history.replaceState(null, "", url);
  }
  $("pick-a").addEventListener("change", () => show($("pick-a").value, $("pick-b").value, true));
  $("pick-b").addEventListener("change", () => show($("pick-a").value, $("pick-b").value, true));
  $("swap").addEventListener("click", () => show($("pick-b").value, $("pick-a").value, true));
  $("share").addEventListener("click", async () => {
    const url = location.origin + location.pathname;
    try { await navigator.clipboard.writeText(url); $("share").textContent = "Link copied!"; } catch { prompt("Copy this link:", url); }
    setTimeout(() => ($("share").textContent = "Copy link to this comparison"), 2000);
  });
  window.addEventListener("popstate", () => show(...fromUrl(), false));
  show(...fromUrl(), false);
})();
