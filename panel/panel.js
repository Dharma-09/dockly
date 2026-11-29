/* Panel runtime: gets the layout, builds the grid, streams metrics over WebSocket.
   Also runs inside the Settings editor's live preview (PREVIEW): there the layout is pushed in with
   postMessage so unsaved edits show instantly, and buttons never fire real actions. */
(function () {
  const W = window.DOCKLY_WIDGETS;
  const esc = window.DOCKLY_ESC;
  const grid = document.getElementById("grid");
  const statusEl = document.getElementById("status");
  const pager = document.getElementById("pager");
  const PREVIEW = window.parent !== window;

  // Token: from ?token=... (first time) then remembered on the phone
  const params = new URLSearchParams(location.search);
  let token = params.get("token");
  try {
    if (token) {
      localStorage.setItem("dockly-token", token);
      history.replaceState(null, "", location.pathname); // keep the token out of the address bar / history
    } else token = localStorage.getItem("dockly-token");
  } catch {}

  let layout = null, page = 0, mounted = [], cleanups = [], ws = null;
  const states = {}; // per-widget state that survives re-renders (e.g. a running timer)

  // ---------- theme ----------
  const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function shiftHue(hex, deg) { // accent2 = accent rotated around the colour wheel
    let [r, g, b] = hexToRgb(hex).map((v) => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    }
    h = (h + deg + 360) % 360; s = Math.max(s, 0.55); const ll = Math.min(Math.max(l, 0.6), 0.72);
    const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(ll, 1 - ll); return Math.round(255 * (ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  function applyTheme() {
    const t = layout && layout.theme; if (!t) return;
    const root = document.documentElement.style;
    const a = hexToRgb(t.accent), a2 = shiftHue(t.accent, 55);
    root.setProperty("--accent", t.accent); root.setProperty("--accent-rgb", a.join(", "));
    root.setProperty("--accent2", `rgb(${a2.join(",")})`); root.setProperty("--accent2-rgb", a2.join(", "));
    root.setProperty("--bg", t.background);
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = t.background;
  }

  // ---------- chrome ----------
  let statusTimer = null;
  const setStatus = (text, cls) => {
    statusEl.textContent = text; statusEl.className = "status show " + (cls || "");
    clearTimeout(statusTimer);
    if (cls === "ok") statusTimer = setTimeout(() => statusEl.classList.remove("show"), 1800);
  };

  function askForToken(msg) {
    document.body.innerHTML = `<div class="error-screen"><h2>Dockly</h2><p>${esc(msg)}</p>
      <input id="t" placeholder="Paste token from the PC settings page" /><button id="b">Connect</button></div>`;
    document.getElementById("b").onclick = () => {
      const t = document.getElementById("t").value.trim();
      location.href = location.pathname + "?token=" + encodeURIComponent(t);
    };
  }

  async function runAction(id) {
    if (PREVIEW) return true; // the editor preview must never trigger real actions
    try {
      const r = await fetch(`/api/action/${encodeURIComponent(id)}`, { method: "POST", headers: { "x-dockly-token": token } });
      return r.ok;
    } catch { return false; }
  }

  // ---------- render ----------
  function render() {
    if (!layout) return;
    const { cols, rows } = layout.grid;
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    for (const stop of cleanups) { try { stop(); } catch {} }  // clear old widget timers before rebuilding
    cleanups = []; grid.innerHTML = ""; mounted = [];
    if (page >= layout.pages.length) page = 0;                 // a page was deleted in Settings
    const p = layout.pages[page];
    document.body.classList.toggle("multi", layout.pages.length > 1);
    p.widgets.forEach((w, i) => {
      const def = W[w.type];
      const el = document.createElement("div");
      el.className = "card";
      el.style.setProperty("--i", i);
      el.style.gridColumn = `${w.x + 1} / span ${w.w}`;
      el.style.gridRow = `${w.y + 1} / span ${w.h}`;
      grid.appendChild(el);
      if (!def) { el.innerHTML = `<div class="label">Unknown widget: ${esc(w.type)}</div>`; return; }
      try {
        const stop = def.mount(el, { ...(def.defaults || {}), ...(w.opts || {}) }, { id: w.id, actions: layout.actions, runAction, state: (states[w.id] ||= {}) });
        if (typeof stop === "function") cleanups.push(stop);
      } catch (e) { console.error(e); el.innerHTML = `<div class="label">${esc(w.type)} failed to load</div>`; return; }
      if (def.update) { mounted.push({ def, el }); if (lastMetrics) { try { def.update(lastMetrics, el); } catch {} } }
    });
    pager.innerHTML = layout.pages.length > 1 ? layout.pages.map((_, i) => `<span data-i="${i}" class="${i === page ? "on" : ""}"></span>`).join("") : "";
  }

  function goPage(n, dir) {
    if (!layout || layout.pages.length < 2) return;
    const total = layout.pages.length;
    page = (n + total) % total;
    grid.classList.remove("slide-l", "slide-r"); void grid.offsetWidth; // restart the animation
    grid.classList.add(dir < 0 ? "slide-r" : "slide-l");
    render();
  }

  // Swipe left/right to change pages; tap a pager dot to jump
  let sx = null, sy = null;
  document.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (sx === null || !layout) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (e.target.closest && e.target.closest("textarea")) return; // don't swipe while selecting note text
    goPage(page + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  });
  pager.addEventListener("click", (e) => {
    const i = e.target.dataset && e.target.dataset.i;
    if (i != null) goPage(+i, +i > page ? 1 : -1);
  });

  // First tap: go fullscreen in a normal browser (the Android app is already fullscreen)
  if (!PREVIEW) {
    document.addEventListener("click", function fs() {
      document.removeEventListener("click", fs);
      const d = document.documentElement;
      if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(() => {});
    });
    // Keep the screen awake: it's a desk panel
    const keepAwake = async () => { try { if (navigator.wakeLock) await navigator.wakeLock.request("screen"); } catch {} };
    keepAwake(); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });
  }

  // ---------- live updates ----------
  // The agent stamps every WebSocket message with the layout version (v) and the panel code version (build):
  //   v changed     -> someone pressed Save in Settings: re-fetch the layout now (no 30s wait)
  //   build changed -> Dockly's own files were updated: reload this page
  let lastMetrics = null, serverV = null, serverBuild = null;

  async function refreshLayout() {
    if (PREVIEW) return; // the editor pushes unsaved layouts into the preview
    try {
      const r = await fetch("/api/layout", { headers: { "x-dockly-token": token }, cache: "no-store" });
      if (r.status === 401) return askForToken("Token rejected. It may have been changed on the PC.");
      if (!r.ok) return;
      const fresh = await r.json();
      if (JSON.stringify(fresh) !== JSON.stringify(layout)) { layout = fresh; applyTheme(); render(); }
    } catch {}
  }

  function connectWs() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(token)}`);
    ws.onopen = () => { setStatus("live", "ok"); refreshLayout(); }; // catch edits made while we were disconnected
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type !== "metrics") return;
      if (msg.build) { if (serverBuild && msg.build !== serverBuild) return location.reload(); serverBuild = msg.build; }
      if (msg.v != null) { if (serverV !== null && msg.v !== serverV) refreshLayout(); serverV = msg.v; }
      lastMetrics = msg.data;
      for (const m of mounted) { try { m.def.update(msg.data, m.el); } catch (e) { console.error(e); } }
    };
    ws.onclose = (ev) => {
      if (ev.code === 4401) return askForToken("Token rejected. It may have been changed on the PC.");
      setStatus("reconnecting…", "bad");
      setTimeout(connectWs, 2000);
    };
  }

  async function start() {
    if (!token) return askForToken("No token yet.");
    try {
      const r = await fetch("/api/layout", { headers: { "x-dockly-token": token } });
      if (r.status === 401) return askForToken("Token rejected.");
      layout = await r.json();
    } catch {
      setStatus("PC agent not reachable, retrying…", "bad");
      return setTimeout(start, 3000);
    }
    applyTheme();
    render();
    connectWs();
    if (PREVIEW) return; // the editor pushes layout changes; never overwrite them from the server
    // Changes arrive instantly over the WebSocket (see above); this slow poll is only a safety net.
    setInterval(refreshLayout, 30000);
  }

  // Settings editor -> preview iframe (same origin only)
  window.addEventListener("message", (e) => {
    if (!PREVIEW || e.origin !== location.origin || e.source !== window.parent) return;
    const d = e.data;
    if (!d || d.type !== "dockly-preview" || !d.layout) return;
    layout = d.layout; if (Number.isInteger(d.page)) page = d.page;
    applyTheme(); render();
  });

  start();
  if (PREVIEW) window.parent.postMessage({ type: "dockly-preview-ready" }, location.origin);
})();
