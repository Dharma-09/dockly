/* Widget registry. Each widget:
     { title, icon, size:{w,h}, defaults?, fields?, mount(el, opts, ctx) -> cleanup?, update?(metrics, el) }
   - `fields` describes the friendly options form in the Settings editor.
   - `mount` may return a cleanup function (panel.js calls it before re-rendering).
   To add a new widget: add an entry here, then it shows up in the settings editor too. */
(function () {
  const HIST = 60; // samples kept per sparkline (1/s -> last minute)
  const C = 2 * Math.PI * 42; // ring circumference (r = 42 in a 100x100 viewBox)

  // Escape anything that ends up in innerHTML (labels from config, process names from the PC...).
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  window.DOCKLY_ESC = esc;

  const fmtBytes = (b) => {
    const u = ["B/s", "KB/s", "MB/s", "GB/s"]; let i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return `${b.toFixed(i ? 1 : 0)} ${u[i]}`;
  };
  const level = (p) => (p >= 90 ? "bad" : p >= 70 ? "warn" : "");
  const bar = (p) => `<div class="bar ${level(p)}"><div style="width:${Math.min(100, p)}%"></div></div>`;
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const push = (arr, v) => { arr.push(v); if (arr.length > HIST) arr.shift(); };
  const hueOf = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

  // ---------- ring gauge (SVG) ----------
  const ringHtml = (cls = "") => `<div class="ring ${cls}"><svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="42"/><circle class="arc" cx="50" cy="50" r="42"/></svg><div class="num">–</div></div>`;
  function setRing(el, percent, color, text) {
    const p = Math.max(0, Math.min(100, percent || 0));
    const arc = el.querySelector(".ring .arc");
    arc.style.strokeDashoffset = C * (1 - p / 100);
    const lv = level(p);
    el.style.setProperty("--ring", lv === "bad" ? "var(--bad)" : lv === "warn" ? "var(--warn)" : color);
    el.querySelector(".ring .num").innerHTML = text ?? `${Math.round(p)}<small>%</small>`;
  }

  // ---------- smooth sparkline with gradient fill (canvas, no chart lib) ----------
  function sparkline(canvas, series, max, colors) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = w * dpr; canvas.height = h * dpr; }
    const c = canvas.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const m = max || Math.max(1, ...series.flat());
    series.forEach((data, si) => {
      if (data.length < 2) return;
      // newest sample on the right edge: the graph grows in from the right instead of piling up on the left
      const pts = data.map((v, i) => [((HIST - data.length + i) / (HIST - 1)) * w, h - (Math.min(v, m) / m) * (h - 5) - 2]);
      const path = () => {
        c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          const mx = (pts[i - 1][0] + pts[i][0]) / 2, my = (pts[i - 1][1] + pts[i][1]) / 2;
          c.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], mx, my);
        }
        c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      };
      if (si === 0) { // soft fill under the first series
        path(); c.lineTo(pts[pts.length - 1][0], h); c.lineTo(pts[0][0], h); c.closePath();
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, colors[si] + "55"); g.addColorStop(1, colors[si] + "00");
        c.fillStyle = g; c.fill();
      }
      path(); c.lineWidth = 2; c.lineJoin = "round"; c.strokeStyle = colors[si]; c.shadowColor = colors[si]; c.shadowBlur = 6; c.stroke(); c.shadowBlur = 0;
    });
  }
  const accent = () => cssVar("--accent");

  // gauge widget factory: cpu / ram / gpu share one layout
  function gauge(title, label, color, read) {
    return {
      title, size: { w: 4, h: 2 },
      mount(el) {
        el.innerHTML = `<div class="label">${label}</div><div class="gauge-row">${ringHtml()}<div class="gauge-info"><div class="sub">waiting…</div><canvas></canvas></div></div>`;
      },
      update(m, el) {
        const r = read(m);
        if (!r) { el.querySelector(".sub").textContent = "not available"; return; }
        el._h = el._h || new Array(HIST).fill(r.percent); push(el._h, r.percent); // start as a flat line, not an empty graph
        setRing(el, r.percent, typeof color === "function" ? color() : color);
        el.querySelector(".sub").textContent = r.sub;
        sparkline(el.querySelector("canvas"), [el._h], 100, [typeof color === "function" ? "#" + hex(color()) : color]);
      },
    };
  }
  // canvas needs a real hex colour (css vars don't work for gradients' alpha suffix)
  function hex(c) { return c.replace("#", "").slice(0, 6); }

  const W = {};

  W.clock = {
    title: "Clock", icon: "🕒", size: { w: 4, h: 2 },
    fields: [{ key: "label", label: "Label", type: "text", placeholder: "Time" },
             { key: "hour12", label: "12-hour clock", type: "bool" },
             { key: "seconds", label: "Show seconds", type: "bool" }],
    mount(el, o) {
      el.classList.add("clock");
      el.innerHTML = `<div class="label">${esc(o.label || "Time")}</div><div class="big"></div><div class="sub"></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const tick = () => {
        const d = new Date();
        const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: !!o.hour12 });
        big.innerHTML = esc(t) + (o.seconds ? `<span class="sec">${String(d.getSeconds()).padStart(2, "0")}</span>` : "");
        sub.textContent = d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
      };
      tick();
      const iv = setInterval(tick, 1000);
      return () => clearInterval(iv);
    },
  };

  W.cpu = gauge("CPU", "CPU", () => accent(), (m) => ({
    percent: m.cpu.percent,
    sub: `${m.cpu.cores.length} cores${m.cpu.freq_mhz ? " · " + (m.cpu.freq_mhz / 1000).toFixed(2) + " GHz" : ""}`,
  }));
  W.cpu.icon = "🧠";

  W.ram = gauge("Memory", "Memory", "#b98cff", (m) => ({ percent: m.ram.percent, sub: `${m.ram.used_gb} / ${m.ram.total_gb} GB` }));
  W.ram.icon = "💾";

  W.gpu = gauge("GPU (NVIDIA)", "GPU", "#3ddc97", (m) => m.gpu && ({
    percent: m.gpu.percent,
    sub: `${m.gpu.temp}°C · ${(m.gpu.mem_used_mb / 1024).toFixed(1)}/${(m.gpu.mem_total_mb / 1024).toFixed(0)} GB`,
  }));
  W.gpu.icon = "🎮";

  W.net = {
    title: "Network", icon: "📶", size: { w: 4, h: 2 },
    mount(el) {
      el.innerHTML = `<div class="label">Network</div>
        <div class="net-line"><i>UP</i><span class="up" style="color:#ffb547">–</span></div>
        <div class="net-line"><i>DOWN</i><span class="down" style="color:var(--accent)">–</span></div><canvas></canvas>`;
    },
    update(m, el) {
      el._u = el._u || new Array(HIST).fill(m.net.up_bps); el._d = el._d || new Array(HIST).fill(m.net.down_bps);
      push(el._u, m.net.up_bps); push(el._d, m.net.down_bps);
      el.querySelector(".up").textContent = fmtBytes(m.net.up_bps);
      el.querySelector(".down").textContent = fmtBytes(m.net.down_bps);
      sparkline(el.querySelector("canvas"), [el._d, el._u], 0, ["#" + hex(accent()), "#ffb547"]);
    },
  };

  W.disk = {
    title: "Disks", icon: "🗄️", size: { w: 4, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">Disks</div><div class="list"></div>`; },
    update(m, el) {
      el.querySelector(".list").innerHTML = m.disks.map((d) =>
        `<div class="disk-row"><div class="sub"><span>${esc(d.mount)}</span><span>${d.used_gb} / ${d.total_gb} GB</span></div>${bar(d.percent)}</div>`).join("");
    },
  };

  W.processes = {
    title: "Top processes", icon: "📋", size: { w: 3, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">Top processes</div><div class="procs"></div>`; },
    update(m, el) {
      const top = Math.max(1, ...m.processes.map((p) => p.cpu));
      el.querySelector(".procs").innerHTML = m.processes.map((p) =>
        `<div style="--w:${Math.round((p.cpu / top) * 100)}%"><span>${esc(p.name)}</span><span>${p.cpu}%</span></div>`).join("");
    },
  };

  W.battery = {
    title: "PC battery", icon: "🔋", size: { w: 3, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">Battery</div><div class="gauge-row">${ringHtml()}<div class="gauge-info"><div class="sub">no battery</div></div></div>`; },
    update(m, el) {
      if (!m.battery) return;
      // for a battery LOW is bad, so invert the colour logic
      setRing(el, m.battery.percent, m.battery.percent <= 20 ? "var(--bad)" : "var(--ok)");
      el.style.setProperty("--ring", m.battery.percent <= 20 ? "var(--bad)" : "var(--ok)");
      el.querySelector(".sub").textContent = m.battery.plugged ? "⚡ charging" : "on battery";
    },
  };

  W.button = {
    title: "Control Deck button", icon: "🎛️", size: { w: 2, h: 2 },
    mount(el, o, ctx) {
      const a = ctx.actions[o.action] || { label: "Unset", icon: "❔" };
      el.classList.add("btn");
      if (o.label === false) el.classList.add("nolabel"); // icon-only button: the logo gets the whole card
      const hue = o.hue != null ? Number(o.hue) : hueOf(o.action || a.label);
      el.style.setProperty("--h", hue);
      // iOS-style app icon: "ic:name" from icons.js, or an emoji on a coloured squircle
      el.innerHTML = `<div class="icon">${window.DOCKLY_ICON ? window.DOCKLY_ICON(a.icon || "▶", hue) : esc(a.icon || "▶")}</div><div class="name">${esc(a.label)}</div>`;
      const ripple = (e) => {
        const r = el.getBoundingClientRect(), rip = document.createElement("span");
        rip.className = "ripple"; rip.style.left = e.clientX - r.left + "px"; rip.style.top = e.clientY - r.top + "px";
        el.appendChild(rip); setTimeout(() => rip.remove(), 650);
      };
      const flash = (ok) => { el.classList.add(ok ? "ok" : "err"); setTimeout(() => el.classList.remove("ok", "err"), 700); };
      el.addEventListener("contextmenu", (e) => e.preventDefault()); // long-press must not open the browser menu

      if (a.repeat) {
        // Volume up/down: tap = one step, hold = keep stepping (first repeat after 400 ms, then ~8 per second).
        // Requests are sent one at a time, so a slow PC never gets a backlog of volume steps.
        let holding = false, token = 0;
        el.classList.add("rep"); // touch-action:none, so a slightly moving finger doesn't cancel the hold
        const stop = () => { holding = false; token++; el.classList.remove("hold"); };
        el.addEventListener("pointerdown", async (e) => {
          if (e.button > 0) return;
          holding = true; const mine = ++token;
          el.classList.add("hold"); ripple(e);
          if (navigator.vibrate) navigator.vibrate(8);
          const ok = await ctx.runAction(o.action);
          if (!ok) { flash(false); stop(); return; }
          await new Promise((r) => setTimeout(r, 400));
          while (holding && mine === token) {
            if (navigator.vibrate) navigator.vibrate(4);
            if (!(await ctx.runAction(o.action))) { flash(false); break; }
            await new Promise((r) => setTimeout(r, 110));
          }
        });
        for (const ev of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) el.addEventListener(ev, stop);
        window.addEventListener("blur", stop);
        return () => { stop(); window.removeEventListener("blur", stop); };
      }

      el.addEventListener("click", async (e) => {
        if (navigator.vibrate) navigator.vibrate(15);
        ripple(e);
        flash(await ctx.runAction(o.action));
      });
    },
  };

  W.weather = {
    title: "Weather", icon: "⛅", size: { w: 4, h: 2 },
    defaults: { city: "London", lat: 51.51, lon: -0.13 },
    fields: [{ key: "city", label: "City", type: "city" },
             { key: "fahrenheit", label: "Use °F", type: "bool" }],
    mount(el, o) {
      el.classList.add("weather");
      el.innerHTML = `<div class="label">${esc(o.city || "Weather")}</div><div class="wx"><div class="wx-ico">–</div><div><div class="big">–</div><div class="sub"></div></div></div>`;
      const codes = { 0: ["☀️", "Clear"], 1: ["🌤️", "Mostly clear"], 2: ["⛅", "Partly cloudy"], 3: ["☁️", "Cloudy"], 45: ["🌫️", "Fog"], 48: ["🌫️", "Fog"],
        51: ["🌦️", "Drizzle"], 53: ["🌦️", "Drizzle"], 55: ["🌦️", "Drizzle"], 61: ["🌧️", "Rain"], 63: ["🌧️", "Rain"], 65: ["🌧️", "Heavy rain"],
        71: ["🌨️", "Snow"], 73: ["🌨️", "Snow"], 75: ["❄️", "Heavy snow"], 80: ["🌦️", "Showers"], 81: ["🌧️", "Showers"], 82: ["⛈️", "Showers"], 95: ["⛈️", "Storm"] };
      const unit = o.fahrenheit ? "&temperature_unit=fahrenheit&wind_speed_unit=mph" : "";
      const load = async () => {
        try {
          const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(Number(o.lat))}&longitude=${encodeURIComponent(Number(o.lon))}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto${unit}`);
          const j = await r.json();
          const [ico, txt] = codes[j.current.weather_code] || ["🌡️", ""];
          el.querySelector(".wx-ico").textContent = ico;
          el.querySelector(".big").textContent = `${Math.round(j.current.temperature_2m)}°${o.fahrenheit ? "F" : "C"}`;
          el.querySelector(".sub").textContent = `${txt} · H ${Math.round(j.daily.temperature_2m_max[0])}° L ${Math.round(j.daily.temperature_2m_min[0])}° · 💨 ${Math.round(j.current.wind_speed_10m)}`;
        } catch { el.querySelector(".sub").textContent = "weather unavailable"; }
      };
      load();
      const iv = setInterval(load, 15 * 60 * 1000);
      return () => clearInterval(iv);
    },
  };

  W.notes = {
    title: "Notes (saved on phone)", icon: "📝", size: { w: 4, h: 3 },
    fields: [{ key: "title", label: "Title", type: "text", placeholder: "Notes" }],
    mount(el, o, ctx) {
      el.classList.add("notes");
      const key = "dockly-note-" + ctx.id;
      el.innerHTML = `<div class="label">${esc(o.title || "Notes")}</div><textarea placeholder="Type…"></textarea>`;
      const t = el.querySelector("textarea");
      try { t.value = localStorage.getItem(key) || ""; } catch {}
      t.addEventListener("input", () => { try { localStorage.setItem(key, t.value); } catch {} });
    },
  };

  W.timer = {
    title: "Focus timer", icon: "⏱️", size: { w: 3, h: 2 },
    fields: [{ key: "minutes", label: "Minutes", type: "number", min: 1, max: 600 }],
    defaults: { minutes: 25 },
    mount(el, o, ctx) {
      el.classList.add("timer");
      const total = Math.max(1, Number(o.minutes) || 25) * 60;
      // State lives in ctx.state (kept across re-renders) so swiping pages doesn't reset the countdown.
      // Time is tracked as an absolute end timestamp, so it stays right even if the tab was throttled.
      const st = ctx.state;
      if (st.left == null) st.left = total;
      let iv = null;
      el.innerHTML = `<div class="label">Focus timer</div><div class="gauge-row">${ringHtml()}<div class="gauge-info"><div class="big"></div><div class="row"><button class="go">Start</button><button class="reset">Reset</button></div></div></div>`;
      const big = el.querySelector(".big"), go = el.querySelector(".go");
      const remaining = () => (st.endAt ? Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000)) : st.left);
      const draw = () => {
        const s = remaining();
        big.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
        setRing(el, (s / total) * 100, "var(--accent)", `<small style="font-size:1em;margin:0">${Math.round((s / total) * 100)}%</small>`);
        el.style.setProperty("--ring", "var(--accent)");
      };
      const stop = () => { if (st.endAt) st.left = remaining(); st.endAt = null; clearInterval(iv); go.textContent = "Start"; go.classList.add("go"); };
      const run = () => {
        go.textContent = "Pause";
        iv = setInterval(() => {
          draw();
          if (remaining() <= 0) { stop(); st.left = total; draw(); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
        }, 500);
      };
      go.classList.add("go");
      go.onclick = () => { if (st.endAt) return stop(); st.endAt = Date.now() + st.left * 1000; run(); };
      el.querySelector(".reset").onclick = () => { stop(); st.left = total; draw(); };
      if (st.endAt) run();
      draw();
      return () => clearInterval(iv);
    },
  };

  W.nowplaying = {
    title: "Now Playing", icon: "🎵", size: { w: 6, h: 2 },
    mount(el, o, ctx) {
      el.classList.add("np", "idle");
      el.innerHTML = `<div class="np-in"><div class="np-art">♪</div><div class="np-main">
        <div class="np-head"><span class="label">Now playing</span><span class="eq"><i></i><i></i><i></i><i></i></span></div>
        <div class="np-t">Nothing playing</div><div class="np-a">Play something on your PC</div>
        <div class="np-bar"><span class="cur">0:00</span><div class="np-track"><i></i></div><span class="dur">0:00</span></div>
        <div class="np-ctl">
          <button data-c="prev" aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
          <button data-c="playpause" class="pp" aria-label="Play / pause"><svg class="i-play" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
          <button data-c="next" aria-label="Next"><svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/></svg></button>
        </div></div></div>`;
      const q = (s) => el.querySelector(s), fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
      el._np = null;
      const pos = () => { const s = el._np; if (!s) return 0; const p = s.position + (s.playing ? (performance.now() - s.at) / 1000 : 0); return s.duration ? Math.min(p, s.duration) : p; };
      const draw = () => {
        const s = el._np; if (!s) return;
        q(".cur").textContent = fmt(pos()); q(".dur").textContent = s.duration ? fmt(s.duration) : "live";
        q(".np-track i").style.width = s.duration ? `${Math.min(100, (pos() / s.duration) * 100)}%` : "0%";
      };
      const iv = setInterval(draw, 250);
      el.querySelectorAll(".np-ctl button").forEach((b) => b.addEventListener("click", () => {
        if (navigator.vibrate) navigator.vibrate(10);
        if (b.dataset.c === "playpause" && el._np) { el._np = { ...el._np, position: pos(), at: performance.now(), playing: !el._np.playing }; el.classList.toggle("paused", !el._np.playing); }
        ctx.media(b.dataset.c);
      }));
      q(".np-track").addEventListener("click", (e) => {
        const s = el._np; if (!s || !s.duration) return;
        const r = e.currentTarget.getBoundingClientRect(), ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        el._np = { ...s, position: ratio * s.duration, at: performance.now() }; draw(); ctx.media("seek", Math.round(ratio * s.duration));
      });
      return () => clearInterval(iv);
    },
    update(m, el) {
      const md = m.media, q = (s) => el.querySelector(s);
      el.classList.toggle("idle", !md);
      if (!md) { el._np = null; q(".np-t").textContent = "Nothing playing"; q(".np-a").textContent = "Play something on your PC"; el.classList.add("paused"); return; }
      el._np = { position: md.position, duration: md.duration, playing: md.playing, at: performance.now() };
      el.classList.toggle("paused", !md.playing);
      q(".np-t").textContent = md.title; q(".np-a").textContent = [md.artist, md.app].filter(Boolean).join(" · ");
      if (el._art !== md.art) { // cover changed
        el._art = md.art;
        const url = md.art && window.DOCKLY_API ? window.DOCKLY_API.artUrl(md.art) : "";
        q(".np-art").style.backgroundImage = url ? `url("${url}")` : ""; q(".np-art").textContent = url ? "" : "♪";
        el.style.setProperty("--art", url ? `url("${url}")` : "none");
      }
    },
  };

  window.DOCKLY_WIDGETS = W;
})();
