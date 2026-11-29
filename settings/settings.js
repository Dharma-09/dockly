/* Settings editor: drag/resize grid editor, widget options, actions table, pairing. */
(function () {
  const W = window.DOCKLY_WIDGETS;
  const $ = (s) => document.querySelector(s);
  let cfg = null, page = 0, selected = null;

  const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 1800); };
  const uid = (p) => p + Math.random().toString(36).slice(2, 7);
  const curPage = () => cfg.pages[page];
  const esc = window.DOCKLY_ESC;

  // ---------- tabs ----------
  document.querySelectorAll("nav button").forEach((b) => b.onclick = () => {
    document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.id === "tab-" + b.dataset.tab));
    if (b.dataset.tab === "connect") loadPairing();
  });

  // ---------- layout editor ----------
  function renderPages() {
    $("#pageSel").innerHTML = cfg.pages.map((p, i) => `<option value="${i}" ${i === page ? "selected" : ""}>${esc(p.name)}</option>`).join("");
  }

  function renderEditor() {
    const ed = $("#editor");
    const { cols, rows } = cfg.grid;
    ed.style.backgroundSize = `${100 / cols}% ${100 / rows}%`;
    ed.innerHTML = "";
    for (const w of curPage().widgets) {
      const el = document.createElement("div");
      el.className = "w" + (selected === w.id ? " sel" : "");
      el.style.left = `${(w.x / cols) * 100}%`; el.style.top = `${(w.y / rows) * 100}%`;
      el.style.width = `${(w.w / cols) * 100}%`; el.style.height = `${(w.h / rows) * 100}%`;
      const sub = w.type === "button" ? (cfg.actions[w.opts.action]?.label || "no action") : `${w.w}×${w.h}`;
      el.innerHTML = `<div class="t">${esc(W[w.type]?.title || w.type)}</div><div class="s">${esc(sub)}</div><div class="rz"></div>`;
      el.addEventListener("pointerdown", (e) => startDrag(e, w, e.target.classList.contains("rz")));
      ed.appendChild(el);
    }
  }

  function startDrag(e, w, resizing) {
    e.preventDefault();
    selected = w.id; renderEditor(); renderProps();
    const ed = $("#editor").getBoundingClientRect();
    const cw = ed.width / cfg.grid.cols, ch = ed.height / cfg.grid.rows;
    const start = { x: e.clientX, y: e.clientY, wx: w.x, wy: w.y, ww: w.w, wh: w.h };
    const move = (ev) => {
      const dx = Math.round((ev.clientX - start.x) / cw), dy = Math.round((ev.clientY - start.y) / ch);
      if (resizing) {
        w.w = Math.max(1, Math.min(cfg.grid.cols - w.x, start.ww + dx));
        w.h = Math.max(1, Math.min(cfg.grid.rows - w.y, start.wh + dy));
      } else {
        w.x = Math.max(0, Math.min(cfg.grid.cols - w.w, start.wx + dx));
        w.y = Math.max(0, Math.min(cfg.grid.rows - w.h, start.wy + dy));
      }
      renderEditor();
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); renderProps(); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function renderProps() {
    const box = $("#props");
    const w = curPage().widgets.find((x) => x.id === selected);
    if (!w) { box.innerHTML = `<p class="muted">Click a widget to edit it. Drag to move, drag the corner to resize.</p>`; return; }
    const actionOpts = Object.entries(cfg.actions).map(([id, a]) =>
      `<option value="${esc(id)}" ${w.opts.action === id ? "selected" : ""}>${esc(a.icon || "")} ${esc(a.label)} (${esc(id)})</option>`).join("");
    box.innerHTML = `
      <h3 style="margin-top:0">${esc(W[w.type]?.title || w.type)}</h3>
      <label>Position x,y <input value="${w.x},${w.y}" disabled /></label>
      <label>Size w×h <input value="${w.w}×${w.h}" disabled /></label>
      ${w.type === "button" ? `<label>Action <select id="pAction">${actionOpts}</select></label>` : ""}
      <label>Options (JSON) <textarea id="pOpts">${esc(JSON.stringify(w.opts, null, 2))}</textarea></label>
      <button id="pApply">Apply options</button> <button id="pDel" class="danger">Delete</button>`;
    $("#pApply").onclick = () => {
      try { w.opts = JSON.parse($("#pOpts").value || "{}"); renderEditor(); toast("Options applied"); }
      catch { toast("Invalid JSON"); }
    };
    $("#pDel").onclick = () => { curPage().widgets = curPage().widgets.filter((x) => x !== w); selected = null; renderEditor(); renderProps(); };
    const pa = $("#pAction");
    if (pa) pa.onchange = () => { w.opts.action = pa.value; $("#pOpts").value = JSON.stringify(w.opts, null, 2); renderEditor(); };
  }

  $("#pageSel").onchange = (e) => { page = +e.target.value; selected = null; renderEditor(); renderProps(); };
  $("#addPage").onclick = () => {
    const name = prompt("Page name?", `Page ${cfg.pages.length + 1}`); if (!name) return;
    cfg.pages.push({ name, widgets: [] }); page = cfg.pages.length - 1; renderPages(); renderEditor();
  };
  $("#delPage").onclick = () => {
    if (cfg.pages.length < 2) return toast("Need at least one page");
    if (!confirm(`Delete page "${curPage().name}"?`)) return;
    cfg.pages.splice(page, 1); page = 0; renderPages(); renderEditor(); renderProps();
  };
  $("#addType").innerHTML = Object.entries(W).map(([k, v]) => `<option value="${esc(k)}">${esc(v.title)}</option>`).join("");
  $("#addWidget").onclick = () => {
    const type = $("#addType").value;
    const opts = type === "button" ? { action: Object.keys(cfg.actions)[0] } : type === "weather" ? { lat: 51.51, lon: -0.13, city: "London" } : {};
    const w = { id: uid("w"), type, x: 0, y: 0, w: type === "button" ? 2 : 3, h: 2, opts };
    curPage().widgets.push(w); selected = w.id; renderEditor(); renderProps();
  };
  $("#accent").oninput = (e) => { cfg.theme.accent = e.target.value; };

  // ---------- actions table ----------
  function renderActions() {
    const kinds = ["url", "app", "command", "hotkey", "media", "system"];
    $("#actionsTable tbody").innerHTML = Object.entries(cfg.actions).map(([id, a]) => `
      <tr data-id="${esc(id)}">
        <td><code>${esc(id)}</code></td>
        <td><input data-f="icon" value="${esc(a.icon || "")}" /></td>
        <td><input data-f="label" value="${esc(a.label || "")}" /></td>
        <td><select data-f="kind">${kinds.map((k) => `<option ${a.kind === k ? "selected" : ""}>${k}</option>`).join("")}</select></td>
        <td><input data-f="value" value="${esc(a.value || "")}" /></td>
        <td><button data-del>✕</button></td>
      </tr>`).join("");
    document.querySelectorAll("#actionsTable tr[data-id]").forEach((tr) => {
      const id = tr.dataset.id;
      tr.querySelectorAll("[data-f]").forEach((inp) => inp.oninput = inp.onchange = () => { cfg.actions[id][inp.dataset.f] = inp.value; });
      tr.querySelector("[data-del]").onclick = () => { delete cfg.actions[id]; renderActions(); };
    });
  }
  $("#addAction").onclick = () => { cfg.actions[uid("a")] = { label: "New", icon: "⭐", kind: "url", value: "https://" }; renderActions(); };

  // ---------- connect tab ----------
  async function loadPairing() {
    const p = await (await fetch("/api/pair")).json();
    $("#usbUrl").value = p.usb_url;
    $("#wifiUrl").value = p.wifi_url || "Enable Wi-Fi, Save, then restart the agent";
    $("#qr").src = "/api/pair/qr.svg?" + Date.now();
    $("#lan").checked = cfg.lan_enabled;
    return p;
  }
  $("#lan").onchange = (e) => { cfg.lan_enabled = e.target.checked; toast("Click Save, then restart the agent"); };
  $("#rotate").onclick = async () => {
    if (!confirm("Rotate token? Every paired phone will need to pair again.")) return;
    await fetch("/api/token/rotate", { method: "POST" }); await loadPairing(); refreshPreview(); toast("Token rotated");
  };

  // ---------- save + preview ----------
  async function refreshPreview() {
    const p = await (await fetch("/api/pair")).json();
    $("#preview").src = p.usb_url.replace(/^http:\/\/127\.0\.0\.1:\d+/, "") + "&t=" + Date.now();
  }
  $("#save").onclick = async () => {
    const r = await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(cfg) });
    if (r.ok) { savedJson = JSON.stringify(cfg); toast("Saved ✓"); refreshPreview(); }
    else { let msg = ""; try { msg = (await r.json()).detail; } catch {} toast("Save failed: " + (msg || r.status)); }
  };

  // Warn before closing the tab with unsaved edits
  let savedJson = "";
  window.addEventListener("beforeunload", (e) => {
    if (cfg && JSON.stringify(cfg) !== savedJson) { e.preventDefault(); e.returnValue = ""; }
  });

  (async function init() {
    cfg = await (await fetch("/api/settings")).json();
    savedJson = JSON.stringify(cfg);
    $("#accent").value = cfg.theme.accent;
    renderPages(); renderEditor(); renderActions(); refreshPreview();
  })();
})();
