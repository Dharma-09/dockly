/* Panel runtime: gets the layout, builds the grid, streams metrics over WebSocket. */
(function () {
  const W = window.DOCKLY_WIDGETS;
  const grid = document.getElementById("grid");
  const statusEl = document.getElementById("status");
  const pager = document.getElementById("pager");

  // Token: from ?token=... (first time) then remembered on the phone
  const params = new URLSearchParams(location.search);
  let token = params.get("token");
  try {
    if (token) localStorage.setItem("dockly-token", token);
    else token = localStorage.getItem("dockly-token");
  } catch {}

  let layout = null, page = 0, mounted = [];

  const setStatus = (text, cls) => { statusEl.textContent = text; statusEl.className = "status " + (cls || ""); };

  function askForToken(msg) {
    document.body.innerHTML = `<div class="error-screen"><h2>Dockly</h2><p>${window.DOCKLY_ESC(msg)}</p>
      <input id="t" placeholder="Paste token from the PC settings page" /><button id="b">Connect</button></div>`;
    document.getElementById("b").onclick = () => {
      const t = document.getElementById("t").value.trim();
      location.href = location.pathname + "?token=" + encodeURIComponent(t);
    };
  }

  async function runAction(id) {
    try {
      const r = await fetch(`/api/action/${encodeURIComponent(id)}`, { method: "POST", headers: { "x-dockly-token": token } });
      return r.ok;
    } catch { return false; }
  }

  function render() {
    const { cols, rows } = layout.grid;
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    grid.innerHTML = ""; mounted = [];
    const p = layout.pages[page] || layout.pages[0];
    for (const w of p.widgets) {
      const def = W[w.type];
      const el = document.createElement("div");
      el.className = "card";
      el.style.gridColumn = `${w.x + 1} / span ${w.w}`;
      el.style.gridRow = `${w.y + 1} / span ${w.h}`;
      grid.appendChild(el);
      if (!def) { el.innerHTML = `<div class="label">Unknown widget: ${window.DOCKLY_ESC(w.type)}</div>`; continue; }
      def.mount(el, w.opts || {}, { id: w.id, actions: layout.actions, runAction });
      if (def.update) mounted.push({ def, el });
    }
    pager.innerHTML = layout.pages.length > 1 ? layout.pages.map((_, i) => `<span class="${i === page ? "on" : ""}"></span>`).join("") : "";
  }

  // Swipe left/right to change pages
  let sx = null;
  document.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (sx === null || !layout) return;
    const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) < 80 || layout.pages.length < 2) return;
    page = (page + (dx < 0 ? 1 : -1) + layout.pages.length) % layout.pages.length;
    render();
  });

  function connectWs() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(token)}`);
    ws.onopen = () => setStatus("live", "ok");
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "metrics") for (const m of mounted) { try { m.def.update(msg.data, m.el); } catch (e) { console.error(e); } }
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
    if (layout.theme) {
      document.documentElement.style.setProperty("--accent", layout.theme.accent);
      document.documentElement.style.setProperty("--bg", layout.theme.background);
    }
    render();
    connectWs();
    // Reload layout every 30s so changes from Settings show up without touching the phone
    setInterval(async () => {
      try {
        const r = await fetch("/api/layout", { headers: { "x-dockly-token": token } });
        const fresh = await r.json();
        if (JSON.stringify(fresh) !== JSON.stringify(layout)) { layout = fresh; render(); }
      } catch {}
    }, 30000);
  }

  start();
})();
