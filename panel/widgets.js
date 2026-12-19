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
    function scrub(track, getDur, onMove, onCommit) {
      let active = false;
      const ratio = (e) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
      track.addEventListener("pointerdown", (e) => { if (!getDur()) return; active = true; try { track.setPointerCapture(e.pointerId); } catch {} onMove(ratio(e)); });
      track.addEventListener("pointermove", (e) => { if (active) onMove(ratio(e)); });
      track.addEventListener("pointerup", (e) => { if (!active) return; active = false; onCommit(ratio(e)); });
      track.addEventListener("pointercancel", () => { active = false; });
    }
    const appIcon = (app) => { const a = String(app || "").toLowerCase(); return a.includes("spotify") ? "ic:spotify" : /brave|chrome|edge|firefox|opera|vivaldi/.test(a) ? "ic:chrome" : ""; };
    return { ICON, anim, skipOf, scrub, appIcon };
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
      el.innerHTML = `<div class="label">${esc(o.label || "Time")}</div><div class="big"></div><div class="sub"></div>`;
      const big = el.querySelector(".big"), sub = el.querySelector(".sub");
      const tick = () => {
        const d = new Date();
        const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: !!o.hour12 });
        big.innerHTML = esc(t) + (o.seconds ? `<span class="sec">${String(d.getSeconds()).padStart(2, "0")}</span>` : "");
        sub.textContent = d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
      };
      tick();
      // size the time to the card: a big hero card gets a big clock, a small card a small one
      const fit = () => {
        const h = el.clientHeight, w = el.clientWidth; if (!h || !w) return;
        const fs = Math.max(26, Math.min(h * 0.46, w * (o.seconds ? 0.2 : 0.23)));
        big.style.fontSize = fs + "px"; sub.style.fontSize = Math.max(11, Math.min(fs * 0.2, 24)) + "px";
      };
      const ro = window.ResizeObserver ? new ResizeObserver(fit) : null; if (ro) ro.observe(el); fit();
      const iv = setInterval(tick, 1000);
      return () => { clearInterval(iv); if (ro) ro.disconnect(); };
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
          <div class="sm-stat"><span>Temperature</span><b>${m.gpu.temp}°C</b></div>
          <div class="sm-stat"><span>Video memory</span><b>${(m.gpu.mem_used_mb / 1024).toFixed(1)} / ${(m.gpu.mem_total_mb / 1024).toFixed(0)} GB</b></div>${bar((m.gpu.mem_used_mb / m.gpu.mem_total_mb) * 100)}`;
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
        q(".sd-gpu .sd-sub").textContent = `${gpu.temp}°C · ${(gpu.mem_used_mb / 1024).toFixed(1)}/${(gpu.mem_total_mb / 1024).toFixed(0)} GB`;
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
        html = head("GPU", Math.round(gpu.percent) + "%", green) + `<div class="sd-dsub">${esc(gpu.name || "GPU")} · ${gpu.temp}°C · video memory ${(gpu.mem_used_mb / 1024).toFixed(1)} / ${(gpu.mem_total_mb / 1024).toFixed(0)} GB</div><canvas class="sd-dcv"></canvas>${meter((gpu.mem_used_mb / gpu.mem_total_mb) * 100, green)}`;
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
    mount(el, o, ctx) {
      const a = ctx.actions[o.action] || { label: "Unset", icon: "❔" };
      el.classList.add("btn");
      if (o.label === false) el.classList.add("nolabel"); // icon-only button: the logo gets the whole card
      const hue = o.hue != null ? Number(o.hue) : hueOf(o.action || a.label);
      el.style.setProperty("--h", hue);
      // iOS-style app icon: "ic:name" from icons.js, or an emoji on a coloured squircle
      el.innerHTML = `<div class="icon" aria-hidden="true">${window.DOCKLY_ICON ? window.DOCKLY_ICON(a.icon || "▶", hue) : esc(a.icon || "▶")}</div><div class="name" aria-hidden="true">${esc(a.label)}</div>`;
      // Keyboards and screen readers: a real button with the action's name. Enter / Space press it, Shift+Enter opens a
      // new window (the long press). Nothing changes for touch.
      el.setAttribute("role", "button"); el.tabIndex = 0;
      el.setAttribute("aria-label", a.label + (a.multi ? " (Shift+Enter: new window)" : ""));
      const say = (ok) => window.DOCKLY_ANNOUNCE && window.DOCKLY_ANNOUNCE(`${a.label}: ${ok ? "done" : "failed"}`);
      if (window.ResizeObserver) new ResizeObserver(() => el.classList.toggle("btn-row", el.clientHeight > 0 && el.clientHeight < 84 && el.clientWidth > el.clientHeight * 1.4)).observe(el);   // a short wide card: icon beside the name
      const tapAnim = () => { el.classList.remove("tap"); void el.offsetWidth; el.classList.add("tap"); setTimeout(() => el.classList.remove("tap"), 750); };
      const ripple = (e) => {
        const r = el.getBoundingClientRect(), rip = document.createElement("span");
        rip.className = "ripple"; rip.style.left = e.clientX - r.left + "px"; rip.style.top = e.clientY - r.top + "px";
        el.appendChild(rip); setTimeout(() => rip.remove(), 650);
      };
      const flash = (ok, cls) => { const c = ok ? cls || "ok" : "err"; el.classList.add(c); setTimeout(() => el.classList.remove(c), 700); };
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
          el.classList.add("hold"); tapAnim(); ripple(e);
          if (navigator.vibrate) navigator.vibrate(8);
          if (!(await ctx.runAction(o.action)).ok) { flash(false); say(false); stop(); return; }
          await new Promise((r) => setTimeout(r, 400));
          while (holding && mine === token) {
            if (navigator.vibrate) navigator.vibrate(4);
            if (!(await ctx.runAction(o.action)).ok) { flash(false); break; }
            await new Promise((r) => setTimeout(r, 110));
          }
        });
        for (const ev of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) el.addEventListener(ev, stop);
        el.addEventListener("keydown", async (e) => {                         // one step per key press (the key repeats by itself when held)
          if ((e.key !== "Enter" && e.key !== " ") || document.querySelector(".dim.on")) return;   // a dimmed screen only wakes up
          e.preventDefault(); tapAnim();
          const r = await ctx.runAction(o.action); if (!r.ok) { flash(false); say(false); }
        });
        window.addEventListener("blur", stop);
        return () => { stop(); window.removeEventListener("blur", stop); };
      }

      // Apps / websites / commands: a tap focuses the window that is ALREADY open (or launches it if it isn't);
      // a long press (about half a second) always opens a NEW window or tab.
      let timer = null, pressing = null, longFired = false;
      const clearPress = () => { clearTimeout(timer); clearTimeout(pressing); el.classList.remove("pressing"); };
      if (a.multi) {
        el.addEventListener("pointerdown", (e) => {
          if (e.button > 0) return;
          longFired = false;
          pressing = setTimeout(() => el.classList.add("pressing"), 160);        // ring grows while you hold
          timer = setTimeout(() => {
            longFired = true; el.classList.remove("pressing"); ripple(e);
            if (navigator.vibrate) navigator.vibrate([14, 40, 22]);
            if (window.DOCKLY_SOUND) window.DOCKLY_SOUND("tap");
            tapAnim(); fire(true);
          }, 520);
        });
        for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, clearPress);
      }
      async function fire(isNew) {
        const busy = setTimeout(() => el.classList.add("busy"), 150);           // only show "working" if the PC is slow to answer
        const r = await ctx.runAction(o.action, isNew ? { new: true } : undefined);
        clearTimeout(busy); el.classList.remove("busy");
        flash(r.ok, r.did === "focused" ? "focused" : "ok"); say(r.ok);
        // the tap itself ticked once (see the click handler); this second buzz means "the PC did it": two light ticks = done, one long buzz = failed
        // (100 ms later at the earliest: a PC that answers instantly must not land inside the tap's own tick, which iOS would swallow)
        setTimeout(() => { if (navigator.vibrate) navigator.vibrate(r.ok ? [10, 45, 10] : [70, 50, 70]); }, 100);
      }
      el.addEventListener("click", (e) => {
        if (longFired) { longFired = false; return; }                           // the long press already did its thing
        if (navigator.vibrate) navigator.vibrate(15);
        if (window.DOCKLY_SOUND) window.DOCKLY_SOUND("tap");
        tapAnim(); ripple(e); fire(false);
      });
      el.addEventListener("keydown", (e) => {
        if ((e.key !== "Enter" && e.key !== " ") || document.querySelector(".dim.on")) return;   // a dimmed screen only wakes up
        e.preventDefault();
        if (e.repeat) return;                                                   // holding the key must not fire it again and again
        if (window.DOCKLY_SOUND) window.DOCKLY_SOUND("tap");
        tapAnim(); fire(!!(e.shiftKey && a.multi));
      });
    },
  };


  // ---------- Weather: big temperature, "Rainy - City", H/L, and a soft 3D-style cloud in the corner ----------
  let svgSeq = 0;
  function weatherArt(kind, night) { // inline SVG illustration, drawn with gradients (no image files); night = moon + darker clouds
    const id = "wx" + ++svgSeq;
    const dark = kind === "rain" || kind === "storm";
    const c = dark ? ["#dfe4ef", "#98a0b3", "#525a6b", "#2d323e"] : night ? ["#d3d9ee", "#9aa3c4", "#59628a", "#2d3250"] : ["#ffffff", "#e3e7ef", "#a2a9b9", "#626a7b"];
    const defs = `<defs>
      <radialGradient id="${id}c" cx="32%" cy="20%" r="88%"><stop offset="0" stop-color="${c[0]}"/><stop offset=".42" stop-color="${c[1]}"/><stop offset=".78" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[3]}"/></radialGradient>
      <radialGradient id="${id}u" cx="40%" cy="38%" r="70%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffd54a"/><stop offset="1" stop-color="#ff8f1f"/></radialGradient>
      <filter id="${id}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".4"/></filter>
      <filter id="${id}b"><feGaussianBlur stdDeviation="7"/></filter>
      <radialGradient id="${id}o" cx="38%" cy="34%" r="75%"><stop offset="0" stop-color="#fffef4"/><stop offset=".6" stop-color="#dfe5f7"/><stop offset="1" stop-color="#aab4d6"/></radialGradient>
      <filter id="${id}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>`;
    const blobs = [[58, 104, 36], [104, 78, 50], [152, 100, 40], [92, 114, 44], [138, 122, 34], [30, 122, 26], [180, 124, 24]];
    const cloud = (tf = "") => `<g transform="${tf}" filter="url(#${id}s)">${blobs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}c)"/>`).join("")}
      ${blobs.map(([x, y, r]) => `<circle cx="${x - r * .3}" cy="${y - r * .34}" r="${r * .55}" fill="#fff" opacity="${dark ? ".16" : ".32"}" filter="url(#${id}b)"/>`).join("")}</g>`;
    const sun = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r * 1.7}" fill="#ffb02e" opacity=".35" filter="url(#${id}g)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}u)"/>`;
    const moon = (cx, cy, r) => `<mask id="${id}m"><rect width="210" height="200" fill="#fff"/><circle cx="${cx + r * .55}" cy="${cy - r * .22}" r="${r * .86}" fill="#000"/></mask><circle cx="${cx}" cy="${cy}" r="${r * 1.6}" fill="#cfd9ff" opacity=".22" filter="url(#${id}g)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}o)" mask="url(#${id}m)"/>`;
    const lamp = night ? moon : sun;   // the sky body: sun by day, crescent moon at night
    let body = "";
    if (kind === "clear") body = lamp(135, 90, 52);
    else if (kind === "partly") body = lamp(78, 66, 38) + cloud("translate(22 22) scale(.86)");
    else if (kind === "fog") body = [0, 1, 2, 3].map((i) => `<rect x="${24 + (i % 2) * 22}" y="${62 + i * 28}" width="${150 - (i % 2) * 18}" height="14" rx="7" fill="url(#${id}c)" opacity="${.95 - i * .15}"/>`).join("");
    else {
      body = cloud();
      if (kind === "rain") body += [0, 1, 2, 3, 4, 5].map((i) => `<line x1="${62 + i * 21}" y1="${150 + (i % 2) * 8}" x2="${54 + i * 21}" y2="${172 + (i % 2) * 8}" stroke="#a8ceff" stroke-width="4" stroke-linecap="round" opacity=".85"/>`).join("");
      if (kind === "storm") body += `<polygon points="118,128 94,168 112,168 102,196 140,150 120,150 132,128" fill="#ffd84a" stroke="#ffb400" stroke-width="2" stroke-linejoin="round"/>`;
      if (kind === "snow") body += [[70, 158], [100, 172], [130, 156], [158, 170], [86, 186], [120, 190]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#fff" opacity=".9"/>`).join("");
    }
    return `<svg viewBox="0 0 210 200" xmlns="http://www.w3.org/2000/svg">${defs}${body}</svg>`;
  }
  // The animated sky behind the weather card: clouds drift across, rain / snow fall, stars twinkle at night. Pure CSS transforms (cheap).
  function weatherSky(kind, night) {
    const cl = { clear: 1, partly: 3, cloud: 5, fog: 4, rain: 5, storm: 5, snow: 4 }[kind] || 3;
    const dk = kind === "rain" || kind === "storm" || kind === "cloud" || kind === "fog";
    let h = "";
    if (night && (kind === "clear" || kind === "partly")) for (let i = 0; i < 16; i++) h += `<i class="wx-star" style="left:${(i * 37 + 11) % 96}%;top:${(i * 53 + 7) % 62}%;animation-delay:${-(i % 7) * 0.6}s;animation-duration:${2.4 + (i % 4) * 0.7}s"></i>`;
    for (let i = 0; i < cl; i++) h += `<i class="wx-cl${dk ? " dk" : ""}" style="top:${[6, 26, 46, 14, 36][i % 5]}%;--d:${34 + i * 9}s;--dl:${-i * 13}s;transform-origin:left;scale:${0.8 + (i % 3) * 0.25}"></i>`;
    if (kind === "rain" || kind === "storm") for (let i = 0; i < 18; i++) h += `<i class="wx-drop" style="left:${(i * 29 + 5) % 100}%;animation-delay:${-(i * 0.17) % 1.2}s;animation-duration:${0.7 + (i % 4) * 0.12}s"></i>`;
    if (kind === "snow") for (let i = 0; i < 16; i++) h += `<i class="wx-flake" style="left:${(i * 31 + 9) % 100}%;animation-delay:${-i * 0.9}s;animation-duration:${5 + (i % 5)}s"></i>`;
    if (kind === "storm") h += `<i class="wx-flash"></i>`;
    return h;
  }
  const WX = { // open-meteo weather_code -> illustration + text
    0: ["clear", "Clear"], 1: ["clear", "Mostly clear"], 2: ["partly", "Partly cloudy"], 3: ["cloud", "Cloudy"], 45: ["fog", "Foggy"], 48: ["fog", "Foggy"],
    51: ["rain", "Drizzle"], 53: ["rain", "Drizzle"], 55: ["rain", "Drizzle"], 56: ["rain", "Freezing drizzle"], 57: ["rain", "Freezing drizzle"],
    61: ["rain", "Rainy"], 63: ["rain", "Rainy"], 65: ["rain", "Heavy rain"], 66: ["rain", "Freezing rain"], 67: ["rain", "Freezing rain"],
    71: ["snow", "Snowy"], 73: ["snow", "Snowy"], 75: ["snow", "Heavy snow"], 77: ["snow", "Snow grains"], 80: ["rain", "Showers"], 81: ["rain", "Showers"], 82: ["rain", "Heavy showers"],
    85: ["snow", "Snow showers"], 86: ["snow", "Snow showers"], 95: ["storm", "Stormy"], 96: ["storm", "Stormy"], 99: ["storm", "Stormy"],
  };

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
      el.innerHTML = `<div class="wx-sky"></div><div class="wx-art"></div><div class="wx-text"><div class="wx-temp">–° ${unitTxt}</div><div class="wx-cond">${esc(o.city || "Weather")}</div></div><div class="wx-hl"></div>`;
      const unit = o.fahrenheit ? "&temperature_unit=fahrenheit&wind_speed_unit=mph" : "";
      let lastKind = "", got = false, dead = false;
      const anim = o.anim !== false;   // option "Animated sky"
      const show = (w, place) => {
        const [kind, txt] = WX[w.code] || ["cloud", "Weather"];
        el.querySelector(".wx-temp").textContent = `${Math.round(w.temp)}° ${unitTxt}`;
        el.querySelector(".wx-cond").textContent = place ? `${txt} - ${place}` : txt;
        el.querySelector(".wx-hl").textContent = `H:${Math.round(w.high)}° L:${Math.round(w.low)}°`;
        const night = w.day != null ? !w.day : (() => { const hr = new Date().getHours(); return hr < 6 || hr >= 19; })();   // the PC says; else guess from the hour
        const sig = kind + (night ? "n" : "d");
        if (sig !== lastKind) {
          lastKind = sig; el.querySelector(".wx-art").innerHTML = weatherArt(kind, night);
          el.classList.toggle("wx-night", night); el.classList.toggle("wx-day", !night); el.classList.toggle("wx-anim", anim); el.dataset.wx = kind;
          el.querySelector(".wx-sky").innerHTML = weatherSky(kind, night);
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
        const j = await r.json();
        show({ temp: j.current.temperature_2m, code: j.current.weather_code, high: j.daily.temperature_2m_max[0], low: j.daily.temperature_2m_min[0], day: j.current.is_day }, o.city);
      };
      const load = async () => {
        if (window.DOCKLY_DEMO) {   // ?demo=1: fixed sample weather (documentation screenshots, no network)
          el.querySelector(".wx-temp").textContent = "7° C"; el.querySelector(".wx-cond").textContent = o.city ? `Cloudy - ${o.city}` : "Cloudy";
          el.querySelector(".wx-hl").textContent = "H:9° L:2°"; el.querySelector(".wx-art").innerHTML = weatherArt("cloud"); return;
        }
        try { await viaAgent(); }
        catch (e) {
          // show WHY (so "unavailable" can be diagnosed): 401 = pair this phone again, 503 = the PC has no internet / location
          const why = /^\d+$/.test(String(e.message)) ? ` (${e.message})` : e.message && e.message !== "Failed to fetch" ? ` (${String(e.message).slice(0, 28)})` : "";
          if (o.auto) { if (!got && !dead) el.querySelector(".wx-cond").textContent = "Weather unavailable" + why; return; }
          try { await direct(); } catch { if (!got) el.querySelector(".wx-cond").textContent = "Weather unavailable"; }
        }
      };
      load();
      const retry = setTimeout(() => { if (!got) load(); }, 20000);   // first try can fail while the PC is still waking its network
      const iv = setInterval(load, 15 * 60 * 1000);
      return () => { dead = true; clearInterval(iv); clearTimeout(retry); };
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

  // ?fast=1 (test switch): every focus timer counts seconds instead of minutes, so a whole Pomodoro cycle can be
  // checked in under a minute. Read here, before panel.js tidies the address bar.
  const TIMER_FAST = new URLSearchParams(location.search).has("fast");
  const TIMER_PRESETS = [15, 25, 50];
  let timerAC = null;
  function timerChime() {   // two soft notes made with Web Audio (no sound file); only when the card option is on
    try {
      timerAC = timerAC || new (window.AudioContext || window.webkitAudioContext)();
      if (timerAC.state === "suspended") timerAC.resume();
      [[660, 0], [880, 0.22]].forEach(([f, at]) => {
        const o = timerAC.createOscillator(), g = timerAC.createGain(), t = timerAC.currentTime + at;
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(timerAC.destination); o.start(t); o.stop(t + 0.55);
      });
    } catch {}
  }
  const today = () => new Date().toDateString();
  function timerRounds(id, add) {   // focus rounds finished today, kept on the phone until midnight
    const key = "dockly-timer-rounds-" + id;
    let r = { day: today(), n: 0 };
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); if (v && v.day === r.day) r = v; } catch {}
    if (add) { r.n += add; try { localStorage.setItem(key, JSON.stringify(r)); } catch {} }
    return r.n;
  }

  W.timer = {
    title: "Focus timer", icon: "⏱️", size: { w: 3, h: 2 },
    fields: [
      { key: "minutes", label: "Minutes", type: "number", min: 1, max: 600 },
      { key: "pomodoro", label: "Pomodoro: start a 5-minute break after each round (15 after every 4th)", type: "bool" },
      { key: "chime", label: "Soft chime when time is up", type: "bool" },
    ],
    defaults: { minutes: 25, pomodoro: false, chime: false },
    mount(el, o, ctx) {
      el.classList.add("timer");
      const unit = TIMER_FAST ? 1 : 60;
      const lenKey = "dockly-timer-len-" + ctx.id;
      let saved = 0;
      try { saved = Number(localStorage.getItem(lenKey)) || 0; } catch {}
      const focusMin = () => Math.max(1, saved || Number(o.minutes) || 25);
      // State lives in ctx.state (kept across re-renders) so swiping pages doesn't reset the countdown.
      // Time is tracked as an absolute end timestamp, so it stays right even if the tab was throttled.
      const st = ctx.state;
      if (!st.phase) st.phase = "focus";
      const total = () => (st.phase === "break" ? st.breakMin : focusMin()) * unit;
      if (st.left == null) st.left = total();
      let iv = null;
      // Sand timer: the sand in the top bulb runs down into the bottom one as the time passes.
      const GLASS = "M14 10H50C50 28 38 34 34 40C38 46 50 52 50 70H14C14 52 26 46 30 40C26 34 14 28 14 10Z";
      const uid = "hg" + Math.random().toString(36).slice(2, 7);
      el.innerHTML = `<div class="label"><span class="ph">Focus timer</span><span class="cnt"></span></div><div class="gauge-row"><div class="hg"><svg viewBox="0 0 64 80">
          <defs><clipPath id="${uid}"><path d="${GLASS}"/></clipPath></defs>
          <path d="${GLASS}" class="hg-glass"/>
          <g clip-path="url(#${uid})"><rect class="hg-top sand" x="0" width="64"/><rect class="hg-bot sand" x="0" width="64"/><line class="hg-fall" x1="32" x2="32" y1="38"/></g>
          <rect class="hg-cap" x="9" y="4" width="46" height="5" rx="2.5"/><rect class="hg-cap" x="9" y="71" width="46" height="5" rx="2.5"/></svg></div>
        <div class="gauge-info"><button class="big" aria-label="Choose the length"></button>
          <div class="row ctl"><button class="go">Start</button><button class="reset">Reset</button></div>
          <div class="row presets" hidden>${TIMER_PRESETS.map((m) => `<button data-m="${m}">${m}</button>`).join("")}</div></div></div>`;
      const big = el.querySelector(".big"), go = el.querySelector(".go"), hg = el.querySelector(".hg");
      const ph = el.querySelector(".ph"), cnt = el.querySelector(".cnt"), ctl = el.querySelector(".ctl"), pre = el.querySelector(".presets");
      const sTop = el.querySelector(".hg-top"), sBot = el.querySelector(".hg-bot"), fall = el.querySelector(".hg-fall");
      const remaining = () => (st.endAt ? Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000)) : st.left);
      const draw = () => {
        const s = remaining();
        big.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
        const f = Math.min(1, Math.max(0, s / total()));                    // fraction of the time still left
        const topY = 38 - f * 28, botY = 70 - (1 - f) * 30;                   // sand levels (top bulb y 10..38, bottom 40..70)
        sTop.setAttribute("y", topY); sTop.setAttribute("height", Math.max(0, 40 - topY));
        sBot.setAttribute("y", botY); sBot.setAttribute("height", Math.max(0, 70 - botY));
        fall.setAttribute("y2", botY); fall.style.display = st.endAt && f > 0 ? "" : "none";   // thin stream only while it runs
        const n = timerRounds(ctx.id, 0);
        ph.textContent = st.phase === "break" ? (st.breakMin >= 15 ? "Long break" : "Break") : "Focus timer";
        cnt.textContent = n ? ` \u00b7 ${n} ${n === 1 ? "round" : "rounds"} today` : "";
        el.classList.toggle("on-break", st.phase === "break");
      };
      const flip = () => { hg.classList.remove("flip"); void hg.offsetWidth; hg.classList.add("flip"); };
      const alertDone = () => {
        if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
        el.classList.remove("done"); void el.offsetWidth; el.classList.add("done");
        if (o.chime) timerChime();
      };
      const stop = () => { if (st.endAt) st.left = remaining(); st.endAt = null; clearInterval(iv); iv = null; go.textContent = "Start"; };
      const start = () => { st.endAt = Date.now() + st.left * 1000; run(); };
      const finished = () => {
        stop(); flip(); alertDone();
        if (st.phase === "focus") {
          const n = timerRounds(ctx.id, 1);
          if (o.pomodoro) {                                                 // break starts by itself...
            st.phase = "break"; st.breakMin = n % 4 === 0 ? 15 : 5; st.left = total(); draw(); start(); return;
          }
        } else st.phase = "focus";                                         // ...the next focus round waits for a tap
        st.left = total(); draw();
      };
      // one tick for everything (no per-frame timers): only while the timer runs
      const run = () => {
        go.textContent = "Pause"; clearInterval(iv);
        iv = setInterval(() => { draw(); if (remaining() <= 0) finished(); }, 500);
      };
      const showPresets = (v) => { pre.hidden = !v; ctl.hidden = v; };
      big.onclick = () => { if (!st.endAt && st.phase === "focus") showPresets(pre.hidden); };
      pre.onclick = (e) => {
        const b = e.target.closest("button[data-m]"); if (!b) return;
        saved = +b.dataset.m; try { localStorage.setItem(lenKey, String(saved)); } catch {}
        st.left = total(); showPresets(false); draw(); flip();
      };
      go.onclick = () => (st.endAt ? stop() : start());
      el.querySelector(".reset").onclick = () => { stop(); st.phase = "focus"; st.left = total(); showPresets(false); draw(); flip(); };
      if (st.endAt) run();
      draw();
      return () => clearInterval(iv);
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
    el._np = null; el._pend = null; el._seekHold = null;
    const now = () => performance.now();
    const pos = () => {
      const s = el._np; if (!s) return 0;
      if (s.scrub != null) return s.scrub * s.duration;                          // finger on the bar
      const p = s.position + (s.playing ? (now() - s.at) / 1000 : 0);
      return s.duration ? Math.min(p, s.duration) : p;
    };
    const draw = () => {
      const s = el._np; if (!s) return;
      q(".cur").textContent = fmtTime(pos()); q(".dur").textContent = s.duration ? fmtTime(s.duration) : "live";
      q(".np-track i").style.width = s.duration ? `${Math.min(100, (pos() / s.duration) * 100)}%` : "0%";
    };
    const iv = setInterval(draw, 250);
    const seekTo = (sec) => {                                                       // tap/drag on the bar, or +-15 s
      const s = el._np; if (!s || !s.duration) return;
      sec = clamp(sec, 0, s.duration);
      el._np = { ...s, position: sec, at: now(), scrub: null }; el._seekHold = { pos: sec, until: now() + 1300 };
      draw(); ctx.media("seek", Math.round(sec), el._sid);
    };
    // fit(): decide what is shown from the card's real size. Narrow card -> only the important controls.
    const fit = () => { const w = el.clientWidth; el.classList.toggle("w-xs", w < 300); el.classList.toggle("w-sm", w >= 300 && w < 480); el.classList.toggle("w-md", w >= 480); };
    let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(el); } fit();

    q(ctl).addEventListener("click", (e) => {
      const b = e.target.closest("button[data-c]"); if (!b) return;
      if (navigator.vibrate) navigator.vibrate(10);
      const c = b.dataset.c;
      if (c === "playpause") {
        const s = el._np, playing = s ? !s.playing : true;
        if (s) el._np = { ...s, position: pos(), at: now(), playing };
        el._pend = { val: playing, until: now() + 1500 };                          // don't let a stale server update flip it back
        el.classList.toggle("paused", !playing); MU.anim(b, "pop"); ctx.media("playpause", undefined, el._sid);
      } else if (c === "prev" || c === "next") { MU.anim(b, c === "prev" ? "nudgeL" : "nudgeR"); ctx.media(c, undefined, el._sid); }
      else if (c === "back" || c === "fwd") { MU.anim(b, c === "back" ? "spinL" : "spinR"); seekTo(pos() + (c === "back" ? -15 : 15)); }
      else if (c === "shuffle" || c === "repeat") { b.classList.toggle("on"); MU.anim(b, "pop"); ctx.media(c, undefined, el._sid); }
    });
    MU.scrub(q(".np-track"), () => el._np && el._np.duration,
      (ratio) => { el._np.scrub = ratio; draw(); }, (ratio) => seekTo(ratio * el._np.duration));

    return {
      cleanup: () => { clearInterval(iv); if (ro) ro.disconnect(); },
      none() {
        el.classList.add("idle", "paused"); el._np = null;
        q(".np-t").textContent = "Nothing playing"; q(".np-a").textContent = "Play something on your PC";
        q(".np-art").style.backgroundImage = ""; q(".np-art").textContent = "♪"; el.style.setProperty("--art", "none"); el._art = undefined;
        const ai = q(".np-appic"); if (ai) ai.innerHTML = "";
        q(".cur").textContent = "0:00"; q(".dur").textContent = "0:00"; q(".np-track i").style.width = "0%";
      },
      show(md) {
        el.classList.remove("idle");
        const t = now();
        let playing = md.playing, position = md.position;
        if (el._pend && t < el._pend.until) playing = el._pend.val;                  // our tap wins for a moment
        if (el._seekHold && t < el._seekHold.until && Math.abs(md.position - el._seekHold.pos) > 2) position = el._seekHold.pos;
        el.classList.toggle("paused", !playing);
        const keepScrub = el._np && el._np.scrub != null ? el._np.scrub : null;
        el._np = { position, duration: md.duration, playing, at: t, scrub: keepScrub };
        const canSeek = md.can_seek !== false && md.duration > 0;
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
      el.querySelector('[data-c="mute"]').addEventListener("click", (e) => {
        if (navigator.vibrate) navigator.vibrate(10);
        const b = e.currentTarget, nowMuted = !el.classList.contains("vmuted");
        el.classList.toggle("vmuted", nowMuted); b.innerHTML = nowMuted ? IC.muted : IC.volHigh; MU.anim(b, "pop"); ctx.volume({ mute: "toggle" });
      });
      return p.cleanup;
    },
    update(m, el) {
      el._lastM = m;
      const md0 = m.media || (window.DOCKLY_DEMO ? demoMedia() : null), vol = m.volume, mb = el.querySelector('[data-c="mute"]');
      const md = md0 ? stackShow(el, md0) : null;
      mb.style.display = vol ? "" : "none";
      if (vol) { el.classList.toggle("vmuted", vol.muted); const ic = speakerIcon(vol); if (mb._ic !== ic) { mb._ic = ic; mb.innerHTML = ic; } }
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
      el.innerHTML = `<div class="mc-in"><div class="mc-vol" data-noswipe><span class="pct">50</span><div class="vtrack" role="slider" aria-label="Volume" aria-orientation="vertical"><i></i></div><button class="mute" aria-label="Mute">${IC.volHigh}</button></div><div class="mc-main">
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
      // volume: a VERTICAL slider - drag (or tap) up = louder, down = quieter (sent ~10x/s); tap the speaker to mute
      const vt = q(".mc-vol .vtrack"), pct = q(".mc-vol .pct");
      let dragging = false, active = false, lastSend = 0, hold = null, level = 50;
      const slider = { get value() { return level; }, set value(v) { level = Math.round(+v); vt.style.setProperty("--fill", level + "%"); }, style: vt.style };
      const fromY = (e) => { const r = vt.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(100, (1 - (e.clientY - r.top) / r.height) * 100))); };
      const col = q(".mc-vol");   // the whole column is the touch target, so the thin bar is still easy to grab
      let liveT = null;
      const awake = () => { col.classList.add("live"); clearTimeout(liveT); liveT = setTimeout(() => col.classList.remove("live"), 2600); };   // grey until you touch it
      const move = (e, final) => {
        awake();
        const before = level; slider.value = fromY(e); pct.textContent = level; dragging = true;
        if (Math.floor(level / 5) !== Math.floor(before / 5) && navigator.vibrate) navigator.vibrate(4);   // a soft tick every 5 %
        const t = performance.now(); if (final || t - lastSend > 90) { lastSend = t; ctx.volume({ level }); }
        clearTimeout(hold); hold = setTimeout(() => { dragging = false; }, 450);
      };
      col.addEventListener("pointerdown", (e) => { if (e.target.closest(".mute")) return; active = true; try { col.setPointerCapture(e.pointerId); } catch {} move(e); });
      col.addEventListener("pointermove", (e) => { if (active) move(e); });
      col.addEventListener("pointerup", (e) => { if (!active) return; active = false; move(e, true); });
      col.addEventListener("pointercancel", () => { active = false; });
      q(".mute").addEventListener("click", (e) => {
        if (navigator.vibrate) navigator.vibrate(10);
        const b = e.currentTarget, nowMuted = !el.classList.contains("vmuted"); awake();
        el.classList.toggle("vmuted", nowMuted); b.innerHTML = nowMuted ? IC.muted : IC.volHigh; pct.textContent = nowMuted ? "mute" : slider.value;
        MU.anim(b, "pop"); ctx.volume({ mute: "toggle" });
      });
      el._vol = { slider, pct, isDragging: () => dragging };
      return () => { p.cleanup(); clearTimeout(hold); };
    },
    update(m, el) {
      el._lastM = m;
      const q = (s) => el.querySelector(s), md0 = m.media || (window.DOCKLY_DEMO ? demoMedia() : null), vol = m.volume;
      const md = md0 ? stackShow(el, md0) : null;
      q(".mc-vol").style.display = vol ? "" : "none";
      if (vol && !el._vol.isDragging()) {
        el._vol.slider.value = vol.level; el._vol.pct.textContent = vol.muted ? "mute" : vol.level;
        const mb = q(".mute"), ic = speakerIcon(vol); if (mb._ic !== ic) { mb._ic = ic; mb.innerHTML = ic; }
        el.classList.toggle("vmuted", vol.muted); el._vol.slider.style.setProperty("--fill", vol.level + "%");
      }
      const sh = q('[data-c="shuffle"]'), rp = q('[data-c="repeat"]');
      if (!md) { el._player.none(); sh.style.visibility = rp.style.visibility = "hidden"; return; }
      q(".np-app").textContent = md.label || md.app || "What's playing";
      el._player.show(md);
      sh.style.visibility = md.shuffle == null ? "hidden" : ""; sh.classList.toggle("on", !!md.shuffle);
      rp.style.visibility = md.repeat == null ? "hidden" : ""; rp.classList.toggle("on", md.repeat > 0); rp.classList.toggle("one", md.repeat === 1);
    },
  };

  window.DOCKLY_WIDGETS = W;
})();
