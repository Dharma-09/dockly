/* Widget registry. Each widget: { title, mount(el, opts, ctx), update?(metrics) }
   To add a new widget: add an entry here, then it shows up in the settings editor too. */
(function () {
  const fmtBytes = (b) => {
    const u = ["B/s", "KB/s", "MB/s", "GB/s"]; let i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return `${b.toFixed(i ? 1 : 0)} ${u[i]}`;
  };
  // Escape anything that ends up in innerHTML (labels from config, process names from the PC...).
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  window.DOCKLY_ESC = esc;
  const levelClass =(p) => (p >= 90 ? "bar bad" : p >= 70 ? "bar warn" : "bar");
  const bar = (p) => `<div class="${levelClass(p)}"><div style="width:${p}%"></div></div>`;

  // Tiny sparkline drawn on a canvas (no chart library needed)
  const HIST = 60; // samples kept per sparkline (1/s -> last minute)
  function sparkline(canvas, series, max, colors) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const c = canvas.getContext("2d"); c.scale(dpr, dpr); c.clearRect(0, 0, w, h);
    series.forEach((data, si) => {
      const m = max || Math.max(1, ...series.flat());
      c.beginPath(); c.lineWidth = 2; c.strokeStyle = colors[si];
      data.forEach((v, i) => {
        const x = (i / (HIST - 1)) * w, y = h - (v / m) * (h - 4) - 2;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      });
      c.stroke();
    });
  }
  const push = (arr, v) => { arr.push(v); if (arr.length > HIST) arr.shift(); };
  const accent = () => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();

  const W = {};

  W.clock = {
    title: "Clock",
    mount(el, o) {
      el.classList.add("clock");
      const tick = () => {
        const d = new Date();
        el.innerHTML = `<div class="label">${esc(o.label || "Time")}</div>
          <div class="big">${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: !!o.hour12 })}</div>
          <div class="sub">${d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}</div>`;
      };
      tick();
      const iv = setInterval(tick, 1000);
      return () => clearInterval(iv); // panel.js calls this before re-rendering
    },
  };

  W.cpu = {
    title: "CPU",
    mount(el) { el.innerHTML = `<div class="label">CPU</div><div class="big">–</div><div class="sub"></div><canvas></canvas>`; },
    update(m, el) {
      el._h = el._h || []; push(el._h, m.cpu.percent);
      el.querySelector(".big").textContent = `${Math.round(m.cpu.percent)}%`;
      el.querySelector(".sub").textContent = `${m.cpu.cores.length} cores${m.cpu.freq_mhz ? " · " + (m.cpu.freq_mhz / 1000).toFixed(2) + " GHz" : ""}`;
      sparkline(el.querySelector("canvas"), [el._h], 100, [accent()]);
    },
  };

  W.ram = {
    title: "Memory",
    mount(el) { el.innerHTML = `<div class="label">Memory</div><div class="big">–</div><div class="sub"></div><div class="b"></div><canvas></canvas>`; },
    update(m, el) {
      el._h = el._h || []; push(el._h, m.ram.percent);
      el.querySelector(".big").textContent = `${Math.round(m.ram.percent)}%`;
      el.querySelector(".sub").textContent = `${m.ram.used_gb} / ${m.ram.total_gb} GB`;
      el.querySelector(".b").innerHTML = bar(m.ram.percent);
      sparkline(el.querySelector("canvas"), [el._h], 100, ["#b98cff"]);
    },
  };

  W.gpu = {
    title: "GPU (NVIDIA)",
    mount(el) { el.innerHTML = `<div class="label">GPU</div><div class="big">–</div><div class="sub">nvidia-smi not found</div><canvas></canvas>`; },
    update(m, el) {
      if (!m.gpu) return;
      el._h = el._h || []; push(el._h, m.gpu.percent);
      el.querySelector(".big").textContent = `${Math.round(m.gpu.percent)}%`;
      el.querySelector(".sub").textContent = `${m.gpu.temp}°C · ${(m.gpu.mem_used_mb / 1024).toFixed(1)}/${(m.gpu.mem_total_mb / 1024).toFixed(0)} GB`;
      sparkline(el.querySelector("canvas"), [el._h], 100, ["#55e39b"]);
    },
  };

  W.net = {
    title: "Network",
    mount(el) { el.innerHTML = `<div class="label">Network</div><div class="sub up">↑ –</div><div class="sub down">↓ –</div><canvas></canvas>`; },
    update(m, el) {
      el._u = el._u || []; el._d = el._d || [];
      push(el._u, m.net.up_bps); push(el._d, m.net.down_bps);
      el.querySelector(".up").innerHTML = `<b style="color:#ffb547;font-size:18px">↑ ${fmtBytes(m.net.up_bps)}</b>`;
      el.querySelector(".down").innerHTML = `<b style="color:${accent()};font-size:18px">↓ ${fmtBytes(m.net.down_bps)}</b>`;
      sparkline(el.querySelector("canvas"), [el._d, el._u], 0, [accent(), "#ffb547"]);
    },
  };

  W.disk = {
    title: "Disks",
    mount(el) { el.innerHTML = `<div class="label">Disks</div><div class="list"></div>`; },
    update(m, el) {
      el.querySelector(".list").innerHTML = m.disks.map((d) =>
        `<div class="sub" style="margin-top:6px">${esc(d.mount)} —${d.used_gb}/${d.total_gb} GB</div>${bar(d.percent)}`).join("");
    },
  };

  W.processes = {
    title: "Top processes",
    mount(el) { el.innerHTML = `<div class="label">Top processes</div><div class="procs"></div>`; },
    update(m, el) {
      el.querySelector(".procs").innerHTML = m.processes.map((p) =>
        `<div><span>${esc(p.name)}</span><span>${p.cpu}%</span></div>`).join("");
    },
  };

  W.battery = {
    title: "PC battery",
    mount(el) { el.innerHTML = `<div class="label">Battery</div><div class="big">–</div><div class="sub">no battery</div>`; },
    update(m, el) {
      if (!m.battery) return;
      el.querySelector(".big").textContent = `${Math.round(m.battery.percent)}%`;
      el.querySelector(".sub").textContent = m.battery.plugged ? "⚡ charging" : "on battery";
    },
  };

  W.button = {
    title: "Control Deck button",
    mount(el, o, ctx) {
      const a = ctx.actions[o.action] || { label: "Unset", icon: "❔" };
      el.classList.add("btn");
      el.innerHTML = `<div class="icon">${esc(a.icon || "▶")}</div><div class="name">${esc(a.label)}</div>`;
      el.addEventListener("click", async () => {
        if (navigator.vibrate) navigator.vibrate(15);
        const ok = await ctx.runAction(o.action);
        el.classList.add(ok ? "ok" : "err");
        setTimeout(() => el.classList.remove("ok", "err"), 500);
      });
    },
  };

  W.weather = {
    title: "Weather (Open-Meteo, no key)",
    mount(el, o) {
      el.innerHTML = `<div class="label">${esc(o.city || "Weather")}</div><div class="big">–</div><div class="sub"></div>`;
      const codes = { 0: "☀️ Clear", 1: "🌤️ Mostly clear", 2: "⛅ Partly cloudy", 3: "☁️ Cloudy", 45: "🌫️ Fog", 48: "🌫️ Fog",
        51: "🌦️ Drizzle", 53: "🌦️ Drizzle", 55: "🌦️ Drizzle", 61: "🌧️ Rain", 63: "🌧️ Rain", 65: "🌧️ Heavy rain",
        71: "🌨️ Snow", 73: "🌨️ Snow", 75: "❄️ Heavy snow", 80: "🌦️ Showers", 81: "🌧️ Showers", 82: "⛈️ Showers", 95: "⛈️ Storm" };
      const load = async () => {
        try {
          const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(Number(o.lat))}&longitude=${encodeURIComponent(Number(o.lon))}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`);
          const j = await r.json();
          el.querySelector(".big").textContent = `${Math.round(j.current.temperature_2m)}°C`;
          el.querySelector(".sub").textContent = `${codes[j.current.weather_code] || ""} · H ${Math.round(j.daily.temperature_2m_max[0])}° L ${Math.round(j.daily.temperature_2m_min[0])}° · 💨 ${Math.round(j.current.wind_speed_10m)} km/h`;
        } catch { el.querySelector(".sub").textContent = "weather unavailable"; }
      };
      load();
      const iv = setInterval(load, 15 * 60 * 1000);
      return () => clearInterval(iv);
    },
  };

  W.notes = {
    title: "Notes (saved on phone)",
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
    title: "Pomodoro / timer",
    mount(el, o, ctx) {
      el.classList.add("timer");
      const total = Math.max(1, Number(o.minutes) || 25) * 60;
      // State lives in ctx.state (kept across re-renders) so swiping pages doesn't reset the countdown.
      // Time is tracked as an absolute end timestamp, so it stays right even if the tab was throttled.
      const st = ctx.state;
      if (st.left == null) st.left = total;
      let iv = null;
      el.innerHTML = `<div class="label">Focus timer</div><div class="big"></div><div class="row"><button class="go">Start</button><button class="reset">Reset</button></div>`;
      const big = el.querySelector(".big"), go = el.querySelector(".go");
      const remaining = () => (st.endAt ? Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000)) : st.left);
      const draw = () => { const s = remaining(); big.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
      const stop = () => { if (st.endAt) st.left = remaining(); st.endAt = null; clearInterval(iv); go.textContent = "Start"; };
      const run = () => {
        go.textContent = "Pause";
        iv = setInterval(() => {
          draw();
          if (remaining() <= 0) { stop(); st.left = total; draw(); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
        }, 500);
      };
      go.onclick = () => {
        if (st.endAt) return stop();
        st.endAt = Date.now() + st.left * 1000; run();
      };
      el.querySelector(".reset").onclick = () => { stop(); st.left = total; draw(); };
      if (st.endAt) run();
      draw();
      return () => clearInterval(iv);
    },
  };

  window.DOCKLY_WIDGETS = W;
})();
