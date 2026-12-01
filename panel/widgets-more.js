/* More widgets: time and date, focus tools, fun, ambient animations, handy tools, extra PC status cards and gaming cards.
   Every widget here is self-contained (no server code, nothing to install); the ones that show PC numbers read the same
   live metrics as the cards in widgets.js. They register themselves into window.DOCKLY_WIDGETS, so the Settings palette,
   the editor options form and the phone panel pick them up without any other change.
   To add one: call add("key", { title, icon, cat, size, defaults?, fields?, mount(el, opts, ctx), update?(metrics, el) }). */
(function () {
  const W = window.DOCKLY_WIDGETS;
  if (!W) return;
  const esc = window.DOCKLY_ESC || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const p2 = (n) => String(n).padStart(2, "0");
  const add = (key, def) => { if (!W[key]) W[key] = def; };   // never replace a card that already exists

  // ---------- styles (one block, scoped to .mx-* so nothing else changes) ----------
  const style = document.createElement("style");
  style.textContent = `
.card .mx-mid { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 2px; }
.card .mx-mid .big { max-width: 100%; white-space: nowrap; }
.card .mx-row { display: flex; gap: 6px; align-items: center; justify-content: center; flex-wrap: wrap; margin-top: 6px; }
.card .mx-b { background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.14); color: var(--text); border-radius: 12px; padding: 6px 12px; font: 600 13px system-ui, sans-serif; cursor: pointer; min-width: 38px; }
.card .mx-b:active { transform: scale(.94); background: rgba(255,255,255,.2); }
.card .mx-b.on { background: var(--accent); border-color: transparent; color: #fff; }
.card .mx-b.wide { flex: 1; }
.card .mx-in { background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.14); color: var(--text); border-radius: 10px; padding: 6px 8px; font: 600 14px system-ui, sans-serif; width: 100%; min-width: 0; user-select: text; -webkit-user-select: text; }
.card .mx-in:focus { outline: 2px solid var(--accent); }
.card .mx-bar { width: 100%; height: 9px; border-radius: 6px; background: rgba(255,255,255,.1); overflow: hidden; }
.card .mx-bar > i { display: block; height: 100%; width: 0; border-radius: 6px; background: var(--c, var(--accent)); transition: width .5s cubic-bezier(.3,.8,.3,1), background .4s; }
.card .mx-ring { position: relative; flex: 1; min-height: 0; width: 100%; display: flex; align-items: center; justify-content: center; }
.card .mx-ring svg { position: absolute; height: 100%; max-width: 100%; aspect-ratio: 1; transform: rotate(-90deg); }
.card .mx-ring .t { fill: none; stroke: rgba(255,255,255,.1); stroke-width: 8; }
.card .mx-ring .a { fill: none; stroke: var(--c, var(--accent)); stroke-width: 8; stroke-linecap: round; stroke-dasharray: 263.9; stroke-dashoffset: 263.9; transition: stroke-dashoffset .6s, stroke .4s; }
.card .mx-ring .mx-ct { position: relative; text-align: center; line-height: 1.05; }
.card .mx-grid { display: grid; gap: 5px; width: 100%; }
.card .mx-dots { display: flex; gap: 4px; justify-content: center; margin-top: 6px; }
.card .mx-dots i { width: 9px; height: 9px; border-radius: 50%; background: rgba(255,255,255,.14); }
.card .mx-dots i.on { background: var(--c, var(--accent)); box-shadow: 0 0 8px var(--c, var(--accent)); }
.card .mx-list { flex: 1; min-height: 0; overflow: hidden auto; display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
.card .mx-item { display: flex; gap: 8px; align-items: center; padding: 5px 8px; border-radius: 10px; background: rgba(255,255,255,.06); font-size: 13px; cursor: pointer; }
.card .mx-item.done { opacity: .5; text-decoration: line-through; }
.card .mx-item b { width: 16px; height: 16px; border-radius: 5px; border: 2px solid var(--muted); flex: 0 0 auto; }
.card .mx-item.done b { background: var(--ok); border-color: var(--ok); }
.card .mx-tap { cursor: pointer; }
.card .mx-fx { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border-radius: inherit; }
.card.mx-fxc .label { position: relative; z-index: 1; text-shadow: 0 1px 6px rgba(0,0,0,.6); }
.card .mx-hot { color: var(--bad); } .card .mx-ok { color: var(--ok); } .card .mx-warn { color: var(--warn); }
.card.mx-flash { animation: mxflash .5s ease-in-out 6; }
@keyframes mxflash { 50% { background: rgba(255,93,108,.5); } }
.card .mx-bin { display: grid; grid-auto-flow: column; gap: 7px; }
.card .mx-bin div { display: grid; gap: 7px; align-content: end; }
.card .mx-bin i { width: 15px; height: 15px; border-radius: 50%; background: rgba(255,255,255,.1); transition: background .2s; }
.card .mx-bin i.on { background: var(--accent); box-shadow: 0 0 9px var(--accent); }
.card .mx-spin { transition: transform .8s cubic-bezier(.2,.8,.2,1); transform-style: preserve-3d; }
.card .mx-breath { border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(255,255,255,.6), var(--accent)); box-shadow: 0 0 30px var(--accent); transition: transform 4s ease-in-out; }
.card .mx-calc { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; flex: 1; min-height: 0; margin-top: 6px; }
.card .mx-calc .mx-b { padding: 0; min-width: 0; }
.card .mx-disp { text-align: right; font: 700 20px system-ui, sans-serif; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; min-height: 24px; }
body.eco .card .mx-fx { display: none; }
`;
  document.head.appendChild(style);

  // ---------- small helpers ----------
  const keyOf = (ctx, n) => `dockly:w:${(ctx && ctx.id) || "preview"}:${n}`;
  const load = (ctx, n, d) => { try { const v = localStorage.getItem(keyOf(ctx, n)); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const save = (ctx, n, v) => { try { localStorage.setItem(keyOf(ctx, n), JSON.stringify(v)); } catch {} };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const lines = (v) => (Array.isArray(v) ? v : String(v || "").split("\n")).map((s) => String(s).trim()).filter(Boolean);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (n) => { try { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; } catch { return Math.floor(Math.random() * n); } };
  const hms = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ":" + p2(m) : m) + ":" + p2(s % 60); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && v !== "" && v != null ? n : d; };

  // sound + buzz for timers / alarms (browsers only allow sound after the first tap, so the first tap anywhere unlocks it)
  let AC = null;
  const unlock = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch {} };
  document.addEventListener("pointerdown", unlock, { once: true, passive: true });
  function beep(n) {
    try {
      unlock();
      for (let i = 0; i < (n || 3); i++) {
        const o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = 880; g.gain.value = 0.16; o.connect(g); g.connect(AC.destination);
        const t = AC.currentTime + i * 0.28; o.start(t); o.stop(t + 0.16);
      }
    } catch {}
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  const flash = (el) => { el.classList.remove("mx-flash"); void el.offsetWidth; el.classList.add("mx-flash"); setTimeout(() => el.classList.remove("mx-flash"), 3200); };

  // size a big number / word to its card
  function setBig(el, node, text, k) {
    if (node.textContent === text && node._fit) return;
    node.textContent = text; node._fit = 1;
    const h = el.clientHeight, w = el.clientWidth; if (!h || !w) return;
    node.style.fontSize = Math.max(14, Math.min(h * (k || 0.36), (w - 26) / (Math.max(2, text.length) * 0.56))) + "px";
  }
  function onResize(el, fn) { const ro = window.ResizeObserver ? new ResizeObserver(fn) : null; if (ro) ro.observe(el); return () => ro && ro.disconnect(); }
  // a card with a label, a centred big text and a small text, refreshed by fn(o, ctx) -> [big, sub, label?]
  function ticker(key, title, icon, cat, size, fields, fn, every, defaults) {
    add(key, {
      title, icon, cat, size, fields, defaults,
      mount(el, o, ctx) {
        el.innerHTML = `<div class="label"></div><div class="mx-mid"><div class="big"></div><div class="sub"></div></div>`;
        const lab = el.querySelector(".label"), big = el.querySelector(".big"), sub = el.querySelector(".sub");
        let last = "";
        const tick = () => {
          const r = fn(o, ctx, el) || ["", ""]; const sig = r.join("|");
          if (sig === last) return; last = sig;
          lab.textContent = r[2] || o.label || title; sub.textContent = r[1] || ""; big._fit = 0; setBig(el, big, String(r[0]), r[3]);
        };
        tick(); const iv = setInterval(tick, every || 1000); const un = onResize(el, () => { big._fit = 0; last = ""; tick(); });
        return () => { clearInterval(iv); un(); };
      },
    });
  }
  // a card with a progress ring in the middle: fn(o, ctx) -> { pct, big, sub, color }
  function ringCard(key, title, icon, cat, size, fields, fn, every, defaults) {
    add(key, {
      title, icon, cat, size, fields, defaults,
      mount(el, o, ctx) {
        el.innerHTML = `<div class="label">${esc(o.label || title)}</div><div class="mx-ring"><svg viewBox="0 0 100 100"><circle class="t" cx="50" cy="50" r="42"/><circle class="a" cx="50" cy="50" r="42"/></svg><div class="mx-ct"><div class="big"></div><div class="sub"></div></div></div>`;
        const arc = el.querySelector(".a"), big = el.querySelector(".big"), sub = el.querySelector(".sub");
        const tick = () => {
          const r = fn(o, ctx) || { pct: 0, big: "", sub: "" };
          arc.style.strokeDashoffset = 263.9 * (1 - clamp(r.pct, 0, 100) / 100); el.style.setProperty("--c", r.color || "var(--accent)");
          big.textContent = r.big; sub.textContent = r.sub || "";
          big.style.fontSize = Math.max(14, Math.min(el.clientHeight * 0.2, el.clientWidth * 0.16)) + "px";
        };
        tick(); const iv = setInterval(tick, every || 1000); const un = onResize(el, tick);
        return () => { clearInterval(iv); un(); };
      },
    });
  }
  const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  /* =====================================================================================================================
     TIME & DATE
     ===================================================================================================================== */
  add("analog", {
    title: "Analog clock", icon: "🕰️", cat: "Time & date", size: { w: 3, h: 3 }, fields: [{ key: "seconds", label: "Show seconds hand", type: "bool" }], defaults: { seconds: true },
    mount(el, o) {
      let marks = ""; for (let i = 0; i < 12; i++) marks += `<line x1="50" y1="${i % 3 ? 7 : 4}" x2="50" y2="11" stroke="${i % 3 ? "rgba(255,255,255,.45)" : "#fff"}" stroke-width="${i % 3 ? 1.2 : 2}" transform="rotate(${i * 30} 50 50)"/>`;
      el.innerHTML = `<div class="mx-mid" style="padding:0"><svg viewBox="0 0 100 100" style="height:100%;max-width:100%;aspect-ratio:1"><circle cx="50" cy="50" r="47" fill="rgba(0,0,0,.25)" stroke="rgba(255,255,255,.2)" stroke-width="1.5"/>${marks}
        <line class="h" x1="50" y1="50" x2="50" y2="26" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><line class="m" x1="50" y1="50" x2="50" y2="15" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
        <line class="s" x1="50" y1="56" x2="50" y2="12" stroke="var(--accent)" stroke-width="1.4" stroke-linecap="round" ${o.seconds === false ? 'style="display:none"' : ""}/><circle cx="50" cy="50" r="2.8" fill="var(--accent)"/></svg></div>`;
      const h = el.querySelector(".h"), m = el.querySelector(".m"), s = el.querySelector(".s");
      const tick = () => { const d = new Date(), sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
        h.setAttribute("transform", `rotate(${hr * 30} 50 50)`); m.setAttribute("transform", `rotate(${min * 6} 50 50)`); s.setAttribute("transform", `rotate(${Math.floor(sec) * 6} 50 50)`); };
      tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
    },
  });
  add("binclock", {
    title: "Binary clock", icon: "🔢", cat: "Time & date", size: { w: 4, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">Binary clock</div><div class="mx-mid"><div class="mx-bin"></div><div class="sub">hours · minutes · seconds</div></div>`;
      const box = el.querySelector(".mx-bin"), rows = [2, 4, 3, 4, 3, 4];
      box.innerHTML = rows.map((n) => `<div>${Array.from({ length: n }, () => "<i></i>").join("")}</div>`).join("");
      const cols = [...box.children];
      const tick = () => { const d = new Date(), t = p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
        cols.forEach((c, i) => { const v = +t[i], dots = [...c.children]; dots.forEach((dot, j) => dot.classList.toggle("on", !!(v & (1 << (dots.length - 1 - j))))); }); };
      tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
    },
  });
  const HW = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
  const MW = { 0: "", 5: "five past", 10: "ten past", 15: "quarter past", 20: "twenty past", 25: "twenty-five past", 30: "half past", 35: "twenty-five to", 40: "twenty to", 45: "quarter to", 50: "ten to", 55: "five to" };
  ticker("wordclock", "Word clock", "🔤", "Time & date", { w: 4, h: 2 }, [], () => {
    const d = new Date(); let m = Math.round(d.getMinutes() / 5) * 5, h = d.getHours(); if (m === 60) { m = 0; h++; }
    if (m > 30) h++; const hw = HW[h % 12];
    return [m === 0 ? `${hw} o'clock` : `${MW[m]} ${hw}`, "It's about", "Word clock", 0.3];
  }, 5000);
  add("worldclock", {
    title: "World clock", icon: "🌍", cat: "Time & date", size: { w: 4, h: 2 },
    defaults: { zones: "London=Europe/London\nNew York=America/New_York\nTokyo=Asia/Tokyo" },
    fields: [{ key: "zones", label: "Cities (one per line: Name=Region/City)", type: "lines" }],
    mount(el, o) {
      el.innerHTML = `<div class="label">World clock</div><div class="mx-list" style="margin-top:4px"></div>`;
      const list = el.querySelector(".mx-list"), zs = lines(o.zones).slice(0, 6).map((l) => { const [n, z] = l.split("="); return [(n || "").trim(), (z || n || "").trim()]; });
      const tick = () => { list.innerHTML = zs.map(([n, z]) => { let t = "?"; try { t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: z }); } catch {} return `<div class="mx-item" style="cursor:default;justify-content:space-between"><span>${esc(n)}</span><b style="all:unset;font-weight:750;font-variant-numeric:tabular-nums">${esc(t)}</b></div>`; }).join(""); };
      tick(); const iv = setInterval(tick, 5000); return () => clearInterval(iv);
    },
  });
  ticker("bigdate", "Big date", "📆", "Time & date", { w: 3, h: 2 }, [], () => { const d = new Date(); return [String(d.getDate()), `${DOW[d.getDay()]} · ${MON[d.getMonth()]} ${d.getFullYear()}`, "Today", 0.55]; }, 30000);
  const isoWeek = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); };
  ticker("weeknum", "Week number", "🗓️", "Time & date", { w: 2, h: 2 }, [], () => { const d = new Date(); return ["W" + isoWeek(d), `of 52 · day ${Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5)}`, "Week", 0.4]; }, 60000);
  const prog = (key, title, icon, f) => ringCard(key, title, icon, "Time & date", { w: 2, h: 2 }, [], () => { const r = f(new Date()); return { pct: r[0], big: Math.round(r[0]) + "%", sub: r[1] }; }, 30000);
  prog("dayprog", "Day progress", "🌅", (d) => { const s = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); return [s / 864, `${hms(86400 - s)} left`]; });
  prog("weekprog", "Week progress", "📅", (d) => { const day = (d.getDay() + 6) % 7, s = day * 86400 + d.getHours() * 3600 + d.getMinutes() * 60; return [s / 6048, `${6 - day} days left`]; });
  prog("monthprog", "Month progress", "🗓️", (d) => { const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return [((d.getDate() - 1 + d.getHours() / 24) / n) * 100, `${n - d.getDate()} days left`]; });
  prog("yearprog", "Year progress", "🎆", (d) => { const a = new Date(d.getFullYear(), 0, 1), b = new Date(d.getFullYear() + 1, 0, 1); return [((d - a) / (b - a)) * 100, `${Math.ceil((b - d) / 864e5)} days left`]; });
  ticker("countdown", "Countdown", "⏳", "Time & date", { w: 4, h: 2 },
    [{ key: "label", label: "What are you counting to?", type: "text", placeholder: "Holiday" }, { key: "date", label: "Date (YYYY-MM-DD, optional time: 2026-12-25 18:00)", type: "text", placeholder: "2026-12-25" }],
    (o) => { const t = Date.parse(String(o.date || "").replace(" ", "T")); if (!t) return ["Set a date", "Open this card's options", o.label || "Countdown", 0.3];
      const s = (t - Date.now()) / 1000; if (s <= 0) return ["🎉 Done", new Date(t).toLocaleDateString(), o.label || "Countdown", 0.4];
      const dd = Math.floor(s / 86400); return [dd >= 1 ? `${dd} day${dd > 1 ? "s" : ""}` : hms(s), dd >= 1 ? hms(s % 86400) : "left", o.label || "Countdown", 0.4]; }, 1000);
  ticker("since", "Days since", "🔥", "Time & date", { w: 3, h: 2 },
    [{ key: "label", label: "Since what?", type: "text", placeholder: "Quit sugar" }, { key: "date", label: "Start date (YYYY-MM-DD)", type: "text", placeholder: "2026-01-01" }],
    (o) => { const t = Date.parse(o.date); if (!t) return ["–", "Set a start date", o.label || "Days since", 0.4]; const d = Math.floor((Date.now() - t) / 864e5); return [String(Math.max(0, d)), d === 1 ? "day" : "days", o.label || "Days since", 0.5]; }, 60000);
  const PH = ["🌑 New moon", "🌒 Waxing crescent", "🌓 First quarter", "🌔 Waxing gibbous", "🌕 Full moon", "🌖 Waning gibbous", "🌗 Last quarter", "🌘 Waning crescent"];
  ticker("moonphase", "Moon phase", "🌙", "Time & date", { w: 3, h: 2 }, [], () => {
    const age = (((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530588853 + 29.530588853) % 29.530588853, i = Math.floor(((age / 29.530588853) * 8 + 0.5)) % 8, lit = Math.round((1 - Math.cos((2 * Math.PI * age) / 29.530588853)) * 50);
    const [e, n] = [PH[i].split(" ")[0], PH[i].slice(3)]; return [e, `${n} · ${lit}% lit`, "Moon", 0.5]; }, 600000);
  ticker("epoch", "Unix time", "🧮", "Time & date", { w: 3, h: 2 }, [], () => [String(Math.floor(Date.now() / 1000)), "seconds since 1970", "Unix time", 0.3], 1000);
  add("datestrip", {
    title: "Week strip", icon: "📅", cat: "Time & date", size: { w: 6, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label"></div><div class="mx-grid" style="grid-template-columns:repeat(7,1fr);flex:1;margin-top:6px"></div>`;
      const g = el.querySelector(".mx-grid"), lab = el.querySelector(".label");
      const tick = () => { const d = new Date(), mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); lab.textContent = `${MON[d.getMonth()]} ${d.getFullYear()}`;
        g.innerHTML = Array.from({ length: 7 }, (_, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); const on = x.toDateString() === d.toDateString();
          return `<div style="border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;${on ? "background:var(--accent);color:#fff" : "background:rgba(255,255,255,.06)"}"><small style="opacity:.7;font-size:11px">${DOW[x.getDay()].slice(0, 3)}</small><b style="font-size:20px">${x.getDate()}</b></div>`; }).join(""); };
      tick(); const iv = setInterval(tick, 60000); return () => clearInterval(iv);
    },
  });
  add("hexclock", {
    title: "Hex colour clock", icon: "🎨", cat: "Time & date", size: { w: 3, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">Hex clock</div><div class="mx-mid"><div class="big"></div></div>`;
      const big = el.querySelector(".big"), tick = () => { const d = new Date(), c = `#${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
        el.style.background = `linear-gradient(135deg, #${p2((d.getHours() * 10) % 100)}${p2((d.getMinutes() * 4) % 100)}${p2((d.getSeconds() * 4) % 100)}, #101520)`; big.textContent = c; big.style.fontSize = Math.min(el.clientHeight * 0.3, el.clientWidth * 0.13) + "px"; };
      tick(); const iv = setInterval(tick, 1000); return () => { clearInterval(iv); el.style.background = ""; };
    },
  });
  ticker("greeting", "Greeting", "👋", "Time & date", { w: 4, h: 2 }, [{ key: "name", label: "Your name", type: "text", placeholder: "Alex" }], (o) => {
    const h = new Date().getHours(), g = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : h < 22 ? "Good evening" : "Good night";
    return [o.name ? `${g}, ${o.name}` : g, new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }), "Hello", 0.3]; }, 60000);

  /* =====================================================================================================================
     FOCUS & HABITS
     ===================================================================================================================== */
  add("stopwatch", {
    title: "Stopwatch", icon: "⏱️", cat: "Focus & habits", size: { w: 4, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">Stopwatch</div><div class="mx-mid"><div class="big">0:00.0</div><div class="sub"></div></div><div class="mx-row"><button class="mx-b go">Start</button><button class="mx-b lap">Lap</button><button class="mx-b rst">Reset</button></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub"), go = el.querySelector(".go"); let base = 0, t0 = 0, run = false, iv = null, laps = [];
      const now = () => base + (run ? performance.now() - t0 : 0);
      const fmt = (ms) => { const s = ms / 1000; return `${Math.floor(s / 60)}:${p2(Math.floor(s % 60))}.${Math.floor((s * 10) % 10)}`; };
      const draw = () => { big.textContent = fmt(now()); big.style.fontSize = Math.max(18, Math.min(el.clientHeight * 0.3, el.clientWidth * 0.14)) + "px"; sub.textContent = laps.slice(-3).map((l, i) => `#${laps.length - Math.min(3, laps.length) + i + 1} ${fmt(l)}`).join("  "); };
      go.onclick = () => { if (run) { base = now(); run = false; clearInterval(iv); go.textContent = "Resume"; } else { t0 = performance.now(); run = true; iv = setInterval(draw, 100); go.textContent = "Stop"; } draw(); };
      el.querySelector(".lap").onclick = () => { if (run) { laps.push(now()); draw(); } };
      el.querySelector(".rst").onclick = () => { run = false; base = 0; laps = []; clearInterval(iv); go.textContent = "Start"; draw(); };
      draw(); return () => clearInterval(iv);
    },
  });
  // a timer that walks through phases: fn(o) -> [{name, secs, color}], loops when `loop` is set
  function phaseTimer(key, title, icon, cat, size, fields, defaults, phases, loop) {
    add(key, {
      title, icon, cat, size, fields, defaults,
      mount(el, o) {
        const ph = phases(o); let idx = 0, left = ph[0].secs, run = false, iv = null;
        el.innerHTML = `<div class="label">${esc(o.label || title)}</div><div class="mx-ring"><svg viewBox="0 0 100 100"><circle class="t" cx="50" cy="50" r="42"/><circle class="a" cx="50" cy="50" r="42"/></svg><div class="mx-ct"><div class="big"></div><div class="sub"></div></div></div><div class="mx-row"><button class="mx-b go">Start</button><button class="mx-b skip">Skip</button></div>`;
        const arc = el.querySelector(".a"), big = el.querySelector(".big"), sub = el.querySelector(".sub"), go = el.querySelector(".go");
        const draw = () => { const p = ph[idx]; el.style.setProperty("--c", p.color || "var(--accent)"); arc.style.strokeDashoffset = 263.9 * (1 - left / p.secs);
          big.textContent = hms(left); sub.textContent = p.name + (ph.length > 2 ? ` · ${idx + 1}/${ph.length}` : ""); big.style.fontSize = Math.max(16, Math.min(el.clientHeight * 0.17, el.clientWidth * 0.15)) + "px"; };
        const next = () => { idx++; if (idx >= ph.length) { if (loop) idx = 0; else { idx = 0; run = false; clearInterval(iv); go.textContent = "Start"; left = ph[0].secs; draw(); beep(4); flash(el); return; } } left = ph[idx].secs; draw(); };
        const tick = () => { left--; if (left <= 0) { beep(2); next(); } else draw(); };
        go.onclick = () => { unlock(); run = !run; clearInterval(iv); if (run) iv = setInterval(tick, 1000); go.textContent = run ? "Pause" : "Resume"; };
        el.querySelector(".skip").onclick = () => { if (!run) go.onclick(); next(); };
        draw(); return () => clearInterval(iv);
      },
    });
  }
  phaseTimer("pomodoro", "Pomodoro", "🍅", "Focus & habits", { w: 3, h: 3 },
    [{ key: "work", label: "Focus minutes", type: "number" }, { key: "rest", label: "Short break minutes", type: "number" }, { key: "long", label: "Long break minutes", type: "number" }],
    { work: 25, rest: 5, long: 15 },
    (o) => { const w = { name: "Focus", secs: num(o.work, 25) * 60, color: "var(--bad)" }, s = { name: "Break", secs: num(o.rest, 5) * 60, color: "var(--ok)" }, l = { name: "Long break", secs: num(o.long, 15) * 60, color: "var(--accent)" }; return [w, s, w, s, w, s, w, l]; }, true);
  phaseTimer("intervals", "Interval timer", "🏋️", "Focus & habits", { w: 3, h: 3 },
    [{ key: "work", label: "Work seconds", type: "number" }, { key: "rest", label: "Rest seconds", type: "number" }, { key: "rounds", label: "Rounds", type: "number" }],
    { work: 40, rest: 20, rounds: 6 },
    (o) => { const out = []; for (let i = 0; i < clamp(num(o.rounds, 6), 1, 20); i++) { out.push({ name: "Work", secs: num(o.work, 40), color: "var(--bad)" }, { name: "Rest", secs: num(o.rest, 20), color: "var(--ok)" }); } return out; }, false);
  // tap a preset, it counts down: used for the egg timer and the gaming cooldowns
  function presetTimer(key, title, icon, cat, size, presets) {
    add(key, {
      title, icon, cat, size, defaults: { presets },
      fields: [{ key: "presets", label: "Presets (minutes or m:ss, comma separated)", type: "text" }],
      mount(el, o) {
        const pre = String(o.presets || presets).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 6), secs = (s) => { const [a, b] = s.split(":"); return b != null ? num(a, 0) * 60 + num(b, 0) : num(a, 1) * 60; };
        el.innerHTML = `<div class="label">${esc(title)}</div><div class="mx-mid"><div class="big">–</div><div class="sub">tap a time</div></div><div class="mx-row">${pre.map((p) => `<button class="mx-b" data-s="${secs(p)}">${esc(p)}</button>`).join("")}</div>`;
        const big = el.querySelector(".big"), sub = el.querySelector(".sub"); let left = 0, iv = null;
        const draw = () => { big.textContent = left ? hms(left) : "Done"; big.style.fontSize = Math.max(20, Math.min(el.clientHeight * 0.3, el.clientWidth * 0.18)) + "px"; };
        el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { unlock(); clearInterval(iv);
          if (b.classList.contains("on")) { el.querySelectorAll(".mx-b").forEach((x) => x.classList.remove("on")); left = 0; big.textContent = "–"; sub.textContent = "stopped"; return; }
          el.querySelectorAll(".mx-b").forEach((x) => x.classList.toggle("on", x === b)); left = +b.dataset.s; sub.textContent = "tap again to stop"; draw();
          iv = setInterval(() => { left--; if (left <= 0) { clearInterval(iv); left = 0; draw(); sub.textContent = "time!"; beep(4); flash(el); el.querySelectorAll(".mx-b").forEach((x) => x.classList.remove("on")); } else draw(); }, 1000); });
        return () => clearInterval(iv);
      },
    });
  }
  presetTimer("eggtimer", "Kitchen timer", "🥚", "Focus & habits", { w: 4, h: 2 }, "1,3,5,10,15");
  add("breathe", {
    title: "Breathing guide", icon: "🌬️", cat: "Focus & habits", size: { w: 3, h: 3 },
    fields: [{ key: "pattern", label: "Pattern", type: "select", options: [["4-4-4-4", "Box breathing 4-4-4-4"], ["4-7-8-0", "Relax 4-7-8"], ["5-0-5-0", "Calm 5-5"]] }], defaults: { pattern: "4-4-4-4" },
    mount(el, o) {
      el.innerHTML = `<div class="label">Breathe</div><div class="mx-mid"><div class="mx-breath" style="width:46%;aspect-ratio:1;transform:scale(.55)"></div><div class="sub" style="font-size:15px;margin-top:6px">tap to start</div></div>`;
      const orb = el.querySelector(".mx-breath"), sub = el.querySelector(".sub"), pat = String(o.pattern || "4-4-4-4").split("-").map(Number); let run = false, tm = null, step = 0;
      const names = ["Breathe in", "Hold", "Breathe out", "Hold"], scale = [1, 1, 0.55, 0.55];
      const go = () => { if (!run) return; while (!pat[step % 4]) step++; const i = step % 4, s = pat[i]; sub.textContent = names[i]; orb.style.transition = `transform ${s}s ease-in-out`; orb.style.transform = `scale(${scale[i]})`; step++; tm = setTimeout(go, s * 1000); };
      el.onclick = () => { run = !run; clearTimeout(tm); if (run) { step = 0; go(); } else { sub.textContent = "tap to start"; orb.style.transform = "scale(.55)"; } };
      return () => { run = false; clearTimeout(tm); el.onclick = null; };
    },
  });
  add("counter", {
    title: "Counter", icon: "➕", cat: "Focus & habits", size: { w: 3, h: 2 },
    fields: [{ key: "label", label: "Label", type: "text", placeholder: "Coffees" }, { key: "step", label: "Step", type: "number" }, { key: "goal", label: "Goal (optional)", type: "number" }], defaults: { step: 1 },
    mount(el, o, ctx) {
      let v = load(ctx, "n", 0); const st = num(o.step, 1);
      el.innerHTML = `<div class="label">${esc(o.label || "Counter")}</div><div class="mx-mid"><div class="big"></div><div class="sub"></div></div><div class="mx-row"><button class="mx-b wide" data-d="-1">−</button><button class="mx-b wide" data-d="1">+</button></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const draw = () => { big._fit = 0; setBig(el, big, String(v), 0.3); sub.textContent = o.goal ? `goal ${o.goal}` + (v >= o.goal ? " ✓" : "") : ""; };
      el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { v = Math.max(0, v + st * +b.dataset.d); save(ctx, "n", v); draw(); });
      let hold = null; el.querySelector(".mx-mid").onpointerdown = () => { hold = setTimeout(() => { v = 0; save(ctx, "n", v); draw(); }, 900); }; ["pointerup", "pointerleave"].forEach((e) => (el.querySelector(".mx-mid")["on" + e] = () => clearTimeout(hold)));
      draw(); return onResize(el, draw);
    },
  });
  add("tally", {
    title: "Tally board", icon: "📊", cat: "Focus & habits", size: { w: 4, h: 2 },
    fields: [{ key: "labels", label: "Names (one per line, up to 4)", type: "lines" }], defaults: { labels: "Coffee\nWater\nWalks\nBreaks" },
    mount(el, o, ctx) {
      const names = lines(o.labels).slice(0, 4), vals = load(ctx, "v", []);
      el.innerHTML = `<div class="label">Tally</div><div class="mx-grid" style="grid-template-columns:repeat(${names.length || 1},1fr);flex:1;margin-top:6px">${names.map((n, i) => `<div class="mx-tap" data-i="${i}" style="border-radius:12px;background:rgba(255,255,255,.07);display:flex;flex-direction:column;align-items:center;justify-content:center"><b style="font-size:26px">${vals[i] || 0}</b><small style="color:var(--muted);font-size:11px">${esc(n)}</small></div>`).join("")}</div>`;
      el.querySelectorAll(".mx-tap").forEach((c) => { c.onclick = () => { const i = +c.dataset.i; vals[i] = (vals[i] || 0) + 1; save(ctx, "v", vals); c.querySelector("b").textContent = vals[i]; };
        let h; c.onpointerdown = () => { h = setTimeout(() => { const i = +c.dataset.i; vals[i] = 0; save(ctx, "v", vals); c.querySelector("b").textContent = 0; }, 900); }; c.onpointerup = c.onpointerleave = () => clearTimeout(h); });
    },
  });
  add("habit", {
    title: "Habit streak", icon: "✅", cat: "Focus & habits", size: { w: 3, h: 2 },
    fields: [{ key: "label", label: "Habit", type: "text", placeholder: "Read 10 pages" }], defaults: { label: "Daily habit" },
    mount(el, o, ctx) {
      const days = new Set(load(ctx, "days", []));
      el.innerHTML = `<div class="label">${esc(o.label || "Habit")}</div><div class="mx-mid mx-tap"><div class="big"></div><div class="sub"></div></div><div class="mx-dots"></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub"), dots = el.querySelector(".mx-dots");
      const key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      const draw = () => { let s = 0; const d = new Date(); if (!days.has(key(d))) d.setDate(d.getDate() - 1); while (days.has(key(d))) { s++; d.setDate(d.getDate() - 1); }
        const done = days.has(today()); big.textContent = (done ? "✅ " : "⬜ ") + s; big.style.fontSize = Math.min(el.clientHeight * 0.3, 40) + "px"; sub.textContent = done ? "day streak · done today" : "day streak · tap when done";
        dots.innerHTML = Array.from({ length: 7 }, (_, i) => { const x = new Date(); x.setDate(x.getDate() - 6 + i); return `<i class="${days.has(key(x)) ? "on" : ""}"></i>`; }).join(""); };
      el.querySelector(".mx-mid").onclick = () => { const k = today(); if (days.has(k)) days.delete(k); else days.add(k); save(ctx, "days", [...days].slice(-400)); draw(); };
      draw();
    },
  });
  add("water", {
    title: "Water tracker", icon: "💧", cat: "Focus & habits", size: { w: 4, h: 2 },
    fields: [{ key: "goal", label: "Glasses per day", type: "number" }], defaults: { goal: 8 },
    mount(el, o, ctx) {
      const goal = clamp(num(o.goal, 8), 1, 20); let st = load(ctx, "s", { d: today(), n: 0 }); if (st.d !== today()) st = { d: today(), n: 0 };
      el.innerHTML = `<div class="label">Water</div><div class="mx-mid mx-tap"><div class="big"></div><div class="sub"></div></div><div class="mx-row"><button class="mx-b wide" data-d="-1">−</button><button class="mx-b wide" data-d="1">+ glass</button></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const draw = () => { big.textContent = "💧".repeat(Math.min(st.n, goal)) + "·".repeat(Math.max(0, goal - st.n)); big.style.fontSize = Math.min(el.clientHeight * 0.22, el.clientWidth / (goal * 1.1)) + "px"; big.style.letterSpacing = "2px"; sub.textContent = `${st.n} / ${goal} glasses` + (st.n >= goal ? " 🎉" : ""); };
      el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { st.n = Math.max(0, st.n + +b.dataset.d); st.d = today(); save(ctx, "s", st); draw(); });
      draw(); return onResize(el, draw);
    },
  });
  add("todo", {
    title: "Checklist", icon: "☑️", cat: "Focus & habits", size: { w: 4, h: 3 },
    fields: [{ key: "items", label: "Items (one per line)", type: "lines" }, { key: "label", label: "Title", type: "text" }], defaults: { items: "Reply to emails\nStand-up\nGym", label: "Today" },
    mount(el, o, ctx) {
      const items = lines(o.items).slice(0, 12); let done = new Set(load(ctx, "done", []));
      el.innerHTML = `<div class="label">${esc(o.label || "Checklist")}</div><div class="mx-list"></div><div class="mx-row"><button class="mx-b rst">Reset</button></div>`;
      const list = el.querySelector(".mx-list");
      const draw = () => { list.innerHTML = items.map((t, i) => `<div class="mx-item ${done.has(t) ? "done" : ""}" data-t="${esc(t)}"><b></b><span>${esc(t)}</span></div>`).join(""); [...list.children].forEach((c) => c.onclick = () => { const t = c.dataset.t; done.has(t) ? done.delete(t) : done.add(t); save(ctx, "done", [...done]); draw(); }); };
      el.querySelector(".rst").onclick = () => { done = new Set(); save(ctx, "done", []); draw(); }; draw();
    },
  });
  add("flashcards", {
    title: "Flash cards", icon: "🃏", cat: "Focus & habits", size: { w: 4, h: 2 },
    fields: [{ key: "cards", label: "Cards (one per line: question | answer)", type: "lines" }], defaults: { cards: "Capital of France? | Paris\nH2O is? | Water\n7 x 8? | 56" },
    mount(el, o) {
      const cards = lines(o.cards).map((l) => l.split("|").map((s) => s.trim())).filter((c) => c[0]); let i = 0, back = false;
      el.innerHTML = `<div class="label"></div><div class="mx-mid mx-tap"><div class="big" style="font-size:22px;white-space:normal"></div></div><div class="mx-row"><button class="mx-b nx">Next ›</button></div>`;
      const lab = el.querySelector(".label"), big = el.querySelector(".big");
      const draw = () => { if (!cards.length) { big.textContent = "Add cards in the options"; return; } lab.textContent = `Card ${i + 1} / ${cards.length} · ${back ? "answer" : "question"}`; big.textContent = back ? cards[i][1] || "?" : cards[i][0]; };
      el.querySelector(".mx-mid").onclick = () => { back = !back; draw(); }; el.querySelector(".nx").onclick = () => { i = (i + 1) % Math.max(1, cards.length); back = false; draw(); }; draw();
    },
  });
  add("scoreboard", {
    title: "Scoreboard", icon: "🏆", cat: "Focus & habits", size: { w: 4, h: 2 },
    fields: [{ key: "a", label: "Team 1", type: "text" }, { key: "b", label: "Team 2", type: "text" }], defaults: { a: "Us", b: "Them" },
    mount(el, o, ctx) {
      const sc = load(ctx, "s", [0, 0]);
      el.innerHTML = `<div class="label">Score</div><div class="mx-grid" style="grid-template-columns:1fr 1fr;flex:1;margin-top:4px">${[o.a, o.b].map((n, i) => `<div class="mx-mid"><small style="color:var(--muted)">${esc(n)}</small><b class="big sc"></b><div class="mx-row" style="margin:0"><button class="mx-b" data-i="${i}" data-d="-1">−</button><button class="mx-b" data-i="${i}" data-d="1">+</button></div></div>`).join("")}</div>`;
      const nodes = el.querySelectorAll(".sc"), draw = () => nodes.forEach((n, i) => { n.textContent = sc[i]; n.style.fontSize = Math.min(el.clientHeight * 0.3, 44) + "px"; });
      el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { sc[+b.dataset.i] = Math.max(0, sc[+b.dataset.i] + +b.dataset.d); save(ctx, "s", sc); draw(); }); draw();
    },
  });
  add("mood", {
    title: "Mood log", icon: "🙂", cat: "Focus & habits", size: { w: 4, h: 2 },
    mount(el, o, ctx) {
      const log = load(ctx, "log", {}), faces = ["😞", "😕", "😐", "🙂", "😄"];
      el.innerHTML = `<div class="label">How are you today?</div><div class="mx-row" style="flex:1;margin:0">${faces.map((f, i) => `<button class="mx-b" data-i="${i}" style="font-size:26px;background:none;border:0">${f}</button>`).join("")}</div><div class="sub" style="text-align:center"></div>`;
      const sub = el.querySelector(".sub"), draw = () => { const k = today(); el.querySelectorAll(".mx-b").forEach((b) => b.style.opacity = log[k] == null || log[k] === +b.dataset.i ? 1 : 0.35);
        sub.textContent = "last 7 days: " + Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const v = log[`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`]; return v == null ? "·" : faces[v]; }).join(" "); };
      el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { log[today()] = +b.dataset.i; save(ctx, "log", log); draw(); }); draw();
    },
  });
  // a stopwatch that keeps counting after a reload (start time is stored)
  function elapsed(key, title, icon, cat, size, live) {
    add(key, {
      title, icon, cat, size,
      mount(el, o, ctx) {
        let st = load(ctx, "t", { acc: 0, since: 0 });
        el.innerHTML = `<div class="label">${live ? '<span class="mx-hot">●</span> ' : ""}${esc(o.label || title)}</div><div class="mx-mid"><div class="big"></div><div class="sub"></div></div><div class="mx-row"><button class="mx-b go"></button><button class="mx-b rst">Reset</button></div>`;
        const big = el.querySelector(".big"), sub = el.querySelector(".sub"), go = el.querySelector(".go");
        const total = () => st.acc + (st.since ? (Date.now() - st.since) / 1000 : 0);
        const draw = () => { big._fit = 0; setBig(el, big, hms(total()), 0.3); go.textContent = st.since ? "Pause" : total() ? "Resume" : "Start"; sub.textContent = st.since ? "running" : "paused"; };
        go.onclick = () => { if (st.since) { st.acc = total(); st.since = 0; } else st.since = Date.now(); save(ctx, "t", st); draw(); };
        el.querySelector(".rst").onclick = () => { st = { acc: 0, since: 0 }; save(ctx, "t", st); draw(); };
        draw(); const iv = setInterval(draw, 1000); return () => clearInterval(iv);
      },
    });
  }
  elapsed("worktimer", "Work timer", "💼", "Focus & habits", { w: 3, h: 2 });
  add("stretch", {
    title: "Break reminder", icon: "🧘", cat: "Focus & habits", size: { w: 3, h: 2 },
    fields: [{ key: "every", label: "Remind me every (minutes)", type: "number" }], defaults: { every: 45 },
    mount(el, o) {
      const every = clamp(num(o.every, 45), 1, 240) * 60; let end = Date.now() + every * 1000, fired = false;
      el.innerHTML = `<div class="label">Break reminder</div><div class="mx-mid mx-tap"><div class="big"></div><div class="sub"></div></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const tick = () => { const s = (end - Date.now()) / 1000; if (s <= 0) { big.textContent = "Stand up!"; sub.textContent = "stretch, drink water · tap when done"; if (!fired) { fired = true; beep(3); flash(el); } big.style.fontSize = Math.min(el.clientHeight * 0.3, el.clientWidth * 0.16) + "px"; return; } big.textContent = hms(s); sub.textContent = "until the next break"; big.style.fontSize = Math.min(el.clientHeight * 0.3, el.clientWidth * 0.2) + "px"; };
      el.querySelector(".mx-mid").onclick = () => { unlock(); end = Date.now() + every * 1000; fired = false; tick(); };
      tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
    },
  });
  ticker("bedtime", "Bedtime", "🛏️", "Focus & habits", { w: 3, h: 2 }, [{ key: "at", label: "Bedtime (HH:MM)", type: "text", placeholder: "23:00" }], (o) => {
    const [h, m] = String(o.at || "23:00").split(":").map(Number), d = new Date(); const t = new Date(d); t.setHours(h || 0, m || 0, 0, 0); if (t < d) t.setDate(t.getDate() + 1);
    const s = (t - d) / 1000; return [hms(s), `until ${p2(h || 0)}:${p2(m || 0)}` + (s < 3600 ? " · wind down" : ""), "Bedtime", 0.34]; }, 1000, { at: "23:00" });
  add("alarm", {
    title: "Alarm", icon: "⏰", cat: "Focus & habits", size: { w: 3, h: 2 },
    fields: [{ key: "at", label: "Ring at (HH:MM)", type: "text", placeholder: "07:30" }], defaults: { at: "07:30" },
    mount(el, o) {
      const [h, m] = String(o.at || "07:30").split(":").map(Number); let on = false, ringing = false, iv2 = null;
      el.innerHTML = `<div class="label">Alarm</div><div class="mx-mid mx-tap"><div class="big"></div><div class="sub"></div></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const draw = () => { big.textContent = `${p2(h || 0)}:${p2(m || 0)}`; big.style.fontSize = Math.min(el.clientHeight * 0.34, el.clientWidth * 0.2) + "px"; sub.textContent = ringing ? "ringing · tap to stop" : on ? "armed · tap to turn off" : "off · tap to arm"; big.style.opacity = on ? 1 : 0.5; };
      el.querySelector(".mx-mid").onclick = () => { unlock(); if (ringing) { ringing = false; clearInterval(iv2); } else on = !on; el.classList.remove("mx-flash"); draw(); };
      const iv = setInterval(() => { const d = new Date(); if (on && !ringing && d.getHours() === (h || 0) && d.getMinutes() === (m || 0)) { ringing = true; on = false; flash(el); beep(5); iv2 = setInterval(() => beep(5), 5000); setTimeout(() => { ringing = false; clearInterval(iv2); draw(); }, 60000); draw(); } }, 1000);
      draw(); return () => { clearInterval(iv); clearInterval(iv2); };
    },
  });

  /* =====================================================================================================================
     FUN
     ===================================================================================================================== */
  // tap the card to roll something: fn(o) -> [big, sub]
  function tapper(key, title, icon, cat, size, fields, fn, defaults, first) {
    add(key, {
      title, icon, cat, size, fields, defaults,
      mount(el, o) {
        el.innerHTML = `<div class="label">${esc(o.label || title)}</div><div class="mx-mid mx-tap"><div class="big mx-spin"></div><div class="sub"></div></div>`;
        const big = el.querySelector(".big"), sub = el.querySelector(".sub"), box = el.querySelector(".mx-mid");
        const go = (init) => { const r = fn(o); big.style.transform = "rotateY(360deg) scale(1.1)"; setTimeout(() => { big.style.transform = ""; }, 400);
          big._fit = 0; big.style.whiteSpace = r[0].length > 12 ? "normal" : "nowrap"; setBig(el, big, String(r[0]), r[2] || 0.34); if (r[0].length > 12) big.style.fontSize = Math.min(el.clientHeight * 0.17, 26) + "px"; sub.textContent = r[1] || ""; };
        box.onclick = () => { if (navigator.vibrate) navigator.vibrate(8); go(); };
        big.textContent = first || "Tap"; sub.textContent = "tap to roll"; return onResize(el, () => { big._fit = 0; if (big.textContent !== (first || "Tap")) setBig(el, big, big.textContent, 0.34); });
      },
    });
  }
  tapper("dice", "Dice", "🎲", "Fun", { w: 3, h: 2 }, [{ key: "sides", label: "Sides", type: "select", options: [[4, "d4"], [6, "d6"], [8, "d8"], [10, "d10"], [12, "d12"], [20, "d20"], [100, "d100"]] }, { key: "count", label: "Number of dice", type: "number" }],
    (o) => { const n = clamp(num(o.count, 1), 1, 6), s = num(o.sides, 6), r = Array.from({ length: n }, () => 1 + rnd(s)); return [r.join(" + ") + (n > 1 ? ` = ${r.reduce((a, b) => a + b, 0)}` : ""), `${n}d${s}`]; }, { sides: 6, count: 1 }, "🎲");
  tapper("coin", "Coin flip", "🪙", "Fun", { w: 2, h: 2 }, [], () => { const h = rnd(2); return [h ? "Heads" : "Tails", h ? "🙂" : "🦅", 0.26]; }, undefined, "🪙");
  const M8 = ["It is certain", "Without a doubt", "Yes, definitely", "Most likely", "Outlook good", "Signs point to yes", "Ask again later", "Cannot predict now", "Concentrate and ask again", "Don't count on it", "My reply is no", "Very doubtful"];
  tapper("magic8", "Magic 8-ball", "🎱", "Fun", { w: 3, h: 2 }, [], () => [pick(M8), "think of a question, then tap", 0.2], undefined, "🎱");
  tapper("rps", "Rock paper scissors", "✊", "Fun", { w: 3, h: 2 }, [], (o, s) => { const a = ["✊ Rock", "✋ Paper", "✌️ Scissors"]; return [pick(a), "the PC picks for you", 0.22]; }, undefined, "✊✋✌️");
  tapper("randomnum", "Random number", "🔢", "Fun", { w: 3, h: 2 }, [{ key: "min", label: "From", type: "number" }, { key: "max", label: "To", type: "number" }],
    (o) => { const a = num(o.min, 1), b = num(o.max, 100), lo = Math.min(a, b), hi = Math.max(a, b); return [String(lo + rnd(hi - lo + 1)), `${lo} to ${hi}`]; }, { min: 1, max: 100 }, "?");
  tapper("wheel", "Decision wheel", "🎡", "Fun", { w: 4, h: 2 }, [{ key: "options", label: "Options (one per line)", type: "lines" }],
    (o) => { const l = lines(o.options); return [l.length ? pick(l) : "Add options", `${l.length} options`, 0.24]; }, { options: "Pizza\nSushi\nTacos\nCurry" }, "🎡");
  const QUOTES = ["Small steps every day add up.", "Done is better than perfect.", "Start where you are, use what you have.", "Focus on the next action, not the whole mountain.", "Slow is smooth, smooth is fast.", "You do not have to see the whole staircase.", "Make it work, make it right, make it fast.", "Consistency beats intensity.", "Rest is part of the work.", "Ship it, then improve it.", "The best time to start was yesterday. The next best is now.", "Curiosity is a superpower.", "Be kind to future you.", "What you do daily matters more than what you do rarely.", "Clear is better than clever.", "Every expert was once a beginner.", "One thing at a time.", "Progress, not perfection.", "Take a breath. Then the next step.", "Good things take time."];
  const rotator = (key, title, icon, cat, list, size) => add(key, {
    title, icon, cat, size, fields: [{ key: "mins", label: "Change every (minutes, 0 = only on tap)", type: "number" }], defaults: { mins: 10 },
    mount(el, o) {
      el.innerHTML = `<div class="label">${esc(title)}</div><div class="mx-mid mx-tap"><div class="big" style="font-size:18px;white-space:normal;line-height:1.25;font-weight:600"></div></div>`;
      const big = el.querySelector(".big"); let i = Math.floor(Date.now() / 864e5) % list.length;
      const draw = () => { big.textContent = list[i % list.length]; big.style.fontSize = clamp(Math.min(el.clientHeight * 0.2, el.clientWidth * 0.075), 13, 26) + "px"; };
      el.querySelector(".mx-mid").onclick = () => { i = (i + 1) % list.length; draw(); }; draw();
      const iv = num(o.mins, 10) > 0 ? setInterval(() => { i = (i + 1) % list.length; draw(); }, num(o.mins, 10) * 60000) : null; const un = onResize(el, draw); return () => { if (iv) clearInterval(iv); un(); };
    },
  });
  rotator("quote", "Daily quote", "💬", "Fun", QUOTES, { w: 4, h: 2 });
  rotator("fact", "Did you know?", "🧠", "Fun", ["Honey found in ancient Egyptian tombs was still edible.", "Octopuses have three hearts.", "A day on Venus is longer than a year on Venus.", "Bananas are berries; strawberries are not.", "Wombat droppings are cube-shaped.", "Sharks are older than trees.", "A group of flamingos is called a flamboyance.", "Sunlight takes about 8 minutes to reach the Earth.", "The first computer 'bug' was a real moth, found in 1947.", "Python is named after Monty Python, not the snake.", "Venus spins backwards compared to most planets.", "Your brain uses about 20% of your body's energy.", "Honeybees can recognise human faces.", "Lightning is hotter than the surface of the Sun.", "A cloud can weigh more than a million kilograms.", "The Eiffel Tower grows a few centimetres taller in summer heat."], { w: 4, h: 2 });
  rotator("dadjoke", "Dad joke", "🤡", "Fun", ["I only know 25 letters of the alphabet. I don't know y.", "Why don't scientists trust atoms? They make up everything.", "I used to hate facial hair, but then it grew on me.", "What do you call fake spaghetti? An impasta.", "Why did the scarecrow win an award? He was outstanding in his field.", "I'm reading a book about anti-gravity. It's impossible to put down.", "Why can't you give Elsa a balloon? She'll let it go.", "Did you hear about the claustrophobic astronaut? He just needed a bit of space.", "What do you call a bear with no teeth? A gummy bear.", "Why do programmers prefer dark mode? Because light attracts bugs.", "There are 10 kinds of people: those who know binary and those who don't.", "A SQL query walks into a bar, walks up to two tables and asks: can I join you?"], { w: 4, h: 2 });
  rotator("fortune", "Fortune cookie", "🥠", "Fun", ["A pleasant surprise is waiting for you.", "Your hard work is about to pay off.", "Someone is thinking of you today.", "A small decision today opens a big door.", "Good news will arrive soon.", "You will learn something useful this week.", "Trust your first idea.", "An old friend will get in touch.", "Today is a good day to start.", "Patience will be rewarded."], { w: 4, h: 2 });
  add("passgen", {
    title: "Password maker", icon: "🔑", cat: "Fun", size: { w: 4, h: 2 },
    fields: [{ key: "len", label: "Length", type: "number" }, { key: "symbols", label: "Include symbols", type: "bool" }], defaults: { len: 16, symbols: true },
    mount(el, o) {
      el.innerHTML = `<div class="label">Password maker</div><div class="mx-mid mx-tap"><div class="big" style="font-family:ui-monospace,Consolas,monospace;word-break:break-all;white-space:normal"></div><div class="sub">tap for a new one · generated on the phone</div></div>`;
      const big = el.querySelector(".big"), set = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789" + (o.symbols === false ? "" : "!@#$%&*?-_");
      const gen = () => { const n = clamp(num(o.len, 16), 6, 40); big.textContent = Array.from({ length: n }, () => set[rnd(set.length)]).join(""); big.style.fontSize = clamp(Math.min(el.clientWidth / (n * 0.34), el.clientHeight * 0.25), 12, 24) + "px"; };
      el.querySelector(".mx-mid").onclick = gen; gen(); return onResize(el, gen);
    },
  });
  add("teamsplit", {
    title: "Team splitter", icon: "👥", cat: "Fun", size: { w: 4, h: 2 },
    fields: [{ key: "names", label: "Players (one per line)", type: "lines" }], defaults: { names: "Ana\nBen\nChloe\nDev\nEli\nFay" },
    mount(el, o) {
      el.innerHTML = `<div class="label">Team splitter</div><div class="mx-grid mx-tap" style="grid-template-columns:1fr 1fr;flex:1;margin-top:6px"></div>`;
      const g = el.querySelector(".mx-grid"), names = lines(o.names);
      const go = () => { const a = [...names]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } const h = Math.ceil(a.length / 2);
        g.innerHTML = [a.slice(0, h), a.slice(h)].map((t, i) => `<div style="border-radius:12px;background:rgba(255,255,255,.07);padding:6px 8px;font-size:13px;overflow:hidden"><small style="color:var(--muted)">TEAM ${i + 1}</small><br>${t.map(esc).join("<br>")}</div>`).join(""); };
      g.onclick = go; go();
    },
  });
  tapper("colorpick", "Random colour", "🌈", "Fun", { w: 3, h: 2 }, [], () => { const c = "#" + Array.from({ length: 3 }, () => p2(rnd(256).toString(16))).join(""); return [c.toUpperCase(), "tap for another", 0.3]; }, undefined, "🌈");
  ticker("emojiday", "Emoji of the day", "😀", "Fun", { w: 2, h: 2 }, [], () => { const E = ["😀", "🦊", "🌵", "🚀", "🍕", "🎧", "🌻", "🐙", "🎯", "🍀", "🦉", "🌈", "🍉", "⚡", "🐢", "🎸", "🌊", "🦄", "🍩", "🪁"]; return [E[Math.floor(Date.now() / 864e5) % E.length], "today's mascot", "Emoji", 0.6]; }, 600000);

  /* =====================================================================================================================
     AMBIENT (animated backgrounds for a desk panel; paused in Battery saver)
     ===================================================================================================================== */
  function fx(key, title, icon, make) {
    add(key, {
      title, icon, cat: "Ambient", size: { w: 4, h: 2 },
      mount(el) {
        el.classList.add("mx-fxc"); el.innerHTML = `<canvas class="mx-fx"></canvas><div class="label">${esc(title)}</div>`;
        const cv = el.querySelector("canvas"), g = cv.getContext("2d"); let w = 0, h = 0, sim = null, raf = 0, last = 0, dead = false;
        const size = () => { const dpr = Math.min(window.devicePixelRatio || 1, 1.5); w = cv.width = Math.max(10, Math.round(el.clientWidth * dpr)); h = cv.height = Math.max(10, Math.round(el.clientHeight * dpr)); sim = make(g, w, h); };
        const loop = (t) => { if (dead) return; raf = requestAnimationFrame(loop); if (document.hidden || document.body.classList.contains("eco") || t - last < 40) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; try { sim(t / 1000, dt); } catch {} };
        size(); const un = onResize(el, size); raf = requestAnimationFrame(loop); return () => { dead = true; cancelAnimationFrame(raf); un(); };
      },
    });
  }
  fx("matrix", "Matrix rain", "🟩", (g, w, h) => { const fs = Math.max(10, Math.round(h / 12)), cols = Math.ceil(w / fs), y = Array.from({ length: cols }, () => Math.random() * -20), chars = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ0123456789";
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h); return () => { g.fillStyle = "rgba(0,0,0,.13)"; g.fillRect(0, 0, w, h); g.font = fs + "px monospace";
      for (let i = 0; i < cols; i++) { g.fillStyle = Math.random() < 0.06 ? "#d8ffd8" : "#25d366"; g.fillText(chars[rnd(chars.length)], i * fs, y[i] * fs); if (y[i] * fs > h && Math.random() > 0.96) y[i] = 0; y[i] += 1; } }; });
  fx("starfield", "Starfield", "✨", (g, w, h) => { const S = Array.from({ length: 140 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
    return (t, dt) => { g.fillStyle = "#04060f"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; for (const s of S) { s.z -= dt * 0.25; if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; }
      const px = (s.x / s.z) * (w / 4) + w / 2, py = (s.y / s.z) * (h / 4) + h / 2, r = Math.max(0.6, (1 - s.z) * 2.6); g.globalAlpha = 1 - s.z * 0.7; g.beginPath(); g.arc(px, py, r, 0, 6.3); g.fill(); } g.globalAlpha = 1; }; });
  fx("aurora", "Aurora", "🌌", (g, w, h) => (t) => { g.fillStyle = "#050818"; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    for (let b = 0; b < 4; b++) { const hue = 120 + b * 50, base = h * (0.35 + b * 0.08); const gr = g.createLinearGradient(0, base - h * 0.35, 0, base + h * 0.2); gr.addColorStop(0, `hsla(${hue},90%,60%,0)`); gr.addColorStop(0.5, `hsla(${hue},90%,60%,.28)`); gr.addColorStop(1, `hsla(${hue},90%,60%,0)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 12) g.lineTo(x, base + Math.sin(x / w * 5 + t * 0.5 + b) * h * 0.12 + Math.sin(x / w * 11 - t * 0.7) * h * 0.05); g.lineTo(w, h); g.fill(); } g.globalCompositeOperation = "source-over"; });
  fx("fireplace", "Fireplace", "🔥", (g, w, h) => { const P = []; return (t, dt) => { g.fillStyle = "#120805"; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) P.push({ x: w * (0.3 + Math.random() * 0.4), y: h, vx: (Math.random() - 0.5) * w * 0.05, vy: -h * (0.25 + Math.random() * 0.35), l: 1 });
      g.globalCompositeOperation = "lighter"; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.l -= dt * 0.9; p.x += p.vx * dt + Math.sin(t * 4 + i) * 0.4; p.y += p.vy * dt; if (p.l <= 0) { P.splice(i, 1); continue; }
        const r = h * 0.16 * p.l + 3, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, `rgba(255,${Math.round(180 * p.l)},40,${0.5 * p.l})`); gr.addColorStop(1, "rgba(255,40,0,0)"); g.fillStyle = gr; g.fillRect(p.x - r, p.y - r, r * 2, r * 2); } g.globalCompositeOperation = "source-over"; }; });
  fx("lavalamp", "Lava lamp", "🫧", (g, w, h) => { const B = Array.from({ length: 6 }, (_, i) => ({ x: Math.random() * w, y: Math.random() * h, r: h * (0.2 + Math.random() * 0.15), s: 0.2 + Math.random() * 0.3, p: i * 1.7, hue: [330, 20, 280, 350, 40, 310][i] }));
    return (t) => { g.fillStyle = "#12061a"; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "lighter"; for (const b of B) { const x = b.x + Math.sin(t * b.s + b.p) * w * 0.25, y = h / 2 + Math.sin(t * b.s * 1.3 + b.p * 2) * h * 0.5; const gr = g.createRadialGradient(x, y, 0, x, y, b.r); gr.addColorStop(0, `hsla(${b.hue},95%,60%,.75)`); gr.addColorStop(1, `hsla(${b.hue},95%,50%,0)`); g.fillStyle = gr; g.fillRect(x - b.r, y - b.r, b.r * 2, b.r * 2); } g.globalCompositeOperation = "source-over"; }; });
  fx("waves", "Ocean waves", "🌊", (g, w, h) => (t) => { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#0b2540"); bg.addColorStop(1, "#06121f"); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(${40 + k * 20},${120 + k * 25},${200 + k * 12},${0.22 + k * 0.08})`; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 10) g.lineTo(x, h * (0.45 + k * 0.1) + Math.sin(x / w * (4 + k) + t * (0.6 + k * 0.25)) * h * 0.06); g.lineTo(w, h); g.fill(); } });
  fx("rainfx", "Rain on glass", "🌧️", (g, w, h) => { const D = Array.from({ length: 70 }, () => ({ x: Math.random() * w, y: Math.random() * h, v: 0.5 + Math.random(), l: 8 + Math.random() * 14 }));
    return (t, dt) => { g.fillStyle = "#0a1220"; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(160,200,255,.45)"; g.lineWidth = 1.3; g.beginPath(); for (const d of D) { d.y += d.v * h * dt * 1.1; d.x -= d.v * 12 * dt; if (d.y > h) { d.y = -20; d.x = Math.random() * w; } g.moveTo(d.x, d.y); g.lineTo(d.x - 2, d.y + d.l); } g.stroke(); }; });
  fx("fireflies", "Fireflies", "🪲", (g, w, h) => { const F = Array.from({ length: 24 }, () => ({ x: Math.random() * w, y: Math.random() * h, a: Math.random() * 6.3, s: 6 + Math.random() * 14, p: Math.random() * 6 }));
    return (t, dt) => { g.fillStyle = "#050a08"; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "lighter"; for (const f of F) { f.a += (Math.random() - 0.5) * dt * 3; f.x = (f.x + Math.cos(f.a) * f.s * dt + w) % w; f.y = (f.y + Math.sin(f.a) * f.s * dt + h) % h; const o = 0.5 + 0.5 * Math.sin(t * 1.6 + f.p), r = 9 + o * 7, gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); gr.addColorStop(0, `rgba(210,255,120,${0.9 * o})`); gr.addColorStop(1, "rgba(120,255,60,0)"); g.fillStyle = gr; g.fillRect(f.x - r, f.y - r, r * 2, r * 2); } g.globalCompositeOperation = "source-over"; }; });
  fx("snowfx", "Snowfall", "❄️", (g, w, h) => { const S = Array.from({ length: 60 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6, v: 0.04 + Math.random() * 0.1, p: Math.random() * 6 }));
    return (t, dt) => { g.fillStyle = "#0d1626"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(255,255,255,.85)"; for (const s of S) { s.y += s.v * h * dt * 2; if (s.y > h) { s.y = -4; s.x = Math.random() * w; } g.beginPath(); g.arc(s.x + Math.sin(t + s.p) * 12, s.y, s.r, 0, 6.3); g.fill(); } }; });
  fx("bubbles", "Bubbles", "🫧", (g, w, h) => { const B = Array.from({ length: 22 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 4 + Math.random() * 16, v: 0.05 + Math.random() * 0.12 }));
    return (t, dt) => { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#0a3a5c"); bg.addColorStop(1, "#06182a"); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(190,230,255,.55)"; g.lineWidth = 1.4; for (const b of B) { b.y -= b.v * h * dt * 2; if (b.y < -20) { b.y = h + 20; b.x = Math.random() * w; } g.beginPath(); g.arc(b.x + Math.sin(t + b.r) * 6, b.y, b.r, 0, 6.3); g.stroke(); g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.arc(b.x + Math.sin(t + b.r) * 6 - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.22, 0, 6.3); g.fill(); } }; });

  /* =====================================================================================================================
     TOOLS
     ===================================================================================================================== */
  function evalExpr(src) {   // a tiny calculator parser: + - * / ( ) and %, no eval()
    const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s/g, ""); let i = 0;
    const exp = () => { let v = term(); while (s[i] === "+" || s[i] === "-") v = s[i++] === "+" ? v + term() : v - term(); return v; };
    const term = () => { let v = fac(); while (s[i] === "*" || s[i] === "/") v = s[i++] === "*" ? v * fac() : v / fac(); return v; };
    const fac = () => { if (s[i] === "-") { i++; return -fac(); } if (s[i] === "(") { i++; const v = exp(); if (s[i] === ")") i++; return v; }
      const m = /^\d*\.?\d+/.exec(s.slice(i)); if (!m) throw new Error("x"); i += m[0].length; let v = parseFloat(m[0]); while (s[i] === "%") { i++; v /= 100; } return v; };
    const v = exp(); if (i < s.length) throw new Error("x"); return v;
  }
  add("calc", {
    title: "Calculator", icon: "🧮", cat: "Tools", size: { w: 3, h: 4 },
    mount(el) {
      const keys = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="]; let ex = "";
      el.innerHTML = `<div class="mx-disp"></div><div class="mx-calc">${keys.map((k) => `<button class="mx-b ${k === "=" ? "on" : ""}">${k}</button>`).join("")}</div>`;
      const disp = el.querySelector(".mx-disp"), show = () => (disp.textContent = ex || "0");
      el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { const k = b.textContent;
        if (k === "C") ex = ""; else if (k === "⌫") ex = ex.slice(0, -1); else if (k === "=") { try { const v = evalExpr(ex); ex = String(+v.toPrecision(12)); } catch { ex = "Error"; } } else { if (ex === "Error") ex = ""; ex += k; } show(); });
      show();
    },
  });
  const UNITS = { Length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 }, Weight: { g: 0.001, kg: 1, oz: 0.028349523, lb: 0.45359237 }, Speed: { "km/h": 1 / 3.6, mph: 0.44704, "m/s": 1, kn: 0.514444 }, Volume: { ml: 0.001, l: 1, "fl oz": 0.0295735, cup: 0.2365882, gal: 3.785411784 }, Data: { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 }, Temp: { "°C": 1, "°F": 1, K: 1 } };
  add("unitconv", {
    title: "Unit converter", icon: "📏", cat: "Tools", size: { w: 4, h: 2 },
    fields: [{ key: "kind", label: "Type", type: "select", options: Object.keys(UNITS).map((k) => [k, k]) }], defaults: { kind: "Length" },
    mount(el, o) {
      const kind = UNITS[o.kind] ? o.kind : "Length", u = Object.keys(UNITS[kind]), opt = (sel) => u.map((x, i) => `<option ${i === sel ? "selected" : ""}>${x}</option>`).join("");
      el.innerHTML = `<div class="label">${kind} converter</div><div class="mx-grid" style="grid-template-columns:1fr 1fr;margin-top:6px"><input class="mx-in a" type="number" inputmode="decimal" value="1"><div class="mx-in r" style="display:flex;align-items:center;overflow:hidden"></div><select class="mx-in f">${opt(Math.min(2, u.length - 1))}</select><select class="mx-in t">${opt(Math.min(3, u.length - 1))}</select></div>`;
      const a = el.querySelector(".a"), r = el.querySelector(".r"), f = el.querySelector(".f"), t = el.querySelector(".t");
      const conv = () => { const v = parseFloat(a.value); if (!Number.isFinite(v)) { r.textContent = "–"; return; } let out;
        if (kind === "Temp") { const c = f.value === "°F" ? (v - 32) / 1.8 : f.value === "K" ? v - 273.15 : v; out = t.value === "°F" ? c * 1.8 + 32 : t.value === "K" ? c + 273.15 : c; } else out = (v * UNITS[kind][f.value]) / UNITS[kind][t.value];
        r.textContent = String(+out.toPrecision(7)); };
      [a, f, t].forEach((n) => (n.oninput = n.onchange = conv)); conv();
    },
  });
  add("tipcalc", {
    title: "Tip calculator", icon: "🧾", cat: "Tools", size: { w: 4, h: 2 },
    fields: [{ key: "tip", label: "Tip %", type: "number" }, { key: "people", label: "People", type: "number" }], defaults: { tip: 15, people: 2 },
    mount(el, o) {
      el.innerHTML = `<div class="label">Tip &amp; split</div><div class="mx-grid" style="grid-template-columns:1fr 1fr 1fr;margin-top:6px"><input class="mx-in b" type="number" inputmode="decimal" placeholder="Bill"><input class="mx-in t" type="number" inputmode="decimal" value="${num(o.tip, 15)}"><input class="mx-in p" type="number" inputmode="numeric" value="${num(o.people, 2)}"></div><div class="mx-mid"><div class="big"></div><div class="sub"></div></div>`;
      const b = el.querySelector(".b"), t = el.querySelector(".t"), p = el.querySelector(".p"), big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const go = () => { const bill = parseFloat(b.value) || 0, tip = bill * (parseFloat(t.value) || 0) / 100, n = Math.max(1, parseInt(p.value) || 1); big.textContent = (((bill + tip) / n) || 0).toFixed(2); big.style.fontSize = Math.min(el.clientHeight * 0.26, 36) + "px"; sub.textContent = `per person · tip ${tip.toFixed(2)} · total ${(bill + tip).toFixed(2)}`; };
      [b, t, p].forEach((n) => (n.oninput = go)); go();
    },
  });
  const MORSE = { a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..", 0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----." };
  add("morse", {
    title: "Morse translator", icon: "📡", cat: "Tools", size: { w: 4, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">Morse code</div><input class="mx-in" placeholder="Type something" style="margin-top:6px"><div class="mx-mid"><div class="big" style="font-family:ui-monospace,Consolas,monospace;white-space:normal;word-break:break-all;font-size:20px"></div></div>`;
      const i = el.querySelector("input"), big = el.querySelector(".big"); i.oninput = () => { big.textContent = [...i.value.toLowerCase()].map((c) => (c === " " ? "/" : MORSE[c] || "")).filter(Boolean).join(" ") || "·−·"; }; i.oninput();
    },
  });
  add("phonebattery", {
    title: "Phone battery", icon: "📱", cat: "Tools", size: { w: 2, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">This phone</div><div class="mx-mid"><div class="big">–</div><div class="sub">checking…</div><div class="mx-bar" style="margin-top:6px"><i></i></div></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub"), bar = el.querySelector(".mx-bar i"); let b = null;
      const draw = () => { const p = Math.round(b.level * 100); big.textContent = p + "%"; big.style.fontSize = Math.min(el.clientHeight * 0.3, 42) + "px"; sub.textContent = b.charging ? "⚡ charging" : "on battery"; bar.style.width = p + "%"; el.style.setProperty("--c", p <= 20 && !b.charging ? "var(--bad)" : "var(--ok)"); };
      if (navigator.getBattery) navigator.getBattery().then((x) => { b = x; draw(); x.addEventListener("levelchange", draw); x.addEventListener("chargingchange", draw); }).catch(() => (sub.textContent = "not available"));
      else sub.textContent = "this browser hides it";
    },
  });
  add("latency", {
    title: "Phone ↔ PC ping", icon: "📶", cat: "Tools", size: { w: 3, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">Ping to the PC</div><div class="mx-mid"><div class="big">–</div><div class="sub"></div></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub"), hist = []; let dead = false;
      const probe = async () => { const t = performance.now(); try { await fetch("/api/health", { cache: "no-store" }); hist.push(performance.now() - t); } catch { hist.push(null); } if (hist.length > 20) hist.shift(); if (dead) return;
        const ok = hist.filter((x) => x != null), last = hist[hist.length - 1];
        big.textContent = last == null ? "offline" : Math.round(last) + " ms"; big.className = "big " + (last == null ? "mx-hot" : last < 40 ? "mx-ok" : last < 120 ? "mx-warn" : "mx-hot"); big.style.fontSize = Math.min(el.clientHeight * 0.3, el.clientWidth * 0.18) + "px";
        sub.textContent = ok.length ? `avg ${Math.round(ok.reduce((a, b) => a + b, 0) / ok.length)} · best ${Math.round(Math.min(...ok))} · worst ${Math.round(Math.max(...ok))}` : ""; };
      probe(); const iv = setInterval(probe, 3000); return () => { dead = true; clearInterval(iv); };
    },
  });
  ticker("connection", "Connection", "🛜", "Tools", { w: 3, h: 2 }, [], () => { const c = navigator.connection || {}; return [navigator.onLine ? (c.effectiveType || "online").toUpperCase() : "OFFLINE", navigator.onLine ? [c.downlink ? c.downlink + " Mbps" : "", c.rtt ? c.rtt + " ms rtt" : "", c.saveData ? "data saver" : ""].filter(Boolean).join(" · ") || "phone network" : "the phone has no network", "Phone network", 0.3]; }, 4000);
  ticker("phoneinfo", "Phone info", "ℹ️", "Tools", { w: 4, h: 2 }, [], () => [`${screen.width}×${screen.height}`, `${window.innerWidth}×${window.innerHeight} view · ${window.devicePixelRatio}x · ${matchMedia("(display-mode: standalone)").matches ? "installed app" : "in the browser"}`, "This phone", 0.3], 5000);

  /* =====================================================================================================================
     MORE PC STATUS (these read the PC's live numbers)
     ===================================================================================================================== */
  const bps = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + " GB/s" : n >= 1e6 ? (n / 1e6).toFixed(1) + " MB/s" : n >= 1e3 ? Math.round(n / 1e3) + " KB/s" : Math.round(n) + " B/s");
  const sz = (b) => (b >= 1e12 ? (b / 1e12).toFixed(2) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.round(b / 1e3) + " KB");
  const heat = (p) => (p >= 90 ? "var(--bad)" : p >= 70 ? "var(--warn)" : "var(--ok)");
  // big number card for one PC value: read(m, o) -> { big, sub, pct?, color? } or null
  function stat(key, title, icon, size, read, cat, extra) {
    add(key, {
      title, icon, cat: cat || "PC status", size, ...(extra || {}),
      mount(el, o) { el._opts = o; el.innerHTML = `<div class="label">${esc(o.label || title)}</div><div class="mx-mid"><div class="big">–</div><div class="sub">waiting…</div><div class="mx-bar" style="margin-top:6px"><i></i></div></div>`; },
      update(m, el) {
        const r = read(m, el._st || (el._st = {}), el); const big = el.querySelector(".big"), sub = el.querySelector(".sub"), bar = el.querySelector(".mx-bar");
        if (!r) { big.textContent = "–"; sub.textContent = "not available"; bar.style.display = "none"; return; }
        setBig(el, big, String(r.big), 0.3); big.style.color = r.color && r.pct == null ? r.color : ""; sub.textContent = r.sub || "";
        bar.style.display = r.pct == null ? "none" : ""; if (r.pct != null) { bar.firstChild.style.width = clamp(r.pct, 0, 100) + "%"; el.style.setProperty("--c", r.color || heat(r.pct)); }
      },
    });
  }
  stat("cpubig", "CPU load", "🧠", { w: 2, h: 2 }, (m) => ({ big: Math.round(m.cpu.percent) + "%", sub: `${m.cpu.cores.length} cores`, pct: m.cpu.percent }));
  stat("rambig", "Memory used", "💾", { w: 2, h: 2 }, (m) => ({ big: Math.round(m.ram.percent) + "%", sub: `${m.ram.used_gb} of ${m.ram.total_gb} GB`, pct: m.ram.percent }));
  stat("cpufreq", "CPU speed", "⚡", { w: 2, h: 2 }, (m) => m.cpu.freq_mhz ? { big: (m.cpu.freq_mhz / 1000).toFixed(2), sub: "GHz" } : null);
  stat("uptime", "PC uptime", "⏰", { w: 3, h: 2 }, (m) => { const s = m.uptime_s, d = Math.floor(s / 86400); return { big: d ? `${d}d ${Math.floor((s % 86400) / 3600)}h` : hms(s), sub: "since the last restart" }; });
  stat("gputemp", "GPU temperature", "🌡️", { w: 2, h: 2 }, (m) => m.gpu ? { big: Math.round(m.gpu.temp) + "°C", sub: m.gpu.name || "GPU", pct: (m.gpu.temp / 95) * 100 } : null, "Gaming");
  stat("gpuload", "GPU load", "🎮", { w: 2, h: 2 }, (m) => m.gpu ? { big: Math.round(m.gpu.percent) + "%", sub: m.gpu.name || "GPU", pct: m.gpu.percent } : null, "Gaming");
  stat("vram", "Video memory", "🧩", { w: 2, h: 2 }, (m) => m.gpu ? { big: (m.gpu.mem_used_mb / 1024).toFixed(1), sub: `of ${(m.gpu.mem_total_mb / 1024).toFixed(0)} GB VRAM`, pct: (m.gpu.mem_used_mb / m.gpu.mem_total_mb) * 100 } : null, "Gaming");
  stat("netdown", "Download speed", "⬇️", { w: 2, h: 2 }, (m) => ({ big: bps(m.net.down_bps), sub: "download", color: "var(--accent)" }));
  stat("netup", "Upload speed", "⬆️", { w: 2, h: 2 }, (m) => ({ big: bps(m.net.up_bps), sub: "upload", color: "var(--warn)" }));
  stat("netsession", "Data used", "📦", { w: 3, h: 2 }, (m, o) => { const t = m.ts || Date.now() / 1000; if (o.t) { const dt = Math.min(5, t - o.t); o.d = (o.d || 0) + m.net.down_bps * dt; o.u = (o.u || 0) + m.net.up_bps * dt; } o.t = t; return { big: sz(o.d || 0), sub: `down · ${sz(o.u || 0)} up since this page opened` }; });
  stat("diskfree", "Disk free", "🗄️", { w: 2, h: 2 }, (m) => { const d = m.disks && m.disks[0]; return d ? { big: (d.total_gb - d.used_gb).toFixed(0), sub: `GB free on ${d.mount}`, pct: d.percent } : null; });
  stat("topproc", "Busiest app", "🔥", { w: 3, h: 2 }, (m) => { const p = m.processes && m.processes[0]; return p ? { big: p.name.replace(/\.exe$/i, ""), sub: `${p.cpu}% of the CPU` } : null; });
  stat("topmem", "Memory hog", "🐘", { w: 3, h: 2 }, (m) => { const p = m.processes_mem && m.processes_mem[0]; return p ? { big: p.name.replace(/\.exe$/i, ""), sub: `${p.mem}% of the memory` } : null; });
  stat("batterybig", "PC battery %", "🔋", { w: 2, h: 2 }, (m) => m.battery ? { big: Math.round(m.battery.percent) + "%", sub: m.battery.plugged ? "⚡ charging" : "on battery", pct: m.battery.percent, color: m.battery.percent <= 20 && !m.battery.plugged ? "var(--bad)" : "var(--ok)" } : null);
  stat("cpualert", "CPU alert", "🚨", { w: 3, h: 2 }, (m, st, el) => { const lim = clamp(num(el._opts.limit, 90), 10, 100), hot = m.cpu.percent >= lim; if (hot && !st.hot) { flash(el); beep(2); } st.hot = hot; return { big: hot ? "HIGH" : "OK", sub: `CPU ${Math.round(m.cpu.percent)}% · alert at ${lim}%`, color: hot ? "var(--bad)" : "var(--ok)" }; }, "PC status",
    { fields: [{ key: "limit", label: "Alert when the CPU is above (%)", type: "number" }], defaults: { limit: 90 } });
  stat("statusdot", "PC health", "🩺", { w: 3, h: 2 }, (m) => { const v = [m.cpu.percent, m.ram.percent, m.gpu ? m.gpu.percent : 0, m.disks && m.disks.length ? Math.max(...m.disks.map((d) => d.percent)) : 0], w = Math.max(...v); return { big: w >= 90 ? "● Busy" : w >= 70 ? "● Warm" : "● Healthy", sub: `CPU ${Math.round(v[0])} · RAM ${Math.round(v[1])}${m.gpu ? " · GPU " + Math.round(v[2]) : ""} · disk ${Math.round(v[3])}%`, color: heat(w) }; });
  stat("hostinfo", "This PC", "🖥️", { w: 4, h: 2 }, (m) => ({ big: m.host || "PC", sub: `${m.os || ""} · ${m.cpu.cores.length} cores · ${m.ram.total_gb} GB memory` }));
  add("cores", {
    title: "CPU cores", icon: "🧬", cat: "PC status", size: { w: 4, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">CPU cores</div><div class="mx-grid" style="flex:1;margin-top:6px;align-items:end"></div>`; },
    update(m, el) { const g = el.querySelector(".mx-grid"), n = m.cpu.cores.length; if (g.children.length !== n) { g.style.gridTemplateColumns = `repeat(${n},1fr)`; g.innerHTML = m.cpu.cores.map(() => `<div style="height:100%;display:flex;align-items:flex-end;background:rgba(255,255,255,.06);border-radius:5px;overflow:hidden"><i style="display:block;width:100%;border-radius:5px"></i></div>`).join(""); }
      m.cpu.cores.forEach((p, i) => { const b = g.children[i].firstChild; b.style.height = Math.max(3, p) + "%"; b.style.background = heat(p); }); },
  });
  add("loadbars", {
    title: "Load bars", icon: "📶", cat: "PC status", size: { w: 4, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">Load</div><div class="mx-list" style="justify-content:space-around">${["CPU", "Memory", "GPU"].map((n) => `<div><div class="sub" style="display:flex;justify-content:space-between;margin:0 0 2px"><span>${n}</span><span class="v"></span></div><div class="mx-bar"><i></i></div></div>`).join("")}</div>`; },
    update(m, el) { const v = [m.cpu.percent, m.ram.percent, m.gpu ? m.gpu.percent : null]; [...el.querySelector(".mx-list").children].forEach((row, i) => { const p = v[i]; row.querySelector(".v").textContent = p == null ? "n/a" : Math.round(p) + "%"; const b = row.querySelector("i"); b.style.width = (p || 0) + "%"; b.style.setProperty("--c", heat(p || 0)); }); },
  });
  add("overview", {
    title: "Quick overview", icon: "📋", cat: "PC status", size: { w: 6, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">PC at a glance</div><div class="mx-grid" style="grid-template-columns:repeat(4,1fr);flex:1;margin-top:6px">${["CPU", "Memory", "Network", "Uptime"].map((n) => `<div class="mx-mid" style="background:rgba(255,255,255,.06);border-radius:12px"><b class="v" style="font-size:20px">–</b><small style="color:var(--muted)">${n}</small></div>`).join("")}</div>`; },
    update(m, el) { const v = el.querySelectorAll(".v"), d = Math.floor(m.uptime_s / 86400); v[0].textContent = Math.round(m.cpu.percent) + "%"; v[1].textContent = Math.round(m.ram.percent) + "%"; v[2].textContent = "↓" + bps(m.net.down_bps).replace(/ .*/, ""); v[3].textContent = d ? d + "d" : hms(m.uptime_s).slice(0, -3) + "h"; },
  });

  /* =====================================================================================================================
     GAMING
     ===================================================================================================================== */
  elapsed("sessiontimer", "Play time", "🕹️", "Gaming", { w: 4, h: 2 });
  elapsed("streamtimer", "Stream timer", "🔴", "Gaming", { w: 3, h: 2 }, true);
  add("kda", {
    title: "K / D / A tracker", icon: "⚔️", cat: "Gaming", size: { w: 4, h: 2 },
    mount(el, o, ctx) {
      const v = load(ctx, "v", [0, 0, 0]), names = ["Kills", "Deaths", "Assists"];
      el.innerHTML = `<div class="label">K / D / A <span class="sub" style="display:inline;margin-left:6px"></span></div><div class="mx-grid" style="grid-template-columns:repeat(3,1fr);flex:1;margin-top:4px">${names.map((n, i) => `<div class="mx-mid mx-tap" data-i="${i}" style="background:rgba(255,255,255,.07);border-radius:12px"><b class="big n" style="font-size:30px"></b><small style="color:var(--muted)">${n}</small></div>`).join("")}</div><div class="mx-row"><button class="mx-b undo">Undo</button><button class="mx-b rst">New match</button></div>`;
      const n = el.querySelectorAll(".n"), sub = el.querySelector(".label .sub"); let last = -1;
      const draw = () => { n.forEach((x, i) => (x.textContent = v[i])); sub.textContent = `KDA ${((v[0] + v[2]) / Math.max(1, v[1])).toFixed(2)}`; };
      el.querySelectorAll(".mx-tap").forEach((c) => c.onclick = () => { const i = +c.dataset.i; v[i]++; last = i; save(ctx, "v", v); draw(); });
      el.querySelector(".undo").onclick = () => { if (last >= 0 && v[last] > 0) v[last]--; save(ctx, "v", v); draw(); }; el.querySelector(".rst").onclick = () => { v.fill(0); save(ctx, "v", v); draw(); }; draw();
    },
  });
  add("winloss", {
    title: "Win / loss streak", icon: "🏅", cat: "Gaming", size: { w: 4, h: 2 },
    mount(el, o, ctx) {
      const log = load(ctx, "log", []);
      el.innerHTML = `<div class="label">Wins &amp; losses</div><div class="mx-mid"><div class="big"></div><div class="sub"></div></div><div class="mx-dots"></div><div class="mx-row"><button class="mx-b w" style="color:var(--ok)">Win</button><button class="mx-b l" style="color:var(--bad)">Loss</button><button class="mx-b u">Undo</button></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub"), dots = el.querySelector(".mx-dots");
      const draw = () => { const w = log.filter((x) => x).length, l = log.length - w; let s = 0; for (let i = log.length - 1; i >= 0 && log[i] === log[log.length - 1]; i--) s++;
        big.textContent = `${w} – ${l}`; big.style.fontSize = Math.min(el.clientHeight * 0.26, 34) + "px"; sub.textContent = log.length ? `${s} ${log[log.length - 1] ? "win" : "loss"} streak · ${Math.round((w / log.length) * 100)}% win rate` : "log your games";
        dots.innerHTML = log.slice(-12).map((x) => `<i class="on" style="--c:${x ? "var(--ok)" : "var(--bad)"}"></i>`).join(""); };
      const push = (x) => { log.push(x); save(ctx, "log", log.slice(-200)); draw(); };
      el.querySelector(".w").onclick = () => push(true); el.querySelector(".l").onclick = () => push(false); el.querySelector(".u").onclick = () => { log.pop(); save(ctx, "log", log); draw(); }; draw();
    },
  });
  presetTimer("cooldowns", "Respawn timers", "⏲️", "Gaming", { w: 4, h: 2 }, "0:30,1:00,2:00,5:00,8:00");
  presetTimer("roundtimer", "Round / bomb timer", "💣", "Gaming", { w: 4, h: 2 }, "0:40,1:15,1:55,2:00");
  tapper("randpick", "Map / loadout picker", "🗺️", "Gaming", { w: 4, h: 2 }, [{ key: "options", label: "Maps, heroes or loadouts (one per line)", type: "lines" }],
    (o) => { const l = lines(o.options); return [l.length ? pick(l) : "Add options", `${l.length} to pick from`, 0.24]; }, { options: "Dust\nMirage\nInferno\nNuke\nAncient" }, "🗺️");
  add("lp", {
    title: "Rank points", icon: "📈", cat: "Gaming", size: { w: 3, h: 2 },
    fields: [{ key: "label", label: "Game / rank", type: "text", placeholder: "Gold II" }, { key: "step", label: "Points per game", type: "number" }], defaults: { step: 20 },
    mount(el, o, ctx) {
      let v = load(ctx, "v", 0), start = load(ctx, "start", 0); const st = num(o.step, 20);
      el.innerHTML = `<div class="label">${esc(o.label || "Rank points")}</div><div class="mx-mid"><div class="big"></div><div class="sub"></div></div><div class="mx-row"><button class="mx-b wide" data-d="-1">− Loss</button><button class="mx-b wide" data-d="1">+ Win</button></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const draw = () => { big._fit = 0; setBig(el, big, String(v), 0.3); const d = v - start; sub.textContent = `${d >= 0 ? "+" : ""}${d} this session`; sub.className = "sub " + (d >= 0 ? "mx-ok" : "mx-hot"); };
      el.querySelectorAll(".mx-b").forEach((b) => b.onclick = () => { v += st * +b.dataset.d; save(ctx, "v", v); draw(); }); draw(); return onResize(el, draw);
    },
  });
  add("cheatsheet", {
    title: "Cheat sheet", icon: "📝", cat: "Gaming", size: { w: 4, h: 3 },
    fields: [{ key: "label", label: "Title", type: "text" }, { key: "items", label: "Lines (one per line, e.g. keybinds or build orders)", type: "lines" }],
    defaults: { label: "Keybinds", items: "Q  Ability 1\nE  Ability 2\nShift  Sprint\nCtrl  Crouch\nTab  Scoreboard" },
    mount(el, o) {
      el.innerHTML = `<div class="label">${esc(o.label || "Cheat sheet")}</div><div class="mx-list">${lines(o.items).map((l) => `<div class="mx-item" style="cursor:default"><span style="white-space:pre-wrap">${esc(l)}</span></div>`).join("")}</div>`;
    },
  });
})();
