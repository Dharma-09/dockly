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
  const glyph = window.DOCKLY_GLYPH;

  // ---------- shared by the player cards and the island ----------
  window.DOCKLY_MEDIA_UI = (() => {
    const ICON = {
      prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
      next: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/></svg>',
      back15: '<svg class="sk" viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4 3.5V7h3.5"/><text x="12" y="15.2" font-size="7.4" font-weight="700" text-anchor="middle">15</text></svg>',
      fwd15: '<svg class="sk" viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M20 3.5V7h-3.5"/><text x="12" y="15.2" font-size="7.4" font-weight="700" text-anchor="middle">15</text></svg>',
    };
    /** Replay a one-shot CSS animation class (a-pop, a-nudgeL...) on an element. */
    function anim(el, name) {
      if (!el) return;
      const cls = 'a-' + name;
      el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
      el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
    }
    const skipOf = (b) => (b.dataset.skip ? Number(b.dataset.skip) : null);
    /** Drag or tap a progress bar to seek. onMove(ratio) while the finger is down, onCommit(ratio) on release. */
    function scrub(track, getDur, getPos, onMove, onCommit, onCancel) {
      let pointer = null;
      const ratio = (e) => {
        const { left, width } = track.getBoundingClientRect();
        return width ? Math.min(1, Math.max(0, (e.clientX - left) / width)) : 0;
      };
      const finish = () => {
        if (pointer === null) return false;
        const id = pointer;
        pointer = null;
        track.classList.remove("scrubbing");
        if (track.hasPointerCapture(id)) track.releasePointerCapture(id);
        return true;
      };
      const cancel = () => { if (finish()) onCancel(); };
      track.addEventListener("pointerdown", (e) => {
        if (!e.isPrimary || e.button !== 0 || !getDur() || pointer !== null) return;
        pointer = e.pointerId;
        try { track.setPointerCapture(pointer); } catch {}
        track.classList.add("scrubbing");
        onMove(ratio(e));
      });
      track.addEventListener("pointermove", (e) => { if (pointer === e.pointerId) onMove(ratio(e)); });
      track.addEventListener("pointerup", (e) => {
        if (pointer !== e.pointerId) return;
        finish();
        if (getDur()) onCommit(ratio(e));
        else onCancel();
      });
      for (const event of ["pointercancel", "lostpointercapture"]) {
        track.addEventListener(event, (e) => { if (pointer === e.pointerId) cancel(); });
      }
      track.addEventListener("keydown", (e) => {
        const duration = getDur();
        if (!duration) return;
        const offset = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key];
        if (offset == null && e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        const seconds = e.key === "Home" ? 0 : e.key === "End" ? duration : getPos() + offset;
        onCommit(Math.min(1, Math.max(0, seconds / duration)));
      });
      window.addEventListener("dockly-multitouch", cancel);
      return { cancel, cleanup() { cancel(); window.removeEventListener("dockly-multitouch", cancel); } };
    }
    const trackKey = (m) => JSON.stringify([m.app, m.title, m.artist, m.album]);
    const seekPosition = (hold, media, at) => {
      const actual = Math.max(0, Number(media.position) || 0);
      if (!hold || at >= hold.until) return [actual, null];
      const expected = hold.pos + (media.playing ? (at - hold.at) / 1000 : 0);
      return Math.abs(actual - expected) <= 1.7 ? [actual, null] : [expected, hold];
    };
    function paintTrack(track, pos, dur, seekable, format) {
      track.firstElementChild.style.width = dur ? `${Math.min(100, (pos / dur) * 100)}%` : "0%";
      track.tabIndex = seekable ? 0 : -1;
      track.setAttribute("role", seekable ? "slider" : "progressbar");
      track.setAttribute("aria-label", "Playback position");
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", dur || 1);
      track.setAttribute("aria-valuenow", dur ? Math.round(pos) : 0);
      track.setAttribute("aria-valuetext", dur ? `${format(pos)} of ${format(dur)}` : "Position unavailable");
    }
    const appIcon = (app) => { const a = String(app || "").toLowerCase(); return a.includes("spotify") ? "ic:spotify" : /apple.?music|com\.apple\.music/.test(a) ? "ic:applemusic" : /brave|chrome|edge|firefox|opera|vivaldi|safari/.test(a) ? "ic:chrome" : ""; };
    return { ICON, anim, skipOf, scrub, appIcon, trackKey, seekPosition, paintTrack };
  })();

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
        el.classList.add("metric-gauge");
        el.innerHTML = `<div class="label">${label}</div><div class="gauge-row">${ringHtml()}<div class="gauge-info"><div class="sub">waiting…</div><div class="metric-detail" hidden></div><canvas></canvas></div></div>`;
      },
      update(m, el) {
        const r = read(m);
        if (!r) { el.querySelector(".sub").textContent = "not available"; return; }
        el._h = el._h || new Array(HIST).fill(r.percent); push(el._h, r.percent); // start as a flat line, not an empty graph
        setRing(el, r.percent, typeof color === "function" ? color() : color, r.value);
        el.querySelector(".sub").textContent = r.sub;
        const detail = el.querySelector(".metric-detail");
        detail.hidden = !r.detail;
        if (r.detail) detail.textContent = r.detail;
        sparkline(el.querySelector("canvas"), [el._h], 100, [typeof color === "function" ? "#" + hex(color()) : color]);
      },
    };
  }
  // canvas needs a real hex colour (css vars don't work for gradients' alpha suffix)
  function hex(c) { return c.replace("#", "").slice(0, 6); }

  const W = {};

  // ---------- Flip clock (the default clock style): two big split-flap cards, like a desk flip clock ----------
  function flipClock(el, o) {
    el.classList.add("clock", "flipclock");
    const mk = (cls) => {
      const c = document.createElement("div"); c.className = "fc " + (cls || "");
      c.innerHTML = '<div class="fc-top"><b>00</b></div><div class="fc-bot"><b>00</b></div><div class="fc-ft"><b>00</b></div><div class="fc-fb"><b>00</b></div>';
      c._v = null;
      c.set = (v) => {
        if (v === c._v) return;
        const q = (s) => c.querySelector(s + " b"), old = c._v;
        c._v = v;
        if (old == null) { ["fc-top", "fc-bot", "fc-ft", "fc-fb"].forEach((k) => (q("." + k).textContent = v)); return; }
        q(".fc-top").textContent = v; q(".fc-bot").textContent = old; q(".fc-ft").textContent = old; q(".fc-fb").textContent = v;
        c.classList.remove("go" + (c._n || 1)); c._n = c._n === 1 ? 2 : 1; c.classList.add("go" + c._n);   // alternate two animation names: restarts the flip without forcing a layout
        clearTimeout(c._t); c._t = setTimeout(() => { q(".fc-bot").textContent = v; }, 520);
      };
      return c;
    };
    const hh = mk(), mm = mk(), ss = o.seconds ? mk("s") : null;
    el.innerHTML = '<div class="fcs"></div><div class="sub"></div>';
    const row = el.querySelector(".fcs"), sub = el.querySelector(".sub");
    const ap = document.createElement("small"); ap.className = "fc-ampm";
    row.append(hh, mm); if (ss) row.append(ss); if (o.hour12) hh.append(ap);
    const p2 = (n) => String(n).padStart(2, "0");
    const tick = () => {
      const d = new Date(); let h = d.getHours();
      if (o.hour12) { ap.textContent = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; }
      hh.set(p2(h)); mm.set(p2(d.getMinutes())); if (ss) ss.set(p2(d.getSeconds()));
      sub.textContent = d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
    };
    tick();
    const fit = () => {
      const w = el.clientWidth - 28, h = el.clientHeight - 24; if (w < 20 || h < 20) return;
      const em = ss ? 4.2 : 3.2, dateH = Math.min(30, h * 0.16);
      const f = Math.max(18, Math.min(w / em, (h - dateH) / 1.3));
      row.style.fontSize = f + "px"; sub.style.fontSize = Math.max(11, Math.min(f * 0.17, 22)) + "px";
    };
    const ro = window.ResizeObserver ? new ResizeObserver(fit) : null; if (ro) ro.observe(el); fit();
    let timer = null;   // tick exactly on the second, so the seconds card flips on time instead of drifting
    const loop = () => { tick(); timer = setTimeout(loop, 1000 - (Date.now() % 1000) + 5); };
    timer = setTimeout(loop, 1000 - (Date.now() % 1000) + 5);
    return () => { clearTimeout(timer); clearTimeout(hh._t); clearTimeout(mm._t); if (ss) clearTimeout(ss._t); if (ro) ro.disconnect(); };
  }

  W.clock = {
    title: "Clock", icon: "🕒", size: { w: 4, h: 2 },
    defaults: { style: "flip" },
    fields: [{ key: "style", label: "Style", type: "select", options: [["flip", "Flip clock"], ["classic", "Classic digits"]] },
             { key: "label", label: "Label", type: "text", placeholder: "Time" },
             { key: "hour12", label: "12-hour clock", type: "bool" },
             { key: "seconds", label: "Show seconds", type: "bool" }],
    mount(el, o) {
      if ((o.style || "flip") === "flip") return flipClock(el, o);
      el.classList.add("clock");
      el.innerHTML = `<div class="clock-face"><div class="label">${esc(o.label || "Time")}</div>
        <time class="big"><span class="clock-digits"></span><span class="clock-meta"></span></time><div class="sub"></div></div>`;
      const big = el.querySelector("time"), sub = el.querySelector(".sub");
      const digits = el.querySelector(".clock-digits"), meta = el.querySelector(".clock-meta");
      const format = new Intl.DateTimeFormat([], { hour: "2-digit", minute: "2-digit", hour12: !!o.hour12 });
      const day = new Intl.DateTimeFormat([], { weekday: "short", month: "short", day: "numeric" });
      let minute = null, period = "", timer;
      const tick = () => {
        clearTimeout(timer);
        const d = new Date();
        const second = d.getSeconds();
        const currentMinute = Math.floor(d.getTime() / 60000);
        if (currentMinute !== minute) {
          minute = currentMinute;
          const parts = format.formatToParts(d);
          digits.textContent = parts.filter(({ type }) => type !== "dayPeriod").map(({ value }) => value).join("").trim();
          sub.textContent = day.format(d);
          period = parts.find(({ type }) => type === "dayPeriod")?.value || "";
          if (!o.seconds) big.dateTime = d.toISOString();
        }
        if (o.seconds) big.dateTime = d.toISOString();
        const suffix = [o.seconds ? String(second).padStart(2, "0") : "", period].filter(Boolean).join(" ");
        if (meta.textContent !== suffix) meta.textContent = suffix;
        timer = setTimeout(tick, 1000 - d.getMilliseconds());
      };
      const fit = () => {
        const w = el.clientWidth, h = el.clientHeight;
        const stacked = w < 250 && h > w * 1.05;
        const width = w - 2 * parseFloat(getComputedStyle(el).paddingLeft);
        const textRatio = stacked ? 2.78 : o.seconds && o.hour12 ? 3.75 : o.seconds || o.hour12 ? 3.25 : 2.78;
        el.classList.toggle("clock-tall", stacked);
        el.style.setProperty("--clock-size", Math.max(9, Math.floor(Math.min(h * .5, width / textRatio, 104))) + "px");
      };
      const ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(el);
      fit();
      tick();
      document.addEventListener("visibilitychange", tick);
      return () => { clearTimeout(timer); ro?.disconnect(); document.removeEventListener("visibilitychange", tick); };
    },
  };

  W.cpu = gauge("CPU", "CPU", () => accent(), (m) => ({
    percent: m.cpu.percent,
    value: `${Math.round(Math.max(0, Math.min(100, m.cpu.percent)) * 10) / 10}<small>%</small>`,
    sub: `${m.cpu.cores.length} cores${m.cpu.freq_mhz ? " · " + (m.cpu.freq_mhz / 1000).toFixed(2) + " GHz" : ""}`,
    detail: Number.isFinite(m.cpu.system_percent) ? `${m.cpu.user_percent}% user · ${m.cpu.system_percent}% system` : "",
  }));
  W.cpu.icon = "🧠";

  W.ram = gauge("Memory", "Memory", "#b98cff", (m) => ({
    percent: m.ram.percent,
    sub: `${m.ram.in_use_gb ?? m.ram.used_gb} / ${m.ram.total_gb} GB`,
  }));
  W.ram.icon = "💾";

  const gpuMemory = (gpu) => Number.isFinite(gpu.mem_used_mb)
    ? (gpu.mem_used_mb / 1024).toFixed(1) + (gpu.mem_total_mb ? ` / ${(gpu.mem_total_mb / 1024).toFixed(0)} GB` : " GB in use")
    : "";
  const gpuDetails = (gpu) => [Number.isFinite(gpu.temp) ? `${gpu.temp}°C` : "", gpuMemory(gpu)].filter(Boolean).join(" · ");

  W.gpu = gauge("GPU", "GPU", "#3ddc97", (m) => m.gpu && ({
    percent: m.gpu.percent,
    sub: m.gpu.mem_total_mb != null ? `${m.gpu.temp}°C · ${(m.gpu.mem_used_mb / 1024).toFixed(1)}/${(m.gpu.mem_total_mb / 1024).toFixed(0)} GB`
      : m.gpu.mem_used_mb != null ? `${(m.gpu.mem_used_mb / 1024).toFixed(1)} GB in use` : m.gpu.name,
  }));
  W.gpu.icon = "🎮";

  W.net = {
    title: "Network", icon: "📶", size: { w: 4, h: 2 },
    mount(el) {
      el.classList.add("system-network");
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
    title: "Storage", icon: "🗄️", size: { w: 4, h: 2 },
    mount(el) {
      el.classList.add("system-storage");
      el.innerHTML = `<div class="label">Storage</div><div class="disk-volumes" data-noswipe><div class="sub">Waiting for storage…</div></div>`;
    },
    update(m, el) {
      if (el._storage === JSON.stringify(m.disks)) return;
      el._storage = JSON.stringify(m.disks);
      el.querySelector(".disk-volumes").innerHTML = m.disks.map((d, index) => {
        const free = d.free_gb ?? Math.max(0, d.total_gb - d.used_gb);
        const percent = d.total_gb > 0 ? 100 * (1 - free / d.total_gb) : 0;
        const name = esc(d.name || d.mount);
        if (index > 0) return `<div class="disk-meta disk-volume-secondary"><span title="${esc(d.mount)}">${name}</span><span>${free} GB free</span></div>`;
        return `<div class="disk-volume">
          <div class="disk-space"><b>${free}</b><span>GB free</span></div>
          ${bar(percent)}
          <div class="disk-meta"><span title="${esc(d.mount)}">${name}</span><span>${d.total_gb} GB total</span></div></div>`;
      }).join("") || '<div class="sub">No storage volumes found.</div>';
    },
  };

  W.processes = {
    title: "Top processes", icon: "📋", size: { w: 3, h: 2 },
    mount(el, o, ctx) {
      el.classList.add("system-processes");
      const state = ctx.state;
      el.innerHTML = `<div class="process-head"><div class="label">Top processes</div>
        <div class="process-sort" role="group" aria-label="Sort processes" data-noswipe>
          <button type="button" data-sort="cpu">CPU</button><button type="button" data-sort="ram">Memory</button>
        </div></div>
        <div class="process-list" data-noswipe>
          <table><thead><tr><th scope="col">Process</th><th scope="col">CPU</th><th scope="col">RAM</th></tr></thead><tbody></tbody></table>
        </div>`;
      const buttons = el.querySelectorAll(".process-sort button");
      const sort = (by) => {
        state.by = by;
        el.dataset.processSort = by;
        buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.sort === by)));
        if (el._processMetrics) W.processes.update(el._processMetrics, el);
      };
      buttons.forEach((button) => button.onclick = () => sort(button.dataset.sort));
      sort(state.by || "cpu");
    },
    update(m, el) {
      el._processMetrics = m;
      const memory = el.dataset.processSort === "ram";
      const list = memory ? m.memory_processes || [...m.processes].sort((a, b) => b.mem - a.mem) : m.processes;
      const markup = list.map(({ pid, name, cpu, mem, rss_mb }) => {
        const ram = rss_mb == null ? `${mem}%` : rss_mb >= 1000 ? `${(rss_mb / 1000).toFixed(1)} GB` : `${Math.round(rss_mb)} MB`;
        return `<tr><td title="${esc(name)} · PID ${esc(pid)}">${esc(name)}</td><td>${esc(cpu)}%</td><td>${esc(ram)}</td></tr>`;
      }).join("") || '<tr><td colspan="3">No process samples yet.</td></tr>';
      if (el._lastProcesses === markup) return;
      el._lastProcesses = markup;
      el.querySelector("tbody").innerHTML = markup;
    },
  };

  // ---------- System monitor: ONE interactive card. Tap CPU / Memory / GPU / Disks / Apps to switch what it shows ----------
  W.sysmon = {
    title: "System monitor", icon: "🖥️", size: { w: 8, h: 4 },
    mount(el, o, ctx) {
      el.classList.add("sm");
      const st = ctx.state; if (!st.tab) st.tab = "cpu";
      el.innerHTML = `<div class="sm-tabs"></div><div class="sm-body"><div class="sm-left"><div class="sm-ring">${ringHtml()}</div><canvas class="sm-spark"></canvas></div><div class="sm-right"></div></div>`;
      el._sm = { st, hist: {}, tabsKey: "" };
      el.querySelector(".sm-tabs").addEventListener("click", (e) => {
        const b = e.target.closest("[data-tab]"); if (!b) return;
        st.tab = b.dataset.tab; if (navigator.vibrate) navigator.vibrate(8);
        if (el._sm.last) W.sysmon.update(el._sm.last, el);
      });
      el.querySelector(".sm-right").addEventListener("click", (e) => {   // tap the app list: open Task Manager on the PC
        if (!e.target.closest(".sm-procs")) return;
        const id = Object.keys(ctx.actions || {}).find((k) => ctx.actions[k].value === "taskmgr");
        if (id) fetch(`/api/action/${encodeURIComponent(id)}`, { method: "POST", headers: (window.DOCKLY_AUTH && window.DOCKLY_AUTH()) || {} }).catch(() => {});
      });
    },
    update(m, el) {
      const S = el._sm; if (!S) return; S.last = m;
      const tabs = [["cpu", "CPU"], ["ram", "Memory"]];
      if (m.gpu) tabs.push(["gpu", "GPU"]);
      tabs.push(["disk", "Disks"], ["proc", "Apps"]);
      if (!tabs.some((t) => t[0] === S.st.tab)) S.st.tab = "cpu";
      const key = tabs.map((t) => t[0]).join() + S.st.tab;
      if (key !== S.tabsKey) {
        S.tabsKey = key;
        el.querySelector(".sm-tabs").innerHTML = tabs.map(([k, n]) => `<button data-tab="${k}" class="${k === S.st.tab ? "on" : ""}">${n}</button>`).join("");
      }
      const h = (k, v) => { const a = (S.hist[k] ||= new Array(HIST).fill(v)); push(a, v); return a; };
      const procList = (list, k) => {
        const top = Math.max(1, ...list.map((p) => p[k]));
        return `<div class="sm-procs procs">${list.map((p) => `<div style="--w:${Math.round((p[k] / top) * 100)}%"><span>${esc(String(p.name).replace(/\.exe$/i, ""))}</span><span>${p[k]}%</span></div>`).join("")}</div>`;
      };
      const tab = S.st.tab, right = el.querySelector(".sm-right");
      let pct = 0, color = accent(), big = null, spark = null;
      if (tab === "cpu") {
        pct = m.cpu.percent; spark = h("cpu", pct);
        const cores = m.cpu.cores || [];
        right.innerHTML = `<div class="sm-sub">${cores.length} cores${m.cpu.freq_mhz ? " · " + (m.cpu.freq_mhz / 1000).toFixed(2) + " GHz" : ""}</div>
          <div class="sm-cores" style="--n:${cores.length}">${cores.map((c, i) => `<div class="sm-core"><i style="height:${Math.max(3, c)}%" class="${level(c)}"></i><b>${i + 1}</b></div>`).join("")}</div>`;
      } else if (tab === "ram") {
        pct = m.ram.percent; color = "#b98cff"; spark = h("ram", pct);
        right.innerHTML = `<div class="sm-sub">${m.ram.used_gb} of ${m.ram.total_gb} GB in use</div>${procList(m.processes_mem || [], "mem")}`;
      } else if (tab === "gpu" && m.gpu) {
        pct = m.gpu.percent; color = "#3ddc97"; spark = h("gpu", pct);
        right.innerHTML = `<div class="sm-sub">${esc(m.gpu.name || "GPU")}</div>
          ${Number.isFinite(m.gpu.temp) ? `<div class="sm-stat"><span>Temperature</span><b>${m.gpu.temp}°C</b></div>` : ""}
          ${gpuMemory(m.gpu) ? `<div class="sm-stat"><span>Video memory</span><b>${gpuMemory(m.gpu)}</b></div>` : ""}
          ${m.gpu.mem_total_mb ? bar((m.gpu.mem_used_mb / m.gpu.mem_total_mb) * 100) : ""}`;
      } else if (tab === "disk") {
        const d = (m.disks || []).slice().sort((a, b) => b.percent - a.percent);
        pct = d.length ? d[0].percent : 0; color = "#ffb547"; spark = null; big = d.length ? d[0].mount : "–";
        right.innerHTML = `<div class="sm-sub">${d.length} drive${d.length === 1 ? "" : "s"}</div>` + d.map((x) => `<div class="disk-row"><div class="sub"><span>${esc(x.mount)}</span><span>${x.used_gb} / ${x.total_gb} GB</span></div>${bar(x.percent)}</div>`).join("");
      } else {
        pct = m.cpu.percent; spark = h("cpu", pct);
        right.innerHTML = `<div class="sm-sub">Busiest apps right now · tap to open Task Manager</div>${procList(m.processes || [], "cpu")}`;
      }
      setRing(el, pct, color, big ? `<span class="sm-big">${esc(big)}</span>` : undefined);
      el.style.setProperty("--ring", level(pct) === "bad" ? "var(--bad)" : level(pct) === "warn" ? "var(--warn)" : color);
      const cv = el.querySelector(".sm-spark");
      cv.style.display = spark ? "" : "none";
      if (spark) sparkline(cv, [spark], 100, ["#" + hex(color)]);
    },
  };

  // ---------- System dashboard: every metric on screen at once; tap a tile to open it full-card, tap again to go back ----------
  W.sysdash = {
    title: "System dashboard", icon: "🖥️", size: { w: 12, h: 5 }, portrait: { cols: 4, rows: 6 },
    mount(el, o, ctx) {
      el.classList.add("sd");
      const st = ctx.state;                                   // st.open = the expanded tile ("" = none); survives re-draws
      const tile = (k, cls, inner) => `<div class="sd-t sd-${cls}" data-k="${k}">${inner}</div>`;
      el.innerHTML = `<div class="sd-grid">
        ${tile("cpu", "cpu", `<div class="sd-head"><span class="sd-lbl">CPU</span><span class="sd-sub"></span><b class="sd-val"></b></div><canvas class="sd-cv"></canvas><div class="sd-cores"></div>`)}
        ${tile("proc", "proc", `<div class="sd-head"><span class="sd-lbl">Busiest apps</span></div><div class="sd-procs"></div>`)}
        ${tile("ram", "mem", `<div class="sd-head"><span class="sd-lbl">Memory</span><b class="sd-val"></b></div><div class="sd-sub"></div><canvas class="sd-cv"></canvas><div class="sd-bar"></div>`)}
        ${tile("gpu", "gpu", `<div class="sd-head"><span class="sd-lbl">GPU</span><b class="sd-val"></b></div><div class="sd-sub"></div><canvas class="sd-cv"></canvas><div class="sd-bar"></div>`)}
        ${tile("net", "net", `<div class="sd-head"><span class="sd-lbl">Network</span></div><div class="sd-nums"><span class="sd-up">–</span><span class="sd-down">–</span></div><canvas class="sd-cv"></canvas>`)}
        ${tile("disk", "disk", `<div class="sd-head"><span class="sd-lbl">Disks</span></div><div class="sd-disks"></div>`)}
        ${tile("batt", "batt", `<div class="sd-head"><span class="sd-lbl">This PC</span><b class="sd-val"></b></div><div class="sd-sub"></div><div class="sd-bar"></div><div class="sd-sub2"></div>`)}
      </div><div class="sd-detail" hidden></div>`;
      el._sd = { st, h: {}, last: null };
      el._actions = ctx.actions || {};
      el.addEventListener("click", (e) => {
        if (navigator.vibrate) navigator.vibrate(8);
        const det = e.target.closest(".sd-detail");
        if (det) {
          if (e.target.closest("[data-taskmgr]")) {              // "Open Task Manager" on the PC
            const id = Object.keys(el._actions).find((k) => el._actions[k].value === "taskmgr");
            if (id) fetch(`/api/action/${encodeURIComponent(id)}`, { method: "POST", headers: (window.DOCKLY_AUTH && window.DOCKLY_AUTH()) || {} }).catch(() => {});
            return;
          }
          st.open = "";                                           // tap anywhere on the detail view: back to the dashboard
        } else {
          const t = e.target.closest(".sd-t"); if (!t) return;
          st.open = t.dataset.k;
        }
        if (el._sd.last) W.sysdash.update(el._sd.last, el);
      });
    },
    update(m, el) {
      const S = el._sd; if (!S) return; S.last = m;
      const q = (s) => el.querySelector(s);
      const hist = (k, v) => { const a = (S.h[k] ||= new Array(HIST).fill(v)); push(a, v); return a; };
      const ac = accent(), purple = "#b98cff", green = "#3ddc97", amber = "#ffb547";
      const col = (c) => "#" + hex(c);
      const cores = m.cpu.cores || [];
      const gpu = m.gpu, batt = m.battery;
      const cpuH = hist("cpu", m.cpu.percent), ramH = hist("ram", m.ram.percent), gpuH = gpu ? hist("gpu", gpu.percent) : null;
      const upH = hist("up", m.net.up_bps), downH = hist("down", m.net.down_bps);
      const upTxt = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), mi = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : `${mi}m`; };
      const lv = (p) => (level(p) === "bad" ? "var(--bad)" : level(p) === "warn" ? "var(--warn)" : null);
      const meter = (p, c) => `<div class="sd-m"><i style="width:${Math.min(100, p)}%;background:${lv(p) || c}"></i></div>`;
      const procRows = (list, k, n) => { const top = Math.max(1, ...list.map((p) => p[k])); return list.slice(0, n).map((p) => `<div class="sd-pr" style="--w:${Math.round((p[k] / top) * 100)}%"><span>${esc(String(p.name).replace(/\.exe$/i, ""))}</span><b>${p[k]}%</b></div>`).join(""); };
      el.querySelector(".sd-grid").classList.toggle("no-gpu", !gpu);

      // ---- the tiles
      q(".sd-cpu .sd-val").textContent = Math.round(m.cpu.percent) + "%";
      q(".sd-cpu .sd-sub").textContent = `${cores.length} cores${m.cpu.freq_mhz ? " · " + (m.cpu.freq_mhz / 1000).toFixed(1) + " GHz" : ""}`;
      q(".sd-cpu .sd-cores").innerHTML = cores.map((c) => `<i style="height:${Math.max(6, c)}%;background:${lv(c) || ac}"></i>`).join("");
      sparkline(q(".sd-cpu .sd-cv"), [cpuH], 100, [col(ac)]);
      q(".sd-proc .sd-procs").innerHTML = procRows(m.processes || [], "cpu", 5);
      q(".sd-mem .sd-val").textContent = Math.round(m.ram.percent) + "%";
      q(".sd-mem .sd-sub").textContent = `${m.ram.used_gb} / ${m.ram.total_gb} GB`;
      q(".sd-mem .sd-bar").innerHTML = meter(m.ram.percent, purple);
      sparkline(q(".sd-mem .sd-cv"), [ramH], 100, [purple]);
      if (gpu) {
        q(".sd-gpu .sd-val").textContent = Math.round(gpu.percent) + "%";
        q(".sd-gpu .sd-sub").textContent = gpuDetails(gpu) || gpu.name || "";
        q(".sd-gpu .sd-bar").innerHTML = meter(gpu.percent, green);
        sparkline(q(".sd-gpu .sd-cv"), [gpuH], 100, [green]);
      }
      q(".sd-net .sd-up").textContent = "↑ " + fmtBytes(m.net.up_bps);
      q(".sd-net .sd-down").textContent = "↓ " + fmtBytes(m.net.down_bps);
      sparkline(q(".sd-net .sd-cv"), [downH, upH], 0, [col(ac), amber]);
      q(".sd-disk .sd-disks").innerHTML = (m.disks || []).slice().sort((a, b) => b.percent - a.percent).slice(0, 3).map((d) => `<div class="sd-dr"><span>${esc(d.mount)}</span><span>${Math.round(d.percent)}%</span>${meter(d.percent, amber)}</div>`).join("");
      q(".sd-batt .sd-val").textContent = batt ? Math.round(batt.percent) + "%" : upTxt(m.uptime_s);
      q(".sd-batt .sd-sub").textContent = batt ? (batt.plugged ? "⚡ charging" : "on battery") : String(m.host || "");
      q(".sd-batt .sd-bar").innerHTML = batt ? meter(batt.percent, green) : "";
      q(".sd-batt .sd-sub2").textContent = (batt ? `up ${upTxt(m.uptime_s)} · ` : "up · ") + (m.os || "");

      // ---- the full-card detail view
      const det = q(".sd-detail"), k = S.st.open;
      det.hidden = !k; el.classList.toggle("sd-open", !!k);
      if (!k) return;
      const head = (name, big, color) => `<div class="sd-dh"><b>${name}</b><span class="sd-dbig" style="color:${color}">${big}</span><em>tap to go back</em></div>`;
      let html = "", draw = null;
      if (k === "cpu") {
        html = head("CPU", Math.round(m.cpu.percent) + "%", col(ac)) + `<div class="sd-dsub">${cores.length} cores${m.cpu.freq_mhz ? " · " + (m.cpu.freq_mhz / 1000).toFixed(2) + " GHz" : ""} · last minute</div><canvas class="sd-dcv"></canvas>
          <div class="sd-dcores" style="--n:${cores.length}">${cores.map((c, i) => `<div><i style="height:${Math.max(4, c)}%;background:${lv(c) || ac}"></i><b>${i + 1}</b></div>`).join("")}</div>`;
        draw = () => sparkline(q(".sd-dcv"), [cpuH], 100, [col(ac)]);
      } else if (k === "ram") {
        html = head("Memory", Math.round(m.ram.percent) + "%", purple) + `<div class="sd-dsub">${m.ram.used_gb} of ${m.ram.total_gb} GB in use · last minute</div><canvas class="sd-dcv"></canvas><div class="sd-dlist"><div class="sd-dsub">Biggest memory users</div>${procRows(m.processes_mem || [], "mem", 4)}</div>`;
        draw = () => sparkline(q(".sd-dcv"), [ramH], 100, [purple]);
      } else if (k === "gpu" && gpu) {
        html = head("GPU", Math.round(gpu.percent) + "%", green) + `<div class="sd-dsub">${esc([gpu.name || "GPU", gpuDetails(gpu)].filter(Boolean).join(" · "))}</div><canvas class="sd-dcv"></canvas>${gpu.mem_total_mb ? meter((gpu.mem_used_mb / gpu.mem_total_mb) * 100, green) : ""}`;
        draw = () => sparkline(q(".sd-dcv"), [gpuH], 100, [green]);
      } else if (k === "net") {
        html = head("Network", "↓ " + fmtBytes(m.net.down_bps), col(ac)) + `<div class="sd-dsub"><span style="color:${amber}">↑ ${fmtBytes(m.net.up_bps)} upload</span> · <span style="color:${col(ac)}">↓ ${fmtBytes(m.net.down_bps)} download</span> · last minute</div><canvas class="sd-dcv"></canvas>`;
        draw = () => sparkline(q(".sd-dcv"), [downH, upH], 0, [col(ac), amber]);
      } else if (k === "disk") {
        html = head("Disks", `${(m.disks || []).length} drive${(m.disks || []).length === 1 ? "" : "s"}`, amber) + `<div class="sd-dlist">` + (m.disks || []).map((d) => `<div class="sd-dr big"><span>${esc(d.mount)}</span><span>${d.used_gb} / ${d.total_gb} GB · ${Math.round(d.percent)}%</span>${meter(d.percent, amber)}</div>`).join("") + `</div>`;
      } else if (k === "proc") {
        html = head("Busiest apps", "", col(ac)) + `<div class="sd-dlist">${procRows(m.processes || [], "cpu", 6)}</div>` + (Object.values(el._actions || {}).some((a) => a.value === "taskmgr") ? `<button class="sd-tm" data-taskmgr>Open Task Manager</button>` : "");
      } else {
        html = head("This PC", batt ? Math.round(batt.percent) + "%" : "", green) + `<div class="sd-dlist"><div class="sd-stat"><span>Name</span><b>${esc(m.host || "")}</b></div><div class="sd-stat"><span>System</span><b>${esc(m.os || "")}</b></div><div class="sd-stat"><span>Running for</span><b>${upTxt(m.uptime_s)}</b></div><div class="sd-stat"><span>Processor</span><b>${cores.length} cores</b></div><div class="sd-stat"><span>Memory</span><b>${m.ram.total_gb} GB</b></div>${batt ? `<div class="sd-stat"><span>Battery</span><b>${batt.plugged ? "charging" : "on battery"}</b></div>` : ""}</div>`;
      }
      det.innerHTML = html; if (draw) draw();
    },
  };

  // ---------- Claude sessions: live Claude Code sessions on the PC (read from ~/.claude/projects) ----------
  W.claude = {
    title: "Claude sessions", icon: "✳️", size: { w: 8, h: 4 },
    defaults: { count: 3, snippets: true },
    fields: [{ key: "count", label: "Sessions to show", type: "number" },
             { key: "snippets", label: "Show what Claude last said", type: "bool" }],
    mount(el, o) {
      el.classList.add("cl"); el._cl = o;
      el.innerHTML = `<div class="cl-head"><span class="cl-title">✳️ Claude Code</span><span class="cl-sum"></span></div><div class="cl-list"></div>`;
      if (window.DOCKLY_DEMO) W.claude.update({ claude: [   // ?demo=1: sample sessions for screenshots/docs
        { name: "dockly", state: "working", age: 2, claude: "Wiring the weather widget to ask the PC instead of the phone…" },
        { name: "api-server", state: "waiting", age: 70, claude: "Want me to run the migration against the staging database?" },
        { name: "website", state: "done", age: 840, claude: "Done. The landing page builds clean and all 14 tests pass." }] }, el);
    },
    update(m, el) {
      const o = el._cl || {}, n = Math.max(1, Math.min(6, Number(o.count) || 3));
      const list = (m.claude || []).slice(0, n), st = { working: "Working", waiting: "Needs you", done: "Done", idle: "Idle" };
      const ago = (s) => (s < 60 ? "now" : s < 3600 ? Math.round(s / 60) + " min ago" : Math.round(s / 3600) + " h ago");
      const busy = list.filter((s) => s.state === "working").length, need = list.filter((s) => s.state === "waiting").length;
      el.querySelector(".cl-sum").textContent = need ? `${need} need${need > 1 ? "" : "s"} you` : busy ? `${busy} working` : list.length ? "all quiet" : "";
      el.querySelector(".cl-list").innerHTML = list.map((s) => `<div class="cl-row ${esc(s.state)}">
        <span class="cl-dot"></span>
        <div class="cl-main"><div class="cl-top"><b>${esc(s.name)}</b><span class="cl-state">${esc(st[s.state] || s.state)}</span><span class="cl-age">${esc(ago(s.age))}</span></div>
        ${o.snippets !== false ? `<div class="cl-snip">${esc(s.claude || s.you || "")}</div>` : ""}</div></div>`).join("")
        || `<div class="cl-empty">No Claude Code session in the last few hours.<br>Start one with <code>claude</code> in any project.</div>`;
    },
  };

  // ---------- GitHub: open pull requests + latest commits of the repo you are working in (asked from the PC's `gh` login) ----------
  W.github = {
    title: "GitHub repo", icon: "🐙", size: { w: 4, h: 4 },
    defaults: { repo: "" },
    fields: [{ key: "repo", label: "Repo (owner/name). Empty = the repo of your latest Claude Code session", type: "text", placeholder: "owner/name" }],
    mount(el, o) {
      el.classList.add("gh");
      el.innerHTML = `<div class="gh-head"><span class="gh-title"><i class="gh-ic">${window.DOCKLY_ICON ? window.DOCKLY_ICON("ic:github") : "🐙"}</i><b class="gh-repo">GitHub</b></span></div>
        <div class="gh-sec gh-prs"><div class="gh-h"><span>Pull requests</span><i class="gh-n">–</i></div><div class="gh-list"></div></div>
        <div class="gh-sec gh-com"><div class="gh-h"><span>Latest commits</span></div><div class="gh-list"></div></div>`;
      const chk = { pass: "✓", fail: "✕", pending: "●" };
      const ago = (iso) => { const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "now" : m < 60 ? Math.round(m) + "m" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d"; };
      const prRows = (list) => list.length ? list.map((x) => `<div class="gh-row pr${x.draft ? " draft" : ""}">
          <span class="gh-no">#${x.n}</span><span class="gh-t">${esc(x.title)}</span>
          <span class="gh-b ${esc(x.checks || "")}">${x.draft ? "draft" : x.review === "approved" ? "✓ approved" : x.review === "changes_requested" ? "changes" : chk[x.checks] || ""}</span></div>`).join("")
        : `<div class="gh-none">No open pull requests</div>`;
      const comRows = (list) => list.length ? list.map((x) => `<div class="gh-row com"><span class="gh-no">${esc(x.sha)}</span><span class="gh-t">${esc(x.msg)}</span><span class="gh-b">${esc(ago(x.when))}</span></div>`).join("")
        : `<div class="gh-none">No commits yet</div>`;
      const draw = (d) => {
        el.querySelector(".gh-repo").textContent = d.repo;
        el.querySelector(".gh-prs .gh-n").textContent = d.pr_count >= 30 ? "30+" : d.pr_count;
        el.querySelector(".gh-prs .gh-list").innerHTML = prRows(d.prs);
        el.querySelector(".gh-com .gh-list").innerHTML = comRows(d.commits || []);
      };
      let got = false, dead = false;
      const load = async () => {
        if (window.DOCKLY_DEMO) return draw({ repo: "you/dockly", pr_count: 3,
          prs: [{ n: 42, title: "Add Claude sessions widget", draft: false, review: "approved", checks: "pass" }, { n: 41, title: "Weather from the PC", checks: "pending" }, { n: 39, title: "Fix sleep on wake", draft: true }],
          commits: [{ sha: "a1b2c3d", msg: "feat: GitHub widget shows PRs and commits", when: new Date(Date.now() - 12 * 60000).toISOString() }, { sha: "9f8e7d6", msg: "fix: Sleep no longer re-triggers on wake", when: new Date(Date.now() - 3 * 3600000).toISOString() }, { sha: "5c4b3a2", msg: "docs: Tailscale pairing guide", when: new Date(Date.now() - 26 * 3600000).toISOString() }] });
        try {
          const r = await fetch("/api/github" + (o.repo ? "?repo=" + encodeURIComponent(o.repo) : ""), { headers: (window.DOCKLY_AUTH && window.DOCKLY_AUTH()) || {}, cache: "no-store" });
          if (!r.ok) { let m = ""; try { m = (await r.json()).detail; } catch {} throw new Error(m || r.status); }
          draw(await r.json()); got = true;
        } catch (e) {
          if (!got && !dead) { el.querySelector(".gh-prs .gh-list").innerHTML = `<div class="gh-none">${esc(String(e.message || e))}</div>`; el.querySelector(".gh-com .gh-list").innerHTML = ""; }
        }
      };
      load();
      const iv = setInterval(load, 60000);
      return () => { dead = true; clearInterval(iv); };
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
    fields: [{ key: "compact", label: "Compact button", type: "bool" }],
    mount(card, o, ctx) {
      const a = ctx.actions[o.action] || { label: "Unset", icon: "❔" };
      const el = o.compact ? document.createElement("button") : card;
      if (o.compact) {
        el.type = "button";
        el.classList.add("compact-control");
        card.classList.add("control-button-card");
        card.appendChild(el);
      } else {
        el.tabIndex = 0;
        el.setAttribute("role", "button");
      }
      el.classList.add("btn");
      el.setAttribute("aria-label", a.label);
      if (a.menu) {
        el.setAttribute("aria-haspopup", "dialog");
        el.classList.add("has-menu");
      }
      if (o.label === false) el.classList.add("nolabel"); // icon-only button: the logo gets the whole card
      const hue = o.hue != null ? Number(o.hue) : hueOf(o.action || a.label);
      el.style.setProperty("--h", hue);
      // iOS-style app icon: "ic:name" from icons.js, or an emoji on a coloured squircle
      const icon = window.DOCKLY_ICON ? window.DOCKLY_ICON(a.icon || "▶", hue) : esc(a.icon || "▶");
      el.innerHTML = o.compact
        ? `<i aria-hidden="true">${icon}</i><span class="name">${esc(a.label)}</span>`
        : `<div class="icon">${icon}</div><div class="name">${esc(a.label)}</div>`;
      if (window.ResizeObserver) new ResizeObserver(() => el.classList.toggle("btn-row", el.clientHeight > 0 && el.clientHeight < 84 && el.clientWidth > el.clientHeight * 1.4)).observe(el);   // a short wide card: icon beside the name
      const tapAnim = () => { el.classList.remove("tap"); void el.offsetWidth; el.classList.add("tap"); setTimeout(() => el.classList.remove("tap"), 750); };
      const ripple = (e) => {
        const r = el.getBoundingClientRect(), rip = document.createElement("span");
        rip.className = "ripple"; rip.style.left = e.clientX - r.left + "px"; rip.style.top = e.clientY - r.top + "px";
        el.appendChild(rip); setTimeout(() => rip.remove(), 650);
      };
      const flash = (ok, cls) => { const c = ok ? cls || "ok" : "err"; el.classList.add(c); setTimeout(() => el.classList.remove(c), 700); };
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (a.menu && (e.button === 2 || e.ctrlKey || e.pointerType === "mouse")) ctx.showActionMenu(o.action, a, el);
      });
      el.addEventListener("keydown", (e) => {
        if (e.repeat) return;
        if (a.menu && (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))) {
          e.preventDefault();
          ctx.showActionMenu(o.action, a, el);
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (a.repeat) ctx.runAction(o.action).then((r) => flash(r.ok));
          else el.click();
        }
      });

      if (a.repeat) {
        // Volume up/down: tap = one step, hold = keep stepping (first repeat after 400 ms, then ~8 per second).
        // Requests are sent one at a time, so a slow PC never gets a backlog of volume steps.
        let holding = false, token = 0;
        el.classList.add("rep"); // touch-action:none, so a slightly moving finger doesn't cancel the hold
        const stop = () => { holding = false; token++; el.classList.remove("hold"); };
        el.addEventListener("pointerdown", async (e) => {
          if (e.button > 0) return;
          holding = true; const mine = ++token;
          el.classList.add("hold"); tapAnim(); ripple(e);
          if (navigator.vibrate) navigator.vibrate(8);
          if (!(await ctx.runAction(o.action)).ok) { flash(false); stop(); return; }
          await new Promise((r) => setTimeout(r, 400));
          while (holding && mine === token) {
            if (navigator.vibrate) navigator.vibrate(4);
            if (!(await ctx.runAction(o.action, { quiet: true })).ok) { flash(false); break; }
            await new Promise((r) => setTimeout(r, 110));
          }
        });
        for (const ev of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) el.addEventListener(ev, stop);
        window.addEventListener("blur", stop);
        window.addEventListener("dockly-multitouch", stop);
        return () => { stop(); window.removeEventListener("blur", stop); window.removeEventListener("dockly-multitouch", stop); };
      }

      // Apps / websites / commands: a tap focuses the window that is ALREADY open (or launches it if it isn't);
      // a long press (about half a second) always opens a NEW window or tab.
      let timer = null, press = null, longFired = false, sending = false, pressedAt = -Infinity;
      const clearPress = () => { clearTimeout(timer); press = null; el.classList.remove("pressing"); };
      const cancelPress = () => { clearPress(); longFired = false; };
      if (a.multi || a.menu) {
        el.addEventListener("pointerdown", (e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          longFired = false;
          press = { id: e.pointerId, x: e.clientX, y: e.clientY };
          el.classList.add("pressing");
          timer = setTimeout(() => {
            longFired = true;
            clearPress();
            if (navigator.vibrate) navigator.vibrate(12);
            if (a.menu) {
              ctx.showActionMenu(o.action, a, el, e);
            } else {
              window.DOCKLY_SOUND?.("tap");
              tapAnim(); ripple(e); fire(true);
            }
          }, a.menu ? 460 : 520);
        });
        el.addEventListener("pointermove", (e) => {
          if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
            clearPress();
            longFired = true;
          }
        });
        for (const ev of ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, clearPress);
        window.addEventListener("dockly-multitouch", cancelPress);
      }
      async function fire(isNew) {
        if (sending || performance.now() - pressedAt < 300) return;
        sending = true;
        pressedAt = performance.now();
        el.classList.add("busy");
        el.setAttribute("aria-busy", "true");
        try {
          const r = await ctx.runAction(o.action, isNew ? { new: true } : undefined);
          flash(r.ok, r.did === "focused" ? "focused" : "ok");
          setTimeout(() => navigator.vibrate?.(r.ok ? [10, 45, 10] : [70, 50, 70]), 100);
        } finally {
          sending = false;
          el.classList.remove("busy");
          el.removeAttribute("aria-busy");
        }
      }
      el.addEventListener("click", (e) => {
        if (longFired && e.detail) { longFired = false; return; }               // the long press already did its thing
        if (sending || performance.now() - pressedAt < 300) return;
        if (navigator.vibrate) navigator.vibrate(15);
        if (window.DOCKLY_SOUND) window.DOCKLY_SOUND("tap");
        tapAnim(); ripple(e); fire(false);
      });
      return () => { clearPress(); window.removeEventListener("dockly-multitouch", cancelPress); };
    },
  };

  // Open-Meteo WMO codes. The day/night variants are selected from the forecast.
  const WX = {
    0: ["clear", "Clear"], 1: ["clear", "Mostly clear"], 2: ["partly-cloudy", "Partly cloudy"], 3: ["overcast", "Overcast"],
    45: ["fog", "Fog"], 48: ["fog", "Freezing fog"],
    51: ["drizzle", "Drizzle"], 53: ["drizzle", "Drizzle"], 55: ["drizzle", "Heavy drizzle"],
    56: ["sleet", "Freezing drizzle"], 57: ["sleet", "Freezing drizzle"],
    61: ["rain", "Light rain"], 63: ["rain", "Rain"], 65: ["rain", "Heavy rain"],
    66: ["sleet", "Freezing rain"], 67: ["sleet", "Freezing rain"],
    71: ["snow", "Light snow"], 73: ["snow", "Snow"], 75: ["snow", "Heavy snow"], 77: ["snow", "Snow grains"],
    80: ["rain", "Showers"], 81: ["rain", "Showers"], 82: ["rain", "Heavy showers"],
    85: ["snow", "Snow showers"], 86: ["snow", "Heavy snow showers"],
    95: ["thunderstorms", "Thunderstorms"], 96: ["thunderstorms", "Thunderstorms with hail"], 99: ["thunderstorms", "Thunderstorms with hail"],
  };
  const weatherAssets = "/panel/vendor/meteocons";

  W.weather = {
    title: "Weather", icon: "⛅", size: { w: 4, h: 2 },
    defaults: { auto: true, city: "", lat: 51.51, lon: -0.13, anim: true },
    fields: [{ key: "auto", label: "Use this PC's location (automatic)", type: "bool" },
             { key: "city", label: "City (when automatic is off)", type: "city" },
             { key: "fahrenheit", label: "Use °F", type: "bool" },
             { key: "anim", label: "Animated sky (moving clouds, day / night)", type: "bool" }],
    mount(el, o) {
      el.classList.add("weather");
      const unitTxt = o.fahrenheit ? "F" : "C";
      el.innerHTML = `<picture class="wx-art" hidden aria-hidden="true">
          <source media="(prefers-reduced-motion: reduce)"><img alt="" decoding="async">
        </picture>
        <div class="wx-text">
          <div class="wx-place">${glyph("map-pin")}<span>${esc(o.city || "Weather")}</span></div>
          <div class="wx-temp"><span>–</span><small>°${unitTxt}</small></div>
          <div class="wx-cond" aria-live="polite"></div>
          <div class="wx-hl" hidden><span class="wx-high">${glyph("arrow-up-right")}<b></b></span>
            <span class="wx-low">${glyph("arrow-down-right")}<b></b></span></div>
        </div>`;
      const unit = o.fahrenheit ? "&temperature_unit=fahrenheit" : "";
      const picture = el.querySelector(".wx-art"), condition = el.querySelector(".wx-cond");
      const range = el.querySelector(".wx-hl"), city = el.querySelector(".wx-place span");
      let lastIcon = "", got = false, dead = false, loading = false;
      const show = (w, place) => {
        if (dead) return;
        if (!Number.isFinite(w.temp)) throw Error("Missing temperature");
        const [kind, description] = WX[w.code] || ["overcast", "Weather"];
        const daylight = [1, true, "1"].includes(w.is_day);
        const nighttime = [0, false, "0"].includes(w.is_day);
        const needsDaylight = kind === "clear" || kind === "partly-cloudy";
        const icon = daylight ? `${kind}-day` : nighttime ? `${kind}-night` : "";
        const art = needsDaylight ? icon : kind;
        el.dataset.sky = needsDaylight ? daylight ? kind : nighttime ? "night" : "unknown" : kind;
        city.textContent = place || "Weather";
        el.querySelector(".wx-temp span").textContent = Math.round(w.temp);
        if (condition.textContent !== description) {
          condition.textContent = description;
          condition.title = description;
        }
        range.hidden = !Number.isFinite(w.high) || !Number.isFinite(w.low);
        if (!range.hidden) {
          el.querySelector(".wx-high b").textContent = `${Math.round(w.high)}°`;
          el.querySelector(".wx-low b").textContent = `${Math.round(w.low)}°`;
          range.setAttribute("aria-label", `High ${Math.round(w.high)}°, low ${Math.round(w.low)}°`);
        }
        if (art !== lastIcon) {
          lastIcon = art;
          const staticSource = picture.querySelector("source"), artwork = picture.querySelector("img");
          if (art) {
            const still = art.endsWith("-day");
            staticSource.srcset = `${weatherAssets}/static/${art}.svg`;
            artwork.src = `${weatherAssets}/${still ? "static" : "animated"}/${art}.svg`;
          } else {
            staticSource.removeAttribute("srcset");
            artwork.removeAttribute("src");
          }
          picture.hidden = !art;
        }
        got = true;
      };
      const viaAgent = async () => {   // the PC fetches it: works even if the phone has no internet of its own
        const q = new URLSearchParams({ f: o.fahrenheit ? "1" : "0" });
        if (o.auto) q.set("auto", "1"); else { q.set("lat", o.lat); q.set("lon", o.lon); }
        const r = await fetch("/api/weather?" + q, { headers: (window.DOCKLY_AUTH && window.DOCKLY_AUTH()) || {}, cache: "no-store" });
        if (!r.ok) throw new Error(r.status);
        const j = await r.json();
        show(j, o.auto ? j.city : o.city);
      };
      const direct = async () => {     // fallback: the phone asks Open-Meteo itself (needs a manual lat/lon)
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(Number(o.lat))}&longitude=${encodeURIComponent(Number(o.lon))}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto${unit}`);
        if (!r.ok) throw Error(r.status);
        const j = await r.json();
        show({ temp: j.current.temperature_2m, code: j.current.weather_code, is_day: j.current.is_day,
          high: j.daily.temperature_2m_max[0], low: j.daily.temperature_2m_min[0] }, o.city);
      };
      const load = async () => {
        if (dead || loading || document.hidden) return;
        if (window.DOCKLY_DEMO) {
          show({ temp: 7, code: 3, high: 9, low: 2 }, o.city);
          return;
        }
        loading = true;
        try { await viaAgent(); }
        catch {
          try {
            if (o.auto || dead) throw Error();
            await direct();
          } catch {
            if (!got && !dead) condition.textContent = "Weather unavailable";
          }
        } finally { loading = false; }
      };
      load();
      const retry = setTimeout(() => { if (!got) load(); }, 20000);
      const iv = setInterval(load, 15 * 60 * 1000);
      document.addEventListener("visibilitychange", load);
      return () => { dead = true; clearInterval(iv); clearTimeout(retry); document.removeEventListener("visibilitychange", load); };
    },
  };

  // ---------- World clocks: a few cities, their local time, day / night there and the gap to the phone's own time ----------
  // Time zones come from the browser (Intl.DateTimeFormat): no network, no library. Redraws once a minute, on the minute.
  const WC_SUN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>';
  const WC_MOON = '<svg viewBox="0 0 24 24"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/></svg>';
  /** "London | Europe/London" (or the older "London=Europe/London", or just "Europe/London") -> [name, zone] */
  const wcParse = (line) => {
    const s = String(line).trim(), i = s.search(/[|=]/);
    const name = (i < 0 ? s.split("/").pop().replace(/_/g, " ") : s.slice(0, i)).trim(), zone = (i < 0 ? s : s.slice(i + 1)).trim();
    return [name || zone, zone];
  };
  /** wall-clock minutes since the epoch, as read in a time zone (parts: a formatter with year..minute, 24-hour) */
  const wcWall = (fmt, now) => {
    const p = {}; for (const x of fmt.formatToParts(now)) p[x.type] = x.value;
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) / 60000;   // % 24: some old WebViews say "24" at midnight
  };
  const wcGap = (min) => {   // +5 h, -3 h, +5:30 h, same time
    if (!min) return "same time";
    const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
    return `${min > 0 ? "+" : "-"}${h}${m ? ":" + String(m).padStart(2, "0") : ""} h`;
  };

  W.worldclock = {
    title: "World clocks", icon: "🌍", size: { w: 4, h: 2 },
    defaults: { zones: ["London | Europe/London", "New York | America/New_York", "Tokyo | Asia/Tokyo"] },
    fields: [{ key: "label", label: "Title", type: "text", placeholder: "World clocks" },
             { key: "zones", label: "Cities (one per line: Name | Time zone, e.g. Tokyo | Asia/Tokyo)", type: "lines" },
             { key: "hour12", label: "12-hour clock", type: "bool" }],
    mount(el, o) {
      el.classList.add("wclk");
      const raw = (Array.isArray(o.zones) ? o.zones : String(o.zones || "").split("\n")).map((s) => String(s).trim()).filter(Boolean);
      const rows = raw.slice(0, 6).map((line) => {
        const [name, zone] = wcParse(line);
        try {
          return { name, zone, ok: true,
            time: new Intl.DateTimeFormat([], { hour: "2-digit", minute: "2-digit", hour12: o.hour12, timeZone: zone }),   // unset: the phone's own format
            wall: new Intl.DateTimeFormat("en-US", { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hour12: false, timeZone: zone }) };
        } catch { return { name, zone, ok: false }; }   // RangeError: not a time zone this browser knows
      });
      el.innerHTML = `<div class="label">${esc(o.label || "World clocks")}</div><div class="wc-list"></div>`;
      const list = el.querySelector(".wc-list");
      if (!rows.length) { list.innerHTML = `<div class="wc-empty">Add cities in this card's options</div>`; return; }
      list.innerHTML = rows.map((r) => r.ok
        ? `<div class="wc-row"><i class="wc-dn"></i><div class="wc-place"><b>${esc(r.name)}</b><small></small></div><div class="wc-time"></div></div>`
        : `<div class="wc-row wc-bad"><i class="wc-dn">?</i><div class="wc-place"><b>${esc(r.name)}</b><small>unknown zone: ${esc(r.zone)}</small></div><div class="wc-time">--:--</div></div>`).join("");
      [...list.children].forEach((row, i) => { rows[i].el = row; });
      const tick = () => {
        const now = new Date(), localWall = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 60000);
        for (const r of rows) {
          if (!r.ok) continue;
          const wall = wcWall(r.wall, now), gap = wall - localWall, hour = Math.floor((((wall % 1440) + 1440) % 1440) / 60);
          const day = Math.floor(wall / 1440) - Math.floor(localWall / 1440), night = hour < 6 || hour >= 18;
          const parts = r.time.formatToParts(now);
          const t = parts.filter((x) => x.type !== "dayPeriod").map((x) => x.value).join("").trim();
          const ap = parts.find((x) => x.type === "dayPeriod");
          const sig = `${t}|${night}|${gap}|${day}`;
          if (sig === r.sig) continue;   // only touch the DOM when something changed
          r.sig = sig;
          r.el.classList.toggle("wc-night", night);
          r.el.querySelector(".wc-dn").innerHTML = night ? WC_MOON : WC_SUN;
          r.el.querySelector(".wc-time").innerHTML = esc(t) + (ap ? `<small>${esc(ap.value)}</small>` : "");
          r.el.querySelector(".wc-place small").textContent = wcGap(gap) + (day > 0 ? " · tomorrow" : day < 0 ? " · yesterday" : "");
        }
      };
      tick();
      // size the text to the rows: a 4x2 card with three cities and a 4x4 card both look right, in landscape and portrait
      const fit = () => {
        const h = list.clientHeight, w = list.clientWidth; if (!h || !w) return;
        const row = h / rows.length, tight = row < 28;   // too short for two lines: name and difference share one
        const f = tight ? Math.max(11, Math.min(row * 0.75, 15)) : Math.max(13, Math.min(row * 0.5, w * 0.11, 44));
        el.classList.toggle("wc-tight", tight);
        el.style.setProperty("--wc-f", f + "px");
      };
      const ro = window.ResizeObserver ? new ResizeObserver(fit) : null; if (ro) ro.observe(list); fit();
      let timer = null;   // once a minute, on the minute: no animation frame loop, nothing to do on an old phone
      const loop = () => { tick(); timer = setTimeout(loop, 60000 - (Date.now() % 60000) + 50); };
      timer = setTimeout(loop, 60000 - (Date.now() % 60000) + 50);
      const wake = () => { if (!document.hidden) tick(); };   // the phone may have slept through a minute
      document.addEventListener("visibilitychange", wake);
      return () => { clearTimeout(timer); if (ro) ro.disconnect(); document.removeEventListener("visibilitychange", wake); };
    },
  };

  // ---------- Reminder: checklist. Items come from Settings; tick them on the phone; "+" adds your own ----------
  W.reminder = {
    title: "Reminder", icon: "✏️", size: { w: 4, h: 3 },
    defaults: { title: "Reminder", icon: "✏️", items: ["Plan the day", "Reply to emails", "Review the project"] },
    fields: [{ key: "title", label: "Title", type: "text", placeholder: "Reminder" },
             { key: "icon", label: "Icon (emoji)", type: "text", placeholder: "✏️" },
             { key: "items", label: "Items (one per line)", type: "lines" }],
    mount(el, o, ctx) {
      el.classList.add("rem");
      const key = "dockly-rem-" + ctx.id;
      let st = { done: {}, extra: [] };
      try { st = { ...st, ...JSON.parse(localStorage.getItem(key) || "{}") }; } catch {}
      const save = () => { try { localStorage.setItem(key, JSON.stringify(st)); } catch {} };
      const base = (Array.isArray(o.items) ? o.items : []).map(String).filter(Boolean);
      el.innerHTML = `<div class="rem-head"><span class="rem-title">${esc(o.icon || "✏️")} ${esc(o.title || "Reminder")}</span>
        <span class="rem-right"><span class="rem-count"></span><button class="rem-plus" aria-label="Add reminder">+</button></span></div>
        <ul class="rem-list"></ul><form class="rem-add"><input maxlength="80" placeholder="Add a reminder…" enterkeyhint="done" /></form>`;
      const list = el.querySelector(".rem-list"), count = el.querySelector(".rem-count"), form = el.querySelector(".rem-add"), input = form.querySelector("input");
      const draw = () => {
        const items = [...base.map((t) => ({ t, extra: false })), ...st.extra.map((t) => ({ t, extra: true }))];
        list.innerHTML = items.map((it, i) => `<li class="${st.done[it.t] ? "done" : ""}" data-i="${i}"><i class="rem-box"></i><span>${esc(it.t)}</span></li>`).join("")
          || `<li class="rem-empty">Nothing to do. Tap + to add one.</li>`;
        count.textContent = `${items.filter((it) => st.done[it.t]).length}/${items.length}`;
        list.querySelectorAll("li[data-i]").forEach((li) => {
          const it = items[+li.dataset.i]; let timer = null, longed = false;
          li.addEventListener("pointerdown", () => {
            longed = false;
            if (it.extra) timer = setTimeout(() => { // hold to delete your own items
              longed = true; if (navigator.vibrate) navigator.vibrate(20);
              st.extra = st.extra.filter((x) => x !== it.t); delete st.done[it.t]; save(); draw();
            }, 650);
          });
          for (const ev of ["pointerup", "pointerleave", "pointercancel"]) li.addEventListener(ev, () => clearTimeout(timer));
          li.addEventListener("click", () => { if (longed) return; if (navigator.vibrate) navigator.vibrate(8); st.done[it.t] = !st.done[it.t]; save(); draw(); });
        });
      };
      el.querySelector(".rem-plus").addEventListener("click", () => { el.classList.toggle("adding"); if (el.classList.contains("adding")) input.focus(); });
      form.addEventListener("submit", (e) => {
        e.preventDefault(); const t = input.value.trim(); if (!t) return;
        if (!base.includes(t) && !st.extra.includes(t)) st.extra.push(t);
        input.value = ""; save(); draw();
      });
      draw();
    },
  };

  // ---------- Calendar: a whole month like the iPhone Calendar app. Tap the title for today, use the arrows to change month ----------
  W.calendar = {
    title: "Calendar", icon: "📅", size: { w: 4, h: 4 },
    defaults: { monday: false },
    fields: [{ key: "monday", label: "Week starts on Monday", type: "bool" }],
    mount(el, o) {
      el.classList.add("cal");
      const first = o.monday ? 1 : 0;
      let view = new Date(); view.setDate(1);
      el.innerHTML = `<div class="cal-head"><button class="cal-title" aria-label="Go to today"></button><span class="cal-nav"><button class="cal-prev" aria-label="Previous month">‹</button><button class="cal-next" aria-label="Next month">›</button></span></div>
        <div class="cal-dow"></div><div class="cal-grid"></div>`;
      const title = el.querySelector(".cal-title"), dow = el.querySelector(".cal-dow"), grid = el.querySelector(".cal-grid");
      const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + ((i + first) % 7)).toLocaleDateString([], { weekday: "narrow" }));
      const wkend = (i) => { const d = (i + first) % 7; return d === 0 || d === 6; };
      dow.innerHTML = names.map((n, i) => `<span class="${wkend(i) ? "we" : ""}">${esc(n)}</span>`).join("");
      let drawn = "";
      const draw = () => {
        const now = new Date(), y = view.getFullYear(), m = view.getMonth();
        const lead = (new Date(y, m, 1).getDay() - first + 7) % 7, days = new Date(y, m + 1, 0).getDate(), rows = Math.ceil((lead + days) / 7);
        const isNow = now.getFullYear() === y && now.getMonth() === m;
        title.innerHTML = `<b>${esc(view.toLocaleDateString([], { month: "long" }))}</b>${y !== now.getFullYear() ? " " + y : ""}`;
        grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
        let h = "";
        for (let c = 0; c < rows * 7; c++) {
          const d = c - lead + 1, out = d < 1 || d > days, we = wkend(c % 7);
          const label = out ? new Date(y, m, d).getDate() : d;
          h += `<span class="${out ? "out" : ""} ${we ? "we" : ""} ${isNow && d === now.getDate() ? "today" : ""}"><i>${label}</i></span>`;
        }
        grid.innerHTML = h; drawn = `${now.toDateString()}|${y}-${m}`;
      };
      const move = (n) => { view = new Date(view.getFullYear(), view.getMonth() + n, 1); draw(); };
      el.querySelector(".cal-prev").addEventListener("click", () => move(-1));
      el.querySelector(".cal-next").addEventListener("click", () => move(1));
      title.addEventListener("click", () => { view = new Date(); view.setDate(1); draw(); });
      draw();
      const iv = setInterval(() => { if (drawn.split("|")[0] !== new Date().toDateString()) draw(); }, 30000);   // roll over at midnight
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

  let hourglassId = 0;
  function hourglass() {
    const id = "sand-" + ++hourglassId;
    return `<svg class="hourglass" viewBox="0 0 84 100" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-glass" x2="1" y2=".3">
          <stop stop-color="#eaf7ff" stop-opacity=".38"/><stop offset=".26" stop-color="#a7dbff" stop-opacity=".05"/>
          <stop offset=".72" stop-color="#eaf7ff" stop-opacity=".08"/><stop offset="1" stop-color="#eff9ff" stop-opacity=".4"/>
        </linearGradient>
        <linearGradient id="${id}-edge" x2="1" y2=".8">
          <stop stop-color="#fff"/><stop offset=".36" stop-color="#c6e6ff" stop-opacity=".38"/>
          <stop offset=".65" stop-color="#a2cefd" stop-opacity=".6"/><stop offset="1" stop-color="#fff"/>
        </linearGradient>
        <linearGradient id="${id}-gold" x2="0" y2="1">
          <stop stop-color="#fff1c3"/><stop offset=".47" stop-color="#f2ca84"/><stop offset="1" stop-color="#d48f48"/>
        </linearGradient>
        <clipPath id="${id}-bowl"><path d="M19 15h46c0 16-6 24-16 31-3 2-3 6 0 8 10 7 16 15 16 31H19c0-16 6-24 16-31 3-2 3-6 0-8-10-7-16-15-16-31Z"/></clipPath>
      </defs>
      <path class="sand-glass" d="M16 13h52c0 18-6 27-17 34a4 4 0 0 0 0 6c11 7 17 16 17 34H16c0-18 6-27 17-34a4 4 0 0 0 0-6c-11-7-17-16-17-34Z"
        fill="url(#${id}-glass)" stroke="url(#${id}-edge)" stroke-width="1.3"/>
      <g clip-path="url(#${id}-bowl)" fill="url(#${id}-gold)">
        <path class="sand-top" d="M15 22q14-2 27 3 12 4 27-2v23H15Z"/>
        <path class="sand-floor" d="M16 94q12-6 18-21 8-18 16 0 6 16 18 21v6H16Z"/>
        <path class="sand-stream" d="M42 49v34" stroke="#ffe5a3" stroke-width=".6" opacity=".45"/>
        <circle class="sand-grain" cx="42" cy="49" r="1.08"/>
        <circle class="sand-grain" cx="42" cy="49" r=".7"/>
        <circle class="sand-grain" cx="42" cy="49" r=".85"/>
      </g>
      <path d="M21 19c1 12 4 17 10 22m-9 37c2-9 5-16 12-21" fill="none" stroke="#eef9ff" stroke-opacity=".58" stroke-linecap="round"/>
      <rect x="13" y="9" width="58" height="5" rx="2.5" fill="url(#${id}-edge)"/>
      <rect x="13" y="86" width="58" height="5" rx="2.5" fill="url(#${id}-edge)"/>
      <path d="M22 10h37m-37 77h36" stroke="#fff" stroke-opacity=".65" stroke-linecap="round"/>
    </svg>`;
  }

  W.timer = {
    title: "Focus timer", icon: "⏱️", size: { w: 3, h: 2 },
    fields: [{ key: "minutes", label: "Minutes", type: "number", min: 1, max: 600 }],
    defaults: { minutes: 25 },
    mount(el, o, ctx) {
      el.classList.add("timer");
      const total = Math.round(Math.max(1, Number(o.minutes) || 25) * 60);
      // Preserve the deadline while the card is offscreen or the browser is asleep.
      const st = ctx.state;
      if (st.left == null || (st.total !== total && !st.endAt && !st.paused && st.left > 0)) st.left = total;
      st.total = total;
      let interval, shown;
      el.innerHTML = `<div class="label">Focus timer</div>
        <div class="focus-body">
          <div class="focus-readout"><div class="big" role="timer" aria-label="Time remaining"></div>
            <div class="focus-controls"><button class="go" type="button">Start</button>
              <button class="reset" type="button">Reset</button></div>
          </div>
          <div class="hourglass-well">${hourglass()}</div>
        </div><span class="sr-only focus-notice" role="status"></span>`;
      const big = el.querySelector(".big"), go = el.querySelector(".go");
      const art = el.querySelector(".hourglass"), notice = el.querySelector(".focus-notice");
      const remaining = () => st.endAt ? Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000)) : st.left;
      const paint = (seconds = remaining()) => {
        const mode = st.endAt ? "running" : seconds === 0 ? "done" : st.paused ? "paused" : "ready";
        if (el.dataset.focus !== mode) {
          el.dataset.focus = mode;
          go.textContent = mode === "running" ? "Pause" : mode === "paused" ? "Resume" : "Start";
        }
        if (shown === seconds) return;
        shown = seconds;
        big.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
        const fill = Math.min(1, seconds / total);
        art.style.setProperty("--sand-top", fill);
        art.style.setProperty("--sand-floor", .23 + (1 - fill) * .77);
      };
      const stop = () => {
        st.left = remaining();
        st.endAt = null;
        st.paused = st.left > 0;
        clearInterval(interval);
      };
      const tick = () => {
        const seconds = remaining();
        if (st.endAt && seconds === 0) {
          stop();
          notice.textContent = "Focus timer complete.";
          navigator.vibrate?.([300, 150, 300]);
        }
        paint(seconds);
      };
      const run = () => { interval = setInterval(tick, 250); tick(); };
      const reset = () => {
        const wasEmpty = remaining() === 0;
        stop();
        st.left = total;
        st.paused = false;
        notice.textContent = "";
        if (wasEmpty && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
          art.classList.add("turn");
        }
        paint();
      };
      art.addEventListener("animationend", ({ animationName }) => {
        if (animationName === "hourglass-turn") art.classList.remove("turn");
      });
      go.onclick = () => {
        if (st.endAt) { stop(); paint(); return; }
        if (st.left === 0) reset();
        st.endAt = Date.now() + st.left * 1000;
        run();
      };
      el.querySelector(".reset").onclick = reset;
      if (st.endAt) run();
      else paint();
      document.addEventListener("visibilitychange", tick);
      return () => { clearInterval(interval); document.removeEventListener("visibilitychange", tick); };
    },
  };

  // ---------- What's Playing + What's Playing & Volume ----------
  // Priority on a small card: 1) title + play/pause  2) previous / next  3) progress (drag to seek)  4) cover
  // 5) -15 s / +15 s  6) mute  - the less important controls hide first when the card is narrow (see fit()).
  const MU = window.DOCKLY_MEDIA_UI;
  const IC = {
    prev: MU.ICON.prev, next: MU.ICON.next, back15: MU.ICON.back15, fwd15: MU.ICON.fwd15,
    play: '<svg class="i-play" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3c4 0 5 10 9 10h5M3 17h3c1.5 0 2.5-1.2 3.4-2.6M14.6 9.6C15.5 8.2 16.5 7 18 7h2"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/></svg>',
    volLow: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="wv" d="M16 9.5q2.5 2.5 0 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    volHigh: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="wv" d="M15 9q3 3 0 6M18 6.5q5 5.5 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    muted: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="wv" d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };
  const speakerIcon = (vol) => (vol.muted ? IC.muted : vol.level < 40 ? IC.volLow : IC.volHigh);
  function updateSpeaker(button, vol) {
    const icon = speakerIcon(vol);
    if (button._ic !== icon) { button._ic = icon; button.innerHTML = icon; }
    button.title = `${vol.label} · Hold to choose output`;
    button.setAttribute("aria-label", `${vol.muted ? "Unmute" : "Mute"} ${vol.label}`);
  }
  const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Every control on both cards: previous / next ALWAYS there (the agent falls back to the media key when the
  // player has no track skip), +-15 s for fast-forward, big play/pause, mute.
  const controls = (extra = "") => `
    ${extra}<button data-c="prev" class="k-prev" aria-label="Previous">${IC.prev}</button>
    <button data-c="back" class="k-skip" aria-label="Back 15 seconds">${IC.back15}</button>
    <button data-c="playpause" class="pp" aria-label="Play / pause">${IC.play}</button>
    <button data-c="fwd" class="k-skip" aria-label="Forward 15 seconds">${IC.fwd15}</button>
    <button data-c="next" class="k-next" aria-label="Next">${IC.next}</button>`;

  /** Shared behaviour for both cards. `ctl` = the controls container selector. */
  function bindPlayer(el, ctx, ctl) {
    const q = (s) => el.querySelector(s);
    const track = q(".np-track");
    el._np = null; el._pend = null; el._seekHold = null;
    let latest = null, playRequest = false, playPressedAt = -Infinity;
    const now = () => performance.now();
    const pos = () => {
      const s = el._np; if (!s) return 0;
      if (s.scrub != null) return s.scrub * s.duration;                          // finger on the bar
      const p = s.position + (s.playing ? (now() - s.at) / 1000 : 0);
      return s.duration ? Math.min(p, s.duration) : p;
    };
    const draw = () => {
      const s = el._np; if (!s) return;
      const position = pos();
      q(".cur").textContent = fmtTime(position); q(".dur").textContent = s.duration ? fmtTime(s.duration) : "live";
      MU.paintTrack(track, position, s.duration, s.canSeek, fmtTime);
    };
    const iv = setInterval(draw, 250);
    const seekTo = (sec) => {                                                       // tap/drag on the bar, or +-15 s
      const s = el._np; if (!s?.canSeek) return;
      sec = clamp(sec, 0, s.duration);
      const at = now();
      const hold = el._seekHold = { pos: sec, at, until: at + 4000 };
      el._np = { ...s, position: sec, at, scrub: null };
      draw();
      ctx.media("seek", Math.round(sec), el._sid).then((ok) => {
        if (ok || el._seekHold !== hold || !el._np) return;
        el._seekHold = null;
        el._np = { ...el._np, position: latest.position, at: now() };
        draw();
      });
    };
    // fit(): decide what is shown from the card's real size. Narrow card -> only the important controls.
    const fit = () => { const w = el.clientWidth; el.classList.toggle("w-xs", w < 300); el.classList.toggle("w-sm", w >= 300 && w < 480); el.classList.toggle("w-md", w >= 480); };
    let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(el); } fit();

    q(ctl).addEventListener("click", (e) => {
      const b = e.target.closest("button[data-c]"); if (!b) return;
      if (navigator.vibrate) navigator.vibrate(10);
      const c = b.dataset.c;
      if (c === "playpause") {
        if (playRequest || now() - playPressedAt < 300) return;
        playRequest = true;
        playPressedAt = now();
        b.setAttribute("aria-busy", "true");
        const s = el._np, playing = s ? !s.playing : true;
        if (s) el._np = { ...s, position: pos(), at: now(), playing };
        const pending = el._pend = { val: playing, until: now() + 1500 };
        el.classList.toggle("paused", !playing);
        MU.anim(b, "pop");
        ctx.media("playpause", undefined, el._sid).then((ok) => {
          if (ok || el._pend !== pending) return;
          el._pend = null;
          if (latest) el._np = { ...el._np, playing: latest.playing, position: latest.position, at: now() };
          el.classList.toggle("paused", !latest?.playing);
          draw();
        }).finally(() => { playRequest = false; b.removeAttribute("aria-busy"); });
      } else if (c === "prev" || c === "next") { MU.anim(b, c === "prev" ? "nudgeL" : "nudgeR"); ctx.media(c, undefined, el._sid); }
      else if (c === "back" || c === "fwd") { MU.anim(b, c === "back" ? "spinL" : "spinR"); seekTo(pos() + (c === "back" ? -15 : 15)); }
      else if (c === "shuffle" || c === "repeat") { b.classList.toggle("on"); MU.anim(b, "pop"); ctx.media(c, undefined, el._sid); }
    });
    const scrubber = MU.scrub(track, () => el._np?.canSeek && el._np.duration, pos,
      (ratio) => { el._np.scrub = ratio; draw(); }, (ratio) => seekTo(ratio * el._np.duration),
      () => { if (el._np) el._np.scrub = null; draw(); });

    return {
      cleanup: () => { scrubber.cleanup(); clearInterval(iv); if (ro) ro.disconnect(); },
      none() {
        scrubber.cancel();
        el._seekHold = null;
        el.classList.add("idle", "paused"); el._np = el._pend = latest = null;
        q(".np-t").textContent = "Nothing playing"; q(".np-a").textContent = "Play something on your PC";
        q(".np-art").style.backgroundImage = ""; q(".np-art").textContent = "♪"; el.style.setProperty("--art", "none"); el._art = undefined;
        const ai = q(".np-appic"); if (ai) ai.innerHTML = "";
        q(".cur").textContent = "0:00"; q(".dur").textContent = "0:00";
        MU.paintTrack(track, 0, 0, false, fmtTime);
      },
      show(md) {
        const canSeek = md.can_seek !== false && md.duration > 0;
        if (!canSeek || (latest && MU.trackKey(latest) !== MU.trackKey(md))) {
          el._seekHold = null;
          scrubber.cancel();
        }
        latest = md;
        el.classList.remove("idle");
        const t = now();
        let playing = md.playing;
        const [position, seekHold] = MU.seekPosition(el._seekHold, md, t);
        el._seekHold = seekHold;
        if (el._pend && (t >= el._pend.until || playing === el._pend.val)) el._pend = null;
        if (el._pend) playing = el._pend.val;
        el.classList.toggle("paused", !playing);
        const keepScrub = el._np && el._np.scrub != null ? el._np.scrub : null;
        el._np = { position, duration: md.duration, playing, at: t, scrub: keepScrub, canSeek };
        el.classList.toggle("no-seek", !canSeek);
        q(".np-t").textContent = md.title; q(".np-a").textContent = md.artist || md.album || "";
        const ai = q(".np-appic"), key = MU.appIcon(md.app);
        if (ai) ai.innerHTML = key ? window.DOCKLY_ICON(key) : "";
        if (el._art !== md.art) {                                                    // cover changed
          el._art = md.art;
          const url = md.art && window.DOCKLY_API ? window.DOCKLY_API.artUrl(md.art, md.sid) : "";
          q(".np-art").style.backgroundImage = url ? `url("${url}")` : ""; q(".np-art").textContent = url ? "" : "♪";
          el.style.setProperty("--art", url ? `url("${url}")` : "none");
          MU.anim(q(".np-art"), "pop");
        }
        draw();
      },
    };
  }

  // ----- Playlists: a small button on the media cards opens a list of your Spotify / YouTube playlists; tap one to play it on the PC -----
  // The list is set per card in Settings ("Name | link", one per line). The phone only sends the link; the PC opens it, and only
  // allow-listed Spotify / YouTube playlist links are ever opened (see /api/playlist).
  const PL_FIELD = { key: "playlists", label: "Playlists (one per line: Name | Spotify or YouTube link)", type: "lines" };
  function playlistUi(el, o, inlineHost) {
    const items = (Array.isArray(o.playlists) ? o.playlists : []).map((line) => {
      const s = String(line), i = s.lastIndexOf("|"), url = (i >= 0 ? s.slice(i + 1) : s).trim();
      if (!/^(https:\/\/|spotify:)/.test(url)) return null;
      const svc = /spotify/i.test(url) ? "spotify" : "youtube";
      return { url, svc, name: (i > 0 ? s.slice(0, i).trim() : "") || (svc === "spotify" ? "Spotify playlist" : "YouTube playlist") };
    }).filter(Boolean).slice(0, 30);
    if (!items.length) return;
    el.classList.add("has-pl");
    const rows = items.map((p, i) => `<button class="pl-row ${p.svc}" data-i="${i}"><i></i><span>${esc(p.name)}</span><em>${p.svc === "spotify" ? "Spotify" : "YouTube"}</em></button>`).join("");
    // tap a playlist: the PC opens it (the same handler serves the sheet and the inline list)
    const play = async (row, msg, done) => {
      const p = items[+row.dataset.i]; if (navigator.vibrate) navigator.vibrate(12);
      row.classList.add("busy"); msg.textContent = "";
      try {
        const r = await fetch("/api/playlist", { method: "POST", headers: { "Content-Type": "application/json", ...((window.DOCKLY_AUTH && window.DOCKLY_AUTH()) || {}) }, body: JSON.stringify({ url: p.url }) });
        if (!r.ok) { let m = ""; try { m = (await r.json()).detail; } catch {} throw new Error(m || r.status); }
        if (done) done();
      } catch (err) { msg.textContent = String(err.message || err).slice(0, 60); }
      row.classList.remove("busy");
    };
    if (inlineHost) {        // the big card: a scrollable list always on screen, on the opposite side from the volume bar
      const box = document.createElement("div");
      box.className = "mc-pl"; box.dataset.noswipe = "";
      box.innerHTML = `<div class="pl-head"><b>Playlists</b><span class="pl-msg"></span></div><div class="pl-list">${rows}</div>`;
      inlineHost.appendChild(box);
      box.addEventListener("click", (e) => { const row = e.target.closest(".pl-row"); if (row) { e.stopPropagation(); play(row, box.querySelector(".pl-msg")); } });
    }
    const btn = document.createElement("button");
    btn.className = "pl-btn"; btn.setAttribute("aria-label", "Playlists"); btn.dataset.noswipe = "";
    btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 6h12M4 11h12M4 16h7"/><path d="M19 9v8.5a2.5 2.5 0 1 1-1.4-2.2V9z" fill="currentColor" stroke="none"/></svg>';
    const sheet = document.createElement("div");
    sheet.className = "pl-sheet"; sheet.hidden = true; sheet.dataset.noswipe = "";
    sheet.innerHTML = `<div class="pl-head"><b>Playlists</b><span class="pl-msg"></span><button class="pl-x" aria-label="Close">✕</button></div><div class="pl-list">${rows}</div>`;
    el.appendChild(btn); el.appendChild(sheet);
    const msg = sheet.querySelector(".pl-msg");
    const set = (open) => { sheet.hidden = !open; msg.textContent = ""; };
    btn.addEventListener("click", (e) => { e.stopPropagation(); if (navigator.vibrate) navigator.vibrate(8); set(sheet.hidden); });
    sheet.querySelector(".pl-x").addEventListener("click", (e) => { e.stopPropagation(); set(false); });
    sheet.addEventListener("click", (e) => { e.stopPropagation(); const row = e.target.closest(".pl-row"); if (row) play(row, msg, () => set(false)); });
  }

  // ----- Stacked media cards: when Spotify AND YouTube (or any two players) are open, swipe the card sideways to pick the one you control -----
  const DEMO_PLAYERS = () => [
    { sid: "Spotify.exe", current: true, app: "Spotify", title: "Blinding Lights", artist: "The Weeknd", playing: true, position: 65, duration: 200, art: 0, can_next: true, can_prev: true, can_seek: true, shuffle: false, repeat: 0 },
    { sid: "brave.exe", current: false, app: "brave", title: "lofi hip hop radio - beats to relax / study to", artist: "Lofi Girl", playing: false, position: 1800, duration: 0, art: 0, can_next: true, can_prev: false, can_seek: false, shuffle: null, repeat: null }];
  const demoMedia = () => { const p = DEMO_PLAYERS(); return { ...p[0], players: p }; };
  function stackSetup(el, ctx, rerender) {
    const st = ctx.state; el._st = st;
    const dots = document.createElement("div"); dots.className = "np-dots"; el.appendChild(dots);
    const go = (i) => {
      const list = el._players || []; if (!list[i]) return;
      const from = list.findIndex((p) => p.sid === el._sid);
      st.sid = list[i].sid; if (navigator.vibrate) navigator.vibrate(10);
      el.classList.remove("sw-l", "sw-r"); void el.offsetWidth; el.classList.add(i > from ? "sw-l" : "sw-r");
      rerender();
    };
    let sx = null, sy = null;
    el.addEventListener("pointerdown", (e) => {
      if (!el.classList.contains("stack") || e.button > 0 || e.target.closest("button, .np-track, .mc-vol, .mc-pl, .pl-sheet, .np-dots")) { sx = null; return; }
      sx = e.clientX; sy = e.clientY;
    });
    el.addEventListener("pointerup", (e) => {
      if (sx === null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const list = el._players || [], cur = list.findIndex((p) => p.sid === el._sid);
      go((cur + (dx < 0 ? 1 : -1) + list.length) % list.length);     // swipe left = next player, right = previous (wraps around)
    });
    el.addEventListener("pointercancel", () => { sx = null; });
    dots.addEventListener("click", (e) => { const d = e.target.closest("[data-i]"); if (d) { e.stopPropagation(); go(+d.dataset.i); } });
  }
  /** Decide which player this card draws: the one you swiped to, else the system's current one. Returns that player's data. */
  function stackShow(el, md) {
    const list = md && md.players && md.players.length ? md.players : md ? [md] : [];
    el._players = list;
    let cur = list.find((p) => p.sid === el._st.sid);
    if (!cur) { el._st.sid = null; cur = list.find((p) => p.current) || list[0]; }
    el._sid = cur ? cur.sid : null;
    const stack = list.length > 1;
    el.classList.toggle("stack", stack);
    if (stack) el.dataset.noswipe = ""; else delete el.dataset.noswipe;       // on a stack, a sideways swipe changes player, not page
    const dots = el.querySelector(".np-dots"), key = list.map((p) => p.sid + (p.sid === el._sid ? "*" : "")).join("|");
    if (dots && dots._key !== key) { dots._key = key; dots.innerHTML = stack ? list.map((p, i) => `<i data-i="${i}" class="${p.sid === el._sid ? "on" : ""}" title="${esc(p.label || p.app)}"></i>`).join("") : ""; }
    return cur;
  }

  // ----- What's Playing: the compact card (title, progress, every control, mute) -----
  W.nowplaying = {
    title: "What's Playing", icon: "🎵", size: { w: 8, h: 2 }, live: true,
    fields: [PL_FIELD],
    mount(el, o, ctx) {
      el.classList.add("np", "idle", "paused");
      el.dataset.player = "1"; // panel.js hides the island on pages that have a player card
      el.innerHTML = `<div class="np-in"><div class="np-art">♪</div><div class="np-main">
        <div class="np-line"><span class="np-appic"></span><span class="np-t">Nothing playing</span><span class="np-a"></span><span class="eq"><i></i><i></i><i></i><i></i></span></div>
        <div class="np-bar"><span class="cur">0:00</span><div class="np-track" data-noswipe><i></i></div><span class="dur">0:00</span></div>
        <div class="np-ctl">${controls('<button data-c="mute" class="k-mute" aria-label="Mute">' + IC.volHigh + "</button>")}</div></div></div>`;
      const p = bindPlayer(el, ctx, ".np-ctl");
      el._player = p; playlistUi(el, o);
      stackSetup(el, ctx, () => el._lastM && W.nowplaying.update(el._lastM, el));
      const stopMute = ctx.audio.bindSpeaker(el.querySelector('[data-c="mute"]'));
      return () => { p.cleanup(); stopMute(); };
    },
    update(m, el) {
      el._lastM = m;
      const md0 = m.media || (window.DOCKLY_DEMO ? demoMedia() : null);
      const md = md0 ? stackShow(el, md0) : null;
      const vol = m.volume, mb = el.querySelector('[data-c="mute"]');
      if (vol) {
        el.classList.toggle("vmuted", vol.muted);
        updateSpeaker(mb, vol);
      }
      if (!md) return el._player.none();
      el._player.show(md);
    },
  };

  // ----- What's Playing + Volume: same card with room for the volume slider, shuffle and repeat -----
  W.mediacontrol = {
    title: "What's Playing + Volume", icon: "🎚️", size: { w: 8, h: 4 }, live: true,
    fields: [PL_FIELD],
    mount(el, o, ctx) {
      el.classList.add("np", "mc", "idle", "paused");
      el.dataset.player = "1";
      el.innerHTML = `<div class="mc-in"><div class="mc-vol" data-noswipe><span class="pct">50</span><input type="range" min="0" max="100" value="50" orient="vertical" aria-label="Volume" /><button class="mute" aria-label="Mute">${IC.volHigh}</button></div><div class="mc-main">
        <div class="mc-top"><div class="np-art">♪</div>
          <div class="np-main"><div class="np-head"><span class="np-appic"></span><span class="label np-app">What's playing</span><span class="eq"><i></i><i></i><i></i><i></i></span></div>
            <div class="np-t">Nothing playing</div><div class="np-a">Play something on your PC</div></div></div>
        <div class="np-bar"><span class="cur">0:00</span><div class="np-track" data-noswipe><i></i></div><span class="dur">0:00</span></div>
        <div class="mc-ctl">${controls('<button data-c="shuffle" class="sm" aria-label="Shuffle">' + IC.shuffle + "</button>")}
          <button data-c="repeat" class="sm" aria-label="Repeat">${IC.repeat}<b class="one">1</b></button></div></div>
      </div>`;
      const q = (s) => el.querySelector(s);
      const p = bindPlayer(el, ctx, ".mc-ctl");
      el._player = p; playlistUi(el, o, el.querySelector(".mc-in"));
      stackSetup(el, ctx, () => el._lastM && W.mediacontrol.update(el._lastM, el));
      const slider = q(".mc-vol input"), pct = q(".mc-vol .pct");
      const drag = ctx.audio.bindSlider(slider, (level) => { pct.textContent = level; slider.style.setProperty("--fill", `${level}%`); });
      const stopMute = ctx.audio.bindSpeaker(q(".mute"));
      el._vol = { slider, pct, drag };
      return () => { p.cleanup(); stopMute(); drag.dispose(); };
    },
    update(m, el) {
      el._lastM = m;
      const q = (s) => el.querySelector(s), md0 = m.media || (window.DOCKLY_DEMO ? demoMedia() : null), vol = m.volume;
      const md = md0 ? stackShow(el, md0) : null;
      if (vol) {
        const { slider, pct, drag } = el._vol;
        slider.disabled = !vol.available;
        slider.setAttribute("aria-label", `Volume · ${vol.label}`);
        if (!drag.busy()) {
          slider.value = vol.level ?? 0;
          pct.textContent = vol.available ? (vol.muted ? "mute" : vol.level) : "—";
          slider.style.setProperty("--fill", `${vol.level ?? 0}%`);
        }
        updateSpeaker(q(".mute"), vol);
        el.classList.toggle("vmuted", vol.muted);
      }
      const sh = q('[data-c="shuffle"]'), rp = q('[data-c="repeat"]');
      if (!md) { el._player.none(); sh.style.visibility = rp.style.visibility = "hidden"; return; }
      q(".np-app").textContent = md.label || md.app || "What's playing";
      el._player.show(md);
      sh.style.visibility = md.shuffle == null ? "hidden" : ""; sh.classList.toggle("on", !!md.shuffle);
      rp.style.visibility = md.repeat == null ? "hidden" : ""; rp.classList.toggle("on", md.repeat > 0); rp.classList.toggle("one", md.repeat === 1);
    },
  };

  W.codex = {
    title: "Codex projects and activity", icon: "⌘", size: { w: 8, h: 4 },
    mount(el, _options, { state }) {
      const page = window.parent === window;
      el.classList.add("codex-chats");
      el.innerHTML = `<div class="codex-head">
        <span class="codex-badge">${glyph("terminal")}</span><strong>Codex</strong>
        <a class="codex-approvals-link" hidden data-noswipe>${glyph("shield-check")}<span>Approvals</span></a>
      </div><div class="codex-views" role="group" aria-label="Codex views" data-noswipe>
        <button type="button" data-view="projects" aria-pressed="true">Projects</button>
        <button type="button" data-view="activity" aria-pressed="false">Activity<span class="codex-active-count" hidden></span></button>
        <button type="button" data-view="recent" aria-pressed="false">Recent</button>
      </div><div class="codex-rows" data-noswipe></div><p class="codex-status" role="status">Loading Codex…</p>`;
      const rows = el.querySelector(".codex-rows");
      const status = el.querySelector(".codex-status");
      const approvalsLink = el.querySelector(".codex-approvals-link");
      const views = el.querySelector(".codex-views");
      const count = el.querySelector(".codex-active-count");
      const endpoint = "/api/codex/chats";
      const recentCount = 4;
      const projectChatCount = 3;
      const controller = new AbortController();
      const expanded = state.codexProjects ||= new Set();
      const opening = new Set();
      let view = state.codexView || "projects";
      let deck, fetching = false;
      let previous = "";
      const flags = { approval: "Needs approval", input: "Needs input", active: "Running", systemError: "Needs attention" };
      const options = () => ({ headers: window.DOCKLY_AUTH(), signal: controller.signal, cache: "no-store" });

      function chatRow(chat, includeProject) {
        const flag = flags[chat.state];
        const detail = [includeProject ? chat.project : null, chat.branch,
          chat.parent ? `Subagent of ${chat.parent}` : chat.agent ? "Subagent" : null].filter(Boolean).join(" · ");
        const title = chat.agent && chat.agent !== chat.title ? `${chat.agent} · ${chat.title}` : chat.title;
        return `<button type="button" data-id="${esc(chat.id)}" data-key="chat:${esc(chat.id)}" data-state="${esc(chat.state)}"${opening.has(chat.id) ? " disabled" : ""}
          title="${esc([`Open ${title} on the desktop`, flag].filter(Boolean).join(" · "))}">
          <span class="chat-icon">${glyph(chat.agent ? "activity" : "message-square")}</span>
          <span class="chat-main"><span class="chat-title">${esc(title)}</span><span class="chat-detail">${esc(detail)}</span></span>
          ${flag ? `<small class="chat-state">${esc(flag)}</small>` : ""}
          <span class="chat-open">${glyph("arrow-up-right")}</span>
        </button>`;
      }

      function render() {
        if (!deck) return;
        const { activity = [], projects = [], chats = [], activity_source: source, more_activity: more } = deck;
        const focused = rows.contains(document.activeElement) ? document.activeElement.dataset.key : null;
        for (const group of rows.querySelectorAll("details[data-project]")) {
          if (group.open) expanded.add(group.dataset.project);
          else expanded.delete(group.dataset.project);
        }
        views.querySelectorAll("[data-view]").forEach((button) => {
          button.setAttribute("aria-pressed", String(button.dataset.view === view));
        });
        count.hidden = !activity.length;
        count.textContent = activity.length ? ` ${activity.length}` : "";

        if (view === "projects") {
          rows.innerHTML = projects.map(({ id, name, chats: group }) => `<details data-project="${esc(id)}"${expanded.has(id) ? " open" : ""}>
            <summary data-key="project:${esc(id)}">${glyph("folder")}<span>${esc(name)}</span>
              </summary>
            <div class="codex-project-rows">${group.length ? group.slice(0, projectChatCount).map((chat) => chatRow(chat, false)).join("")
              : '<p class="codex-inline-status">No recent chats in this project.</p>'}</div>
          </details>`).join("");
        } else {
          rows.innerHTML = (view === "activity" ? activity : chats.slice(0, recentCount)).map((chat) => chatRow(chat, true)).join("");
        }
        if (focused) Array.from(rows.querySelectorAll("[data-key]"))
          .find((element) => element.dataset.key === focused)?.focus({ preventScroll: true });

        if (deck.status === "unavailable") status.textContent = "Install the Codex CLI or ChatGPT desktop app.";
        else if (deck.status === "offline") status.textContent = "Could not read Codex chats. Retrying…";
        else if (view === "activity") {
          status.textContent = source !== "live" ? "Live activity is unavailable. Open Codex on the Mac."
            : more ? "Showing activity from the available chats." : activity.length ? "" : "No running or waiting chats on this App Server.";
        } else if (view === "projects") status.textContent = projects.length ? "" : "No Codex projects or workspaces yet.";
        else status.textContent = chats.length ? "" : "No recent local Codex chats.";
      }

      views.addEventListener("click", (event) => {
        const button = event.target.closest("[data-view]");
        if (!button || view === button.dataset.view) return;
        state.codexView = view = button.dataset.view;
        render();
        rows.scrollTop = 0;
      });
      rows.addEventListener("toggle", (event) => {
        const current = event.target;
        if (!current.matches("details[data-project]") || !current.open) return;
        for (const group of rows.querySelectorAll("details[open]")) {
          if (group !== current) group.open = false;
        }
      }, { capture: true });
      rows.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-id]");
        if (!page || !button || button.disabled) return;
        const id = button.dataset.id;
        opening.add(id);
        button.disabled = true;
        try {
          const opened = await fetch(`${endpoint}/${encodeURIComponent(id)}/open`, { ...options(), method: "POST" });
          if (!controller.signal.aborted) status.textContent = opened.ok ? "Opened on the desktop." : "Could not open the chat.";
        } catch {
          if (!controller.signal.aborted) status.textContent = "Could not reach the Dockly agent.";
        } finally {
          opening.delete(id);
          for (const row of rows.querySelectorAll("button[data-id]")) {
            if (row.dataset.id === id) row.disabled = false;
          }
        }
      });

      async function refresh() {
        if (document.hidden || fetching) return;
        fetching = true;
        try {
          const response = await fetch(endpoint, options());
          if (!response.ok) throw Error();
          const data = await response.json();
          approvalsLink.hidden = !data.approvals?.url || !data.approvals?.count;
          if (!approvalsLink.hidden) {
            approvalsLink.href = data.approvals.url;
            approvalsLink.querySelector("span").textContent = data.approvals.count ? `Approvals (${data.approvals.count})` : "Approvals";
          }
          const key = JSON.stringify([data.status, data.chats, data.projects, data.activity, data.activity_source, data.more_activity]);
          if (key === previous) return;
          previous = key;
          deck = data;
          if (!data.projects && view === "projects") view = "recent";
          render();
        } catch {
          if (!controller.signal.aborted) {
            previous = "";
            deck = { status: "offline" };
            render();
          }
        } finally { fetching = false; }
      }
      if (!page) approvalsLink.onclick = (event) => event.preventDefault();
      refresh();
      const timer = setInterval(refresh, 5000);
      document.addEventListener("visibilitychange", refresh, { signal: controller.signal });
      return () => { clearInterval(timer); controller.abort(); };
    },
  };

  W.codexlimits = {
    title: "Codex usage limits", icon: "◴", size: { w: 4, h: 4 }, fullWidth: true,
    mount(el, _options, { state }) {
      el.classList.add("codex-limits");
      el.innerHTML = `<div class="limit-face">
        <header class="limit-heading"><strong>Usage limits</strong><span class="limit-reset"></span></header>
        <div class="limit-stage">
          <div class="limit-gauge" role="meter" aria-valuemin="0" aria-valuemax="100" hidden></div>
        </div>
        <div class="limit-windows" role="group" aria-label="Usage windows" data-noswipe hidden></div>
        <p class="codex-status" role="status">Loading usage…</p>
      </div>`;
      const gauge = el.querySelector(".limit-gauge");
      const choices = el.querySelector(".limit-windows");
      const resetLabel = el.querySelector(".limit-reset");
      const status = el.querySelector(".codex-status");
      const controller = new AbortController();
      let windows = [], windowLabels = "";

      function dialPosition(percent, radius) {
        const angle = Math.PI * percent / 100;
        const x = 50 - Math.cos(angle) * radius / 2;
        const y = 100 - Math.sin(angle) * radius;
        return `--dial-x:${x.toFixed(2)}%;--dial-y:${y.toFixed(2)}%`;
      }
      const ticks = Array.from({ length: 15 }, (_, index) =>
        `<i class="limit-tick" style="${dialPosition((index + 1) * 6.25, 96)}"></i>`).join("");
      gauge.innerHTML = `<div aria-hidden="true">
        <span class="limit-rail"></span><span class="limit-arc"></span>${ticks}
        <i class="limit-marker"></i>
        <strong class="limit-reading"><span><b></b><sup>%</sup></span><small>left</small></strong>
        <span class="limit-scale"><span>0%</span><span>100%</span></span>
      </div>`;
      const marker = gauge.querySelector(".limit-marker");
      const reading = gauge.querySelector(".limit-reading b");

      function label(minutes) {
        if (minutes === 10080) return "Weekly";
        if (minutes === 1440) return "Daily";
        if (!minutes) return "Usage window";
        if (minutes % 1440 === 0) return `${minutes / 1440}-day`;
        return minutes % 60 === 0 ? `${minutes / 60}-hour` : `${minutes}-min`;
      }
      const resetTime = new Intl.DateTimeFormat([], { weekday: "short", hour: "numeric", minute: "2-digit" });
      function showWindow(index) {
        const selected = windows[index];
        gauge.hidden = !selected;
        resetLabel.textContent = selected?.reset || "";
        if (!selected) return;
        const { title, remaining } = selected;
        state.usageWindow = title;
        el.dataset.reserve = remaining <= 10 ? "critical" : remaining <= 25 ? "low" : "healthy";
        gauge.setAttribute("aria-label", `${title} remaining`);
        gauge.setAttribute("aria-valuenow", String(remaining));
        gauge.setAttribute("aria-valuetext", `${remaining}% remaining`);
        gauge.style.setProperty("--limit-angle", `${remaining * 1.8}deg`);
        marker.style.cssText = dialPosition(remaining, 86);
        reading.textContent = String(remaining);
        for (const button of choices.querySelectorAll("button")) {
          button.setAttribute("aria-pressed", String(Number(button.dataset.window) === index));
        }
      }
      choices.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-window]");
        if (button) showWindow(Number(button.dataset.window));
      });
      async function refresh() {
        if (document.hidden) return;
        try {
          const response = await fetch("/api/codex/limits", { headers: window.DOCKLY_AUTH(), signal: controller.signal, cache: "no-store" });
          if (!response.ok) throw Error();
          const { windows: periods, reset_credits: credits } = await response.json();
          const records = periods.map(({ label: group, minutes, used, resets_at: reset }) => {
            const remaining = Math.max(0, Math.min(100, 100 - Math.round(used)));
            const title = [group, label(minutes)].filter(Boolean).join(" · ");
            const date = reset > 0 && reset < 8.64e12 ? resetTime.format(new Date(reset * 1000)) : "";
            return { remaining, title, reset: date ? `Resets ${date}` : "", icon: minutes >= 1440 ? "chart-no-axes-column" : "clock" };
          });
          const labels = JSON.stringify(records.map(({ title, icon }) => [title, icon]));
          if (labels !== windowLabels) {
            windowLabels = labels;
            choices.innerHTML = records.map(({ title, icon }, index) => `<button type="button" class="limit-choice" data-window="${index}" title="${esc(title)}">
              <span class="limit-choice-icon">${glyph(icon)}</span><span class="limit-choice-label">${esc(title)}</span></button>`).join("");
          }
          windows = records;
          choices.hidden = !windows.length;
          choices.classList.toggle("limit-pair", windows.length === 2);
          showWindow(Math.max(0, windows.findIndex(({ title }) => title === state.usageWindow)));
          status.textContent = !records.length ? "Usage limits unavailable." : credits > 0
            ? `${credits} reset ${credits === 1 ? "credit" : "credits"} available` : "";
        } catch {
          if (!controller.signal.aborted) status.textContent = "Usage limits unavailable. Retrying…";
        }
      }
      refresh();
      const interval = setInterval(refresh, 60000);
      return () => { controller.abort(); clearInterval(interval); };
    },
  };

  window.DOCKLY_WIDGETS = W;
})();
