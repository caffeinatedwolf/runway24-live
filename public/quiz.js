/* Runway 24 Live – Daily Challenge */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "r24-quiz"; // { "2026-12-01": { answers, score, of, results } } kept in this browser
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };

  let quiz = null;
  const picks = [];

  // streak from this browser's history (signed-in spotters also get the server's count)
  function localStreak(today) {
    const h = load();
    let n = 0, d = new Date(today + "T12:00:00Z");
    if (!h[today]) d.setUTCDate(d.getUTCDate() - 1);
    while (h[d.toISOString().slice(0, 10)]) { n++; d.setUTCDate(d.getUTCDate() - 1); }
    return n;
  }
  function showStreak(n) {
    if (!n) return;
    $("q-streak").hidden = false;
    $("q-streak").innerHTML = `<b>${n}</b><span>day streak</span>`;
  }

  // 24-26 December: the Christmas Squawk
  const sq = () => (quiz && quiz.festive ? "Christmas Squawk" : "Squawk");
  async function start() {
    const r = await fetch("/api/quiz/today").catch(() => null);
    quiz = r && r.ok ? await r.json() : null;
    if (!quiz || !quiz.questions?.length) { $("q-body").innerHTML = '<div class="w-empty">Couldn\'t load today\'s challenge. Try again in a minute.</div>'; return; }
    $("q-num").textContent = quiz.festive ? `#${quiz.number} 🎄` : `#${quiz.number}`;
    document.title = `${sq()} #${quiz.number}: the daily aviation quiz – Runway 24 Live`;
    const done = load()[quiz.day];
    render(done);
    showStreak(localStreak(quiz.day));
    board();
  }

  function render(done) {
    $("q-body").innerHTML = `<div class="q-list">${quiz.questions.map((q, i) => `
      <div class="q-card" data-q="${i}">
        <div class="n">QUESTION ${i + 1} OF ${quiz.questions.length}</div>
        <p class="prompt">${esc(q.prompt)}</p>
        ${q.svg ? `<div class="pic">${q.svg}</div>` : ""}
        <div class="q-opts">${q.options.map((o, j) => `<button type="button" data-o="${j}">${esc(o)}</button>`).join("")}</div>
        <div class="q-explain" hidden></div>
      </div>`).join("")}</div>
      ${done ? "" : '<button class="q-submit" id="q-submit" disabled>Check my answers</button>'}
      <div id="q-result"></div>`;
    if (done) return reveal(done.answers, done);
    $("q-body").addEventListener("click", (e) => {
      const b = e.target.closest(".q-opts button"); if (!b || b.disabled) return;
      const card = b.closest(".q-card"), i = Number(card.dataset.q);
      picks[i] = Number(b.dataset.o);
      for (const x of card.querySelectorAll(".q-opts button")) x.classList.toggle("picked", x === b);
      $("q-submit").disabled = picks.filter((p) => p != null).length !== quiz.questions.length;
    });
    $("q-submit").addEventListener("click", submit);
  }

  async function submit() {
    $("q-submit").disabled = true; $("q-submit").textContent = "Checking…";
    const r = await fetch("/api/quiz/answer", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ day: quiz.day, answers: picks }) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (r?.status === 409) return location.reload();
    if (!r || !r.ok || !d) { $("q-submit").disabled = false; $("q-submit").textContent = "Check my answers"; return alert(d?.error || "Couldn't check your answers. Try again."); }
    const h = load(); h[quiz.day] = { answers: picks, score: d.score, of: d.of, results: d.results }; save(h);
    $("q-submit").remove();
    reveal(picks, d);
    showStreak(Math.max(d.streak?.streak || 0, localStreak(quiz.day)));
    board();
  }

  function reveal(answers, d) {
    quiz.questions.forEach((q, i) => {
      const card = document.querySelector(`.q-card[data-q="${i}"]`);
      const res = d.results[i];
      for (const b of card.querySelectorAll(".q-opts button")) {
        const j = Number(b.dataset.o);
        b.disabled = true;
        b.classList.toggle("right", j === res.correct);
        b.classList.toggle("wrong", j === answers[i] && !res.right);
      }
      const ex = card.querySelector(".q-explain");
      ex.hidden = false;
      ex.innerHTML = `${res.right ? '<b class="ok">Correct.</b>' : '<b class="no">Not this time.</b>'} ${esc(res.explain)}`;
    });
    const grid = d.results.map((x) => (x.right ? "✈️" : "⬜")).join("");
    const share = `${sq()} #${quiz.number}  ${d.score}/${d.of}\n${grid}\nThe daily aviation quiz: runway24.live/squawk`;
    const line = d.score === d.of ? "Perfect score. Cleared to land." : d.score >= 3 ? "Nice flying." : d.score === 0 ? "Squawk 7700: mayday! Try again tomorrow." : "Holding pattern. Try again tomorrow.";
    $("q-result").innerHTML = `<div class="q-result">
      <div class="score">${d.score}<small>/${d.of}</small></div>
      <div><div class="grid">${grid}</div><div>${line}</div></div>
      <div class="acts"><button id="q-share">Share result</button><button id="q-pic">Share picture</button></div>
      <p class="note">${d.signedIn === false ? 'Your streak is saved in this browser. <a href="/hangar.html">Sign in to My Hangar</a> to join the leaderboard and keep your streak on any device.' : d.already ? "You'd already played today, so your first score is the one on the leaderboard." : "Back tomorrow for the next Squawk."} Next Squawk in <span id="q-next"></span>.</p>
    </div>`;
    $("q-share").addEventListener("click", async () => {
      if (navigator.share) { try { await navigator.share({ text: share }); return; } catch {} }
      try { await navigator.clipboard.writeText(share); $("q-share").textContent = "Copied!"; } catch { prompt("Copy your result:", share); }
    });
    $("q-pic").addEventListener("click", () => sharePicture(d, line));
    tick();
  }

  // A square score picture (1080x1080) for Instagram, Facebook and messages. Drawn in the browser.
  async function sharePicture(d, line) {
    const btn = $("q-pic"); btn.disabled = true;
    try {
      const S = 1080, cv = document.createElement("canvas"); cv.width = cv.height = S;
      const g = cv.getContext("2d");
      const bg = g.createRadialGradient(S * 0.7, S * 0.3, 60, S * 0.5, S * 0.5, S * 0.85);
      bg.addColorStop(0, "#0b3a75"); bg.addColorStop(1, "#010c24");
      g.fillStyle = bg; g.fillRect(0, 0, S, S);
      g.strokeStyle = "rgba(0,229,245,0.12)"; g.lineWidth = 2;
      for (let r = 120; r < S; r += 120) { g.beginPath(); g.arc(S * 0.78, S * 0.22, r, 0, Math.PI * 2); g.stroke(); }
      const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = "/logo.png"; });
      if (logo) g.drawImage(logo, 80, 80, 360, 360 * logo.height / logo.width);
      const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      g.fillStyle = "#f2c94c"; g.font = font(800, 64); g.fillText(`${sq()} #${quiz.number}`, 80, 300);
      g.fillStyle = "rgba(255,255,255,0.7)"; g.font = font(500, 34);
      g.fillText(new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Pacific/Auckland" }).format(new Date(quiz.day + "T12:00:00+13:00")), 80, 352);
      g.fillStyle = "#ffffff"; g.font = font(900, 260); g.fillText(String(d.score), 80, 640);
      const sw = g.measureText(String(d.score)).width;
      g.fillStyle = "rgba(255,255,255,0.55)"; g.font = font(700, 110); g.fillText(`/${d.of}`, 96 + sw, 640);
      // one tile per question: a plane for right, an empty box for wrong
      d.results.forEach((x, i) => {
        const X = 80 + i * 180, Y = 700;
        g.fillStyle = x.right ? "#00e5f5" : "rgba(255,255,255,0.1)";
        g.beginPath(); g.roundRect(X, Y, 150, 150, 24); g.fill();
        if (x.right) { g.fillStyle = "#010c24"; g.font = font(700, 96); g.textAlign = "center"; g.fillText("\u2708", X + 75, Y + 110); g.textAlign = "left"; }
      });
      g.fillStyle = "#ffffff"; g.font = font(600, 40); g.fillText(line, 80, 935);
      g.fillStyle = "#00e5f5"; g.font = font(700, 36); g.fillText("Play today's: runway24.live/squawk", 80, 1000);
      const blob = await new Promise((ok) => cv.toBlob(ok, "image/png"));
      const file = new File([blob], `squawk-${quiz.number}.png`, { type: "image/png" });
      const text = `${sq()} #${quiz.number}: ${d.score}/${d.of} ✈️ runway24.live/squawk`;
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e.name === "AbortError") return; } }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      btn.textContent = "Saved!";
    } finally { btn.disabled = false; }
  }

  function tick() {
    const el = $("q-next"); if (!el) return;
    const nz = new Date(new Date().toLocaleString("en-US", { timeZone: "Pacific/Auckland" }));
    const left = 86400 - (nz.getHours() * 3600 + nz.getMinutes() * 60 + nz.getSeconds());
    el.textContent = `${Math.floor(left / 3600)} h ${Math.floor((left % 3600) / 60)} min`;
    setTimeout(tick, 30000);
  }

  async function board() {
    const r = await fetch("/api/quiz/board", { credentials: "same-origin" }).catch(() => null);
    const d = r && r.ok ? await r.json() : null;
    if (!d) return;
    if (d.me?.streak) showStreak(Math.max(d.me.streak, localStreak(quiz.day)));
    if (!d.top.length) return;
    $("q-board").hidden = false;
    $("q-board").innerHTML = `<h2>Today's leaderboard <small>${d.players} spotter${d.players === 1 ? "" : "s"} played</small></h2>
      <ol>${d.top.map((t, i) => `<li class="${t.you ? "you" : ""}"><span>${i + 1}. ${esc(t.name)}${t.tag === "founder" ? ' <i class="lb-tag founder">★ Founder</i>' : t.tag === "founding" ? ' <i class="lb-tag" title="Founding Spotter">★</i>' : ""}${t.you ? " (you)" : ""}</span><b>${t.score}/5</b></li>`).join("")}</ol>`;
  }

  start();
})();
