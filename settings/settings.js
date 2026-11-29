/* Settings editor: widget palette, drag/resize canvas, inspector, templates, actions, pairing, live preview.
   Everything is edited in `cfg` (in memory); "Save" PUTs it to the agent. The preview iframe gets the
   unsaved layout through postMessage, so what you see is what the phone will show. */
(function () {
  const W = window.DOCKLY_WIDGETS, PRESETS = window.DOCKLY_PRESETS || [], esc = window.DOCKLY_ESC;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  let cfg = null, page = 0, selected = null, savedJson = "", token = "";

  const ACCENTS = ["#4f9dff", "#7c5cff", "#ff5d8f", "#ff8a3d", "#ffc83d", "#3ddc97", "#2ee6d6", "#e8edf5"];
  const BACKGROUNDS = ["#0b0f17", "#000000", "#0d1117", "#120d1a", "#0c1512", "#161616", "#10131c", "#1a1020"];
  const KINDS = {
    url: { icon: "🌐", ph: "https://example.com" }, app: { icon: "🚀", ph: "notepad · code · spotify: · notion:" },
    command: { icon: "⌨️", ph: 'wt claude · python C:/scripts/x.py' }, hotkey: { icon: "⌥", ph: "ctrl+shift+p" },
    media: { icon: "🎵", options: ["playpause", "next", "prev", "volup", "voldown", "mute"] },
    system: { icon: "⚙️", options: ["lock", "sleep"] },
  };

  const uid = (p) => p + Math.random().toString(36).slice(2, 7);
  const curPage = () => cfg.pages[page];
  const widgetOf = (id) => curPage().widgets.find((x) => x.id === id);
  const hueOf = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let toastTimer = null;
  function toast(msg, err) {
    const t = $("#toast"); t.textContent = msg; t.className = "show" + (err ? " err" : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ""), 2200);
  }

  // ---------- change tracking + live preview ----------
  let previewTimer = null, histTimer = null, restoring = false;
  function changed() {
    $("#dirty").hidden = JSON.stringify(cfg) === savedJson;
    clearTimeout(previewTimer); previewTimer = setTimeout(sendPreview, 60);
    if (!restoring) { clearTimeout(histTimer); histTimer = setTimeout(snapshot, 350); } // drags coalesce into one undo step
  }
  function sendPreview() {
    const f = $("#preview"); if (!f.contentWindow || !cfg) return;
    const layout = {
      grid: cfg.grid, theme: cfg.theme, ui: cfg.ui, pages: cfg.pages,
      actions: Object.fromEntries(Object.entries(cfg.actions).map(([k, a]) =>
        [k, { label: a.label, icon: a.icon, repeat: a.kind === "media" && (a.value === "volup" || a.value === "voldown") }])),
    };
    f.contentWindow.postMessage({ type: "dockly-preview", layout, page }, location.origin);
  }

  // ---------- undo / redo ----------
  let hist = [], hi = -1;
  function updateUndo() { $("#undo").disabled = hi <= 0; $("#redo").disabled = hi >= hist.length - 1; }
  function snapshot() {
    const j = JSON.stringify(cfg); if (hist[hi] === j) return;
    hist = hist.slice(0, hi + 1); hist.push(j); if (hist.length > 100) hist.shift(); hi = hist.length - 1; updateUndo();
  }
  function restore(j) {
    cfg = JSON.parse(j); page = Math.min(page, cfg.pages.length - 1); if (!widgetOf(selected)) selected = null;
    restoring = true; renderAll(); changed(); restoring = false; updateUndo();
  }
  function undo() { clearTimeout(histTimer); snapshot(); if (hi > 0) restore(hist[--hi]); }
  function redo() { clearTimeout(histTimer); if (hi < hist.length - 1) restore(hist[++hi]); }
  function renderAll() { applyThemeToUi(); renderPages(); renderEditor(); renderProps(); renderActions(); renderPnl(); }
  $("#undo").onclick = undo; $("#redo").onclick = redo;
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
  });
  window.addEventListener("message", (e) => {
    if (e.origin === location.origin && e.source === $("#preview").contentWindow && e.data && e.data.type === "dockly-preview-ready") sendPreview();
  });
  window.addEventListener("beforeunload", (e) => {
    if (cfg && JSON.stringify(cfg) !== savedJson) { e.preventDefault(); e.returnValue = ""; }
  });

  // The preview iframe renders at a real phone size and is scaled down to fit its frame:
  // landscape 800x360, portrait 360x760 (the panel re-flows itself when its viewport turns portrait).
  let orient = "land";
  function fitPreview() {
    const s = $("#screen"), f = $("#preview"); if (!s || !s.clientWidth) return;
    const base = orient === "land" ? { w: 800, h: 360 } : { w: 360, h: 760 };
    const k = s.clientWidth / base.w;
    f.style.width = base.w + "px"; f.style.height = base.h + "px";
    f.style.transform = `scale(${k})`; s.style.height = `${base.h * k}px`;
  }
  $$("#orientSeg button").forEach((b) => b.onclick = () => {
    orient = b.dataset.v;
    $$("#orientSeg button").forEach((x) => x.classList.toggle("on", x === b));
    $(".phone").classList.toggle("portrait", orient === "port");
    fitPreview(); setTimeout(sendPreview, 250);
  });
  window.addEventListener("resize", fitPreview);
  if (window.ResizeObserver && $("#screen")) new ResizeObserver(fitPreview).observe($("#screen"));

  // ---------- tabs ----------
  $$("#tabs button").forEach((b) => b.onclick = () => {
    $$("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
    $$(".tab").forEach((t) => t.classList.toggle("on", t.id === "tab-" + b.dataset.tab));
    if (b.dataset.tab === "connect") loadPairing();
    if (b.dataset.tab === "actions") renderActions();
  });

  // ---------- appearance ----------
  function applyThemeToUi() {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(cfg.theme.accent.slice(i, i + 2), 16));
    document.documentElement.style.setProperty("--accent", cfg.theme.accent);
    document.documentElement.style.setProperty("--accent-rgb", `${r}, ${g}, ${b}`);
    $("#accent").value = cfg.theme.accent;
    $$("#accentSwatches .sw").forEach((s) => s.classList.toggle("on", s.dataset.c.toLowerCase() === cfg.theme.accent.toLowerCase()));
    $$("#bgSwatches .sw").forEach((s) => s.classList.toggle("on", s.dataset.c.toLowerCase() === cfg.theme.background.toLowerCase()));
    $$("#cardSeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === cfg.theme.card));
    $$("#densitySeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === cfg.theme.density));
    $("#radius").value = cfg.theme.radius; $("#radiusVal").textContent = cfg.theme.radius + "px";
    $("#dimSel").value = String(cfg.ui.dim_after_min); $("#islandOn").checked = cfg.ui.island !== false; $("#labelsOn").checked = cfg.ui.labels !== false;
  }
  $$("#cardSeg button").forEach((b) => b.onclick = () => { cfg.theme.card = b.dataset.v; applyThemeToUi(); changed(); });
  $$("#densitySeg button").forEach((b) => b.onclick = () => { cfg.theme.density = b.dataset.v; applyThemeToUi(); changed(); });
  $("#radius").oninput = (e) => { cfg.theme.radius = +e.target.value; $("#radiusVal").textContent = e.target.value + "px"; changed(); };
  $("#dimSel").onchange = (e) => { cfg.ui.dim_after_min = +e.target.value; changed(); };
  $("#islandOn").onchange = (e) => { cfg.ui.island = e.target.checked; changed(); };
  $("#labelsOn").onchange = (e) => { cfg.ui.labels = e.target.checked; changed(); };
  function renderSwatches() {
    $("#accentSwatches").innerHTML = ACCENTS.map((c) => `<button class="sw" data-c="${c}" style="background:${c}" title="${c}"></button>`).join("");
    $("#bgSwatches").innerHTML = BACKGROUNDS.map((c) => `<button class="sw" data-c="${c}" style="background:${c}" title="${c}"></button>`).join("");
    $$("#accentSwatches .sw").forEach((s) => s.onclick = () => { cfg.theme.accent = s.dataset.c; applyThemeToUi(); changed(); });
    $$("#bgSwatches .sw").forEach((s) => s.onclick = () => { cfg.theme.background = s.dataset.c; applyThemeToUi(); changed(); });
  }
  $("#accent").oninput = (e) => { cfg.theme.accent = e.target.value; applyThemeToUi(); changed(); };

  // ---------- palette ----------
  function renderPalette() {
    $("#palette").innerHTML = Object.entries(W).map(([k, v]) =>
      `<button class="pal" data-type="${esc(k)}" title="${esc(v.title)}"><i>${esc(v.icon || "▫️")}</i><span>${esc(v.title.replace(/ \(.*\)/, ""))}</span></button>`).join("");
    $$("#palette .pal").forEach((b) => b.onclick = () => addWidget(b.dataset.type));
  }
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function findSpot(w, h) {
    const { cols, rows } = cfg.grid;
    for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++)
      if (!curPage().widgets.some((o) => overlaps({ x, y, w, h }, o))) return { x, y };
    return { x: 0, y: 0 };
  }
  function addWidget(type) {
    const def = W[type], size = def.size || { w: 3, h: 2 };
    const w = clamp(size.w, 1, cfg.grid.cols), h = clamp(size.h, 1, cfg.grid.rows);
    const opts = { ...(def.defaults || {}) };
    if (type === "button") opts.action = Object.keys(cfg.actions)[0] || "";
    const wd = { id: uid("w"), type, ...findSpot(w, h), w, h, opts };
    curPage().widgets.push(wd); selected = wd.id; renderEditor(); renderProps(); changed();
  }

  // ---------- pages ----------
  function renderPages() {
    $("#pageChips").innerHTML = cfg.pages.map((p, i) => `<button class="chip ${i === page ? "on" : ""}" data-i="${i}">${esc(p.name)}</button>`).join("");
    $$("#pageChips .chip").forEach((c) => c.onclick = () => { page = +c.dataset.i; selected = null; renderPages(); renderEditor(); renderProps(); sendPreview(); });
  }
  $("#addPage").onclick = () => {
    const name = prompt("Page name?", `Page ${cfg.pages.length + 1}`); if (!name) return;
    if (cfg.pages.length >= 20) return toast("Max 20 pages", true);
    cfg.pages.push({ name: name.slice(0, 40), widgets: [] }); page = cfg.pages.length - 1; selected = null;
    renderPages(); renderEditor(); renderProps(); changed();
  };
  $("#renamePage").onclick = () => {
    const name = prompt("Rename page", curPage().name); if (!name) return;
    curPage().name = name.slice(0, 40); renderPages(); changed();
  };
  $("#delPage").onclick = () => {
    if (cfg.pages.length < 2) return toast("Need at least one page", true);
    if (!confirm(`Delete page "${curPage().name}"?`)) return;
    cfg.pages.splice(page, 1); page = 0; selected = null; renderPages(); renderEditor(); renderProps(); changed();
  };

  // ---------- canvas ----------
  function renderEditor() {
    const ed = $("#editor"), { cols, rows } = cfg.grid;
    ed.style.backgroundSize = `${100 / cols}% ${100 / rows}%`;
    ed.innerHTML = "";
    if (!curPage().widgets.length) {
      ed.innerHTML = `<div class="empty-canvas"><div class="big">🧩</div><b>This page is empty</b>
        <span>Click a widget in the palette, or start from a ready-made template.</span>
        <button id="emptyTpl" class="primary">✨ Browse templates</button></div>`;
      $("#emptyTpl").onclick = () => $("#openTemplates").click();
    }
    for (const w of curPage().widgets) {
      const def = W[w.type] || {};
      const el = document.createElement("div");
      el.className = "w" + (selected === w.id ? " sel" : "");
      el.dataset.id = w.id;
      el.style.left = `${(w.x / cols) * 100}%`; el.style.top = `${(w.y / rows) * 100}%`;
      el.style.width = `${(w.w / cols) * 100}%`; el.style.height = `${(w.h / rows) * 100}%`;
      const a = w.type === "button" ? cfg.actions[w.opts.action] : null;
      const ico = a ? a.icon || "▶" : def.icon || "❓";
      const title = a ? a.label || "button" : (def.title || w.type).replace(/ \(.*\)/, "");
      const icoHtml = a ? `<div class="ico tile">${window.DOCKLY_ICON(ico)}</div>` : `<div class="ico">${esc(ico)}</div>`;
      el.innerHTML = `<div class="in">${icoHtml}<div class="t">${esc(title)}</div><div class="s">${w.w}×${w.h}</div></div><div class="rz"></div>`;
      el.addEventListener("pointerdown", (e) => startDrag(e, w, e.target.classList.contains("rz")));
      ed.appendChild(el);
    }
  }

  function startDrag(e, w, resizing) {
    if (e.button !== 0) return;
    e.preventDefault();
    const wasSel = selected === w.id; selected = w.id;
    const ed = $("#editor").getBoundingClientRect();
    const cw = ed.width / cfg.grid.cols, ch = ed.height / cfg.grid.rows;
    const start = { x: e.clientX, y: e.clientY, wx: w.x, wy: w.y, ww: w.w, wh: w.h };
    let moved = false;
    renderEditor(); renderProps();
    const mark = () => { const el = $(`.w[data-id="${w.id}"]`); if (el) el.classList.add("drag"); };
    const move = (ev) => {
      const dx = Math.round((ev.clientX - start.x) / cw), dy = Math.round((ev.clientY - start.y) / ch);
      if (resizing) {
        w.w = clamp(start.ww + dx, 1, cfg.grid.cols - w.x); w.h = clamp(start.wh + dy, 1, cfg.grid.rows - w.y);
      } else {
        w.x = clamp(start.wx + dx, 0, cfg.grid.cols - w.w); w.y = clamp(start.wy + dy, 0, cfg.grid.rows - w.h);
      }
      if (dx || dy) moved = true;
      renderEditor(); mark(); if (moved) changed();
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      renderEditor(); renderProps(); if (moved) changed();
    };
    mark();
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  document.addEventListener("keydown", (e) => {
    if (!cfg || !selected || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !$("#tab-layout").classList.contains("on")) return;
    const w = widgetOf(selected); if (!w) return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      e.preventDefault();
      if (e.shiftKey) { w.w = clamp(w.w + step[0], 1, cfg.grid.cols - w.x); w.h = clamp(w.h + step[1], 1, cfg.grid.rows - w.y); }
      else { w.x = clamp(w.x + step[0], 0, cfg.grid.cols - w.w); w.y = clamp(w.y + step[1], 0, cfg.grid.rows - w.h); }
      renderEditor(); renderProps(); changed();
    } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); deleteSelected(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicateSelected(); }
  });
  function deleteSelected() {
    curPage().widgets = curPage().widgets.filter((x) => x.id !== selected); selected = null;
    renderEditor(); renderProps(); changed();
  }
  function duplicateSelected() {
    const w = widgetOf(selected); if (!w) return;
    const copy = JSON.parse(JSON.stringify(w)); copy.id = uid("w");
    Object.assign(copy, findSpot(w.w, w.h)); curPage().widgets.push(copy); selected = copy.id;
    renderEditor(); renderProps(); changed();
  }

  // ---------- inspector ----------
  function fieldHtml(f, w, def) {
    const val = w.opts[f.key] ?? (def.defaults || {})[f.key] ?? "";
    if (f.type === "lines") return `<label>${esc(f.label)}<textarea data-opt="${f.key}" data-lines rows="5" placeholder="One item per line">${esc((Array.isArray(val) ? val : []).join("\n"))}</textarea></label>`;
    if (f.type === "bool") return `<label class="check"><input type="checkbox" data-opt="${f.key}" ${val ? "checked" : ""}/> ${esc(f.label)}</label>`;
    if (f.type === "city") return `<label>${esc(f.label)}<div class="city-row"><input data-opt="${f.key}" value="${esc(val)}" placeholder="Type a city…"/><button data-find>Find</button></div></label>
      <div class="city-hint">lat ${esc(w.opts.lat ?? "–")} · lon ${esc(w.opts.lon ?? "–")}</div>`;
    return `<label>${esc(f.label)}<input data-opt="${f.key}" type="${f.type === "number" ? "number" : "text"}" value="${esc(val)}"
      ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} placeholder="${esc(f.placeholder || "")}"/></label>`;
  }

  function renderProps() {
    const box = $("#props"), w = widgetOf(selected);
    if (!w) { box.innerHTML = `<p class="empty">Click a widget on the canvas to edit it, or add one from the palette.</p>`; return; }
    const def = W[w.type] || {};
    const actionOpts = Object.entries(cfg.actions).map(([id, a]) =>
      `<option value="${esc(id)}" ${w.opts.action === id ? "selected" : ""}>${esc(a.icon || "")} ${esc(a.label)}</option>`).join("");
    box.innerHTML = `
      <div class="ptitle"><span>${esc(def.icon || "")}</span> ${esc((def.title || w.type))}</div>
      <div class="grid4">
        ${["x", "y", "w", "h"].map((k) => `<label>${k.toUpperCase()}<input type="number" data-geo="${k}" value="${w[k]}" /></label>`).join("")}
      </div>
      ${w.type === "button" ? `<label>Action<select id="pAction">${actionOpts}</select></label>
        <label class="check"><input type="checkbox" id="pLabel" ${w.opts.label === false ? "" : "checked"} /> Show label under the icon</label>
        <div class="city-hint">Tip: edit what the action does in the Control Deck tab.</div>` : ""}
      ${(def.fields || []).map((f) => fieldHtml(f, w, def)).join("")}
      <div class="row"><button id="pDup">Duplicate</button><button id="pDel" class="danger">Delete</button></div>
      <details><summary>Advanced (JSON options)</summary>
        <textarea id="pOpts">${esc(JSON.stringify(w.opts, null, 2))}</textarea>
        <button id="pApply" style="margin-top:6px">Apply JSON</button></details>`;

    box.querySelectorAll("[data-geo]").forEach((inp) => inp.onchange = () => {
      const k = inp.dataset.geo, v = parseInt(inp.value, 10); if (Number.isNaN(v)) return renderProps();
      if (k === "x") w.x = clamp(v, 0, cfg.grid.cols - w.w); if (k === "y") w.y = clamp(v, 0, cfg.grid.rows - w.h);
      if (k === "w") w.w = clamp(v, 1, cfg.grid.cols - w.x); if (k === "h") w.h = clamp(v, 1, cfg.grid.rows - w.y);
      renderEditor(); renderProps(); changed();
    });
    box.querySelectorAll("[data-opt]").forEach((inp) => inp.oninput = inp.onchange = () => {
      const k = inp.dataset.opt;
      if (inp.dataset.lines !== undefined) w.opts[k] = inp.value.split("\n").map((x) => x.trim()).filter(Boolean);
      else if (inp.type === "checkbox") w.opts[k] = inp.checked;
      else if (inp.type === "number") { const n = Number(inp.value); if (inp.value !== "" && !Number.isNaN(n)) w.opts[k] = n; else delete w.opts[k]; }
      else if (inp.value === "") delete w.opts[k]; else w.opts[k] = inp.value;
      $("#pOpts").value = JSON.stringify(w.opts, null, 2); changed();
    });
    const find = box.querySelector("[data-find]");
    if (find) find.onclick = async () => {
      const q = box.querySelector('[data-opt="city"]').value.trim(); if (!q) return;
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1`);
        const hit = (await r.json()).results?.[0]; if (!hit) return toast("City not found", true);
        Object.assign(w.opts, { city: hit.name, lat: +hit.latitude.toFixed(3), lon: +hit.longitude.toFixed(3) });
        renderProps(); changed(); toast(`${hit.name}${hit.country ? ", " + hit.country : ""} ✓`);
      } catch { toast("Lookup failed (offline?)", true); }
    };
    const pa = $("#pAction");
    if (pa) pa.onchange = () => { w.opts.action = pa.value; renderEditor(); renderProps(); changed(); };
    const pl = $("#pLabel");
    if (pl) pl.onchange = () => { if (pl.checked) delete w.opts.label; else w.opts.label = false; $("#pOpts").value = JSON.stringify(w.opts, null, 2); changed(); };
    $("#pDup").onclick = duplicateSelected;
    $("#pDel").onclick = deleteSelected;
    $("#pApply").onclick = () => {
      try {
        const o = JSON.parse($("#pOpts").value || "{}");
        if (typeof o !== "object" || Array.isArray(o) || o === null) throw 0;
        w.opts = o; renderEditor(); renderProps(); changed(); toast("Options applied");
      } catch { toast("Invalid JSON", true); }
    };
  }

  // ---------- templates ----------
  function miniHtml(pre) {
    const { cols, rows } = cfg.grid;
    return pre.pages[0].widgets.map((w) => {
      const a = w.type === "button" ? pre.actions[w.opts.action] : null;
      const icon = a ? a.icon : (W[w.type] || {}).icon || "";
      const inner = a ? window.DOCKLY_ICON(icon) : esc(icon);
      return `<b style="--h:${w.type === "button" ? hueOf(w.opts.action) : hueOf(w.type)};left:${(w.x / cols) * 100}%;top:${(w.y / rows) * 100}%;width:calc(${(w.w / cols) * 100}% - 3px);height:calc(${(w.h / rows) * 100}% - 3px);margin:1.5px">${inner}</b>`;
    }).join("");
  }
  function renderTemplates() {
    $("#tplGrid").innerHTML = PRESETS.map((p) => `
      <div class="tpl" style="--h:${p.hue}">
        <div class="mini">${miniHtml(p)}</div>
        <h3>${esc(p.icon)} ${esc(p.name)}</h3><p>${esc(p.desc)}</p>
        <div class="row"><button data-add="${p.key}" class="primary">Add</button><button data-replace="${p.key}">Replace</button></div>
      </div>`).join("");
    $$("#tplGrid [data-add]").forEach((b) => b.onclick = () => applyPreset(b.dataset.add, false));
    $$("#tplGrid [data-replace]").forEach((b) => b.onclick = () => applyPreset(b.dataset.replace, true));
  }
  function applyPreset(key, replace) {
    const pre = PRESETS.find((p) => p.key === key); if (!pre) return;
    if (replace && !confirm(`Replace all pages and actions with the "${pre.name}" template?`)) return;
    const pages = JSON.parse(JSON.stringify(pre.pages)).map((p) => ({ name: p.name, widgets: p.widgets.map((w) => ({ id: uid("w"), ...w })) }));
    const actions = JSON.parse(JSON.stringify(pre.actions));
    if (replace) { cfg.pages = pages; cfg.actions = actions; page = 0; }
    else {
      if (cfg.pages.length + pages.length > 20) return toast("Too many pages", true);
      const names = new Set(cfg.pages.map((p) => p.name));
      for (const p of pages) { let n = p.name, i = 2; while (names.has(n)) n = `${p.name} ${i++}`; p.name = n; names.add(n); }
      Object.assign(cfg.actions, actions); cfg.pages.push(...pages); page = cfg.pages.length - pages.length;
    }
    selected = null; $("#modal").hidden = true;
    renderPages(); renderEditor(); renderProps(); renderActions(); changed();
    toast(`${pre.name} ${replace ? "applied" : "added"} - remember to Save`);
  }
  $("#openTemplates").onclick = () => { renderTemplates(); $("#modal").hidden = false; };
  $("#closeModal").onclick = () => ($("#modal").hidden = true);
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") $("#modal").hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#modal").hidden = true; });

  // ---------- actions ----------
  function valueControl(a) {
    const k = KINDS[a.kind] || {};
    if (k.options) return `<select data-f="value">${k.options.map((o) => `<option ${a.value === o ? "selected" : ""}>${o}</option>`).join("")}</select>`;
    return `<input data-f="value" value="${esc(a.value || "")}" placeholder="${esc(k.ph || "")}" />`;
  }
  function renderActions() {
    $("#actionList").innerHTML = Object.entries(cfg.actions).map(([id, a]) => `
      <div class="act" data-id="${esc(id)}">
        <button class="a-iconbtn" data-icon title="Change icon">${window.DOCKLY_ICON(a.icon || "")}</button>
        <input data-f="label" value="${esc(a.label || "")}" placeholder="Label" maxlength="40" />
        <select data-f="kind">${Object.keys(KINDS).map((k) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${KINDS[k].icon} ${k}</option>`).join("")}</select>
        ${valueControl(a)}
        <div class="btns"><button class="test" data-test title="Run this action now (saved version)">▶ Test</button><button data-del class="danger" title="Delete">✕</button></div>
        <div class="a-id">id: <code>${esc(id)}</code></div>
      </div>`).join("") || `<p class="muted">No actions yet. Add one, or pick a template in the Layout tab.</p>`;
    $$("#actionList .act").forEach((row) => {
      const id = row.dataset.id;
      row.querySelectorAll("[data-f]").forEach((inp) => inp.oninput = inp.onchange = () => {
        const f = inp.dataset.f; cfg.actions[id][f] = inp.value;
        if (f === "kind") { const k = KINDS[inp.value]; cfg.actions[id].value = k.options ? k.options[0] : ""; renderActions(); }
        renderEditor(); changed();
      });
      row.querySelector("[data-icon]").onclick = () => openIconPicker(id);
      row.querySelector("[data-test]").onclick = () => testAction(id);
      row.querySelector("[data-del]").onclick = () => {
        const used = cfg.pages.some((p) => p.widgets.some((w) => w.type === "button" && w.opts.action === id));
        if (used && !confirm("A button uses this action. Delete anyway?")) return;
        delete cfg.actions[id]; renderActions(); renderEditor(); renderProps(); changed();
      };
    });
  }
  // ---------- icon picker ----------
  let pickFor = null;
  function openIconPicker(id) {
    pickFor = id;
    const groups = {};
    for (const i of window.DOCKLY_ICON_LIST) (groups[i.group] ||= []).push(i);
    $("#iconGrid").innerHTML = Object.entries(groups).map(([g, items]) =>
      `<h5>${esc(g)}</h5>` + items.map((i) => `<button class="ic-item" data-key="${esc(i.key)}" title="${esc(i.label)}">${window.DOCKLY_ICON(i.key)}<span>${esc(i.label)}</span></button>`).join("")).join("");
    $$("#iconGrid .ic-item").forEach((b) => b.onclick = () => setIcon(b.dataset.key));
    $("#iconEmoji").value = ""; $("#iconModal").hidden = false;
  }
  function setIcon(value) {
    if (!pickFor || !cfg.actions[pickFor]) return;
    cfg.actions[pickFor].icon = value; $("#iconModal").hidden = true;
    renderActions(); renderEditor(); changed();
  }
  $("#iconEmojiUse").onclick = () => { const v = $("#iconEmoji").value.trim(); if (v) setIcon(v); };
  $("#closeIcons").onclick = () => ($("#iconModal").hidden = true);
  $("#iconModal").addEventListener("click", (e) => { if (e.target.id === "iconModal") $("#iconModal").hidden = true; });

  $("#addAction").onclick = () => {
    if (Object.keys(cfg.actions).length >= 100) return toast("Max 100 actions", true);
    const id = uid("a"); cfg.actions[id] = { label: "New action", icon: "⭐", kind: "url", value: "https://" };
    renderActions(); changed();
    document.querySelector(`.act[data-id="${id}"] [data-f="label"]`).select();
  };
  async function testAction(id) {
    if (JSON.stringify(cfg) !== savedJson) return toast("Save first, then test", true);
    try {
      const r = await fetch(`/api/action/${encodeURIComponent(id)}`, { method: "POST", headers: { "x-dockly-token": token } });
      if (r.ok) toast("Ran ✓"); else toast("Failed: " + ((await r.json()).detail || r.status), true);
    } catch { toast("Request failed", true); }
  }

  // ---------- connect tab: one-time pairing code + paired devices ----------
  let codeTimer = null, codeExpires = 0, lastDeviceCount = -1;
  async function newCode() {
    clearInterval(codeTimer);
    try {
      const c = await (await fetch("/api/pair/new", { method: "POST" })).json();
      $("#pairCode").textContent = c.display; $("#pairCode").classList.remove("stale");
      $("#qr").src = "/api/pair/qr.svg?code=" + encodeURIComponent(c.code) + "&t=" + Date.now();
      $("#usbUrl").value = c.usb_url;
      $("#wifiUrl").value = c.wifi_url || "Turn on Wi-Fi above, Save, then restart the agent";
      $("#nameUrl").value = c.name_url || "";
      $("#nameRow").style.display = c.name_url ? "" : "none";
      codeExpires = Date.now() + c.expires_in * 1000;
      const tick = () => {
        const left = Math.max(0, Math.round((codeExpires - Date.now()) / 1000));
        $("#pairTimer").textContent = left ? `valid for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} · works once` : "expired";
        if (!left) { $("#pairCode").classList.add("stale"); clearInterval(codeTimer); }
      };
      tick(); codeTimer = setInterval(tick, 1000);
    } catch { $("#pairTimer").textContent = "could not create a code"; }
  }
  const ago = (t) => { if (!t) return ""; const m = Math.round((Date.now() / 1000 - t) / 60); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  async function loadDevices() {
    try {
      const list = await (await fetch("/api/devices")).json();
      $("#deviceList").innerHTML = list.map((d) => `<div class="dev ${d.online ? "online" : ""}"><i></i>
        <div class="nm"><b>${esc(d.name)}</b><small>${d.online ? "connected now" + (d.since ? " (" + ago(d.since).replace(" ago", "") + ")" : "") : d.last_seen ? "last seen " + ago(d.last_seen) : "not used yet"}${d.ip ? " · " + esc(d.ip) : ""}</small></div>
        <button data-rm="${esc(d.id)}" class="danger" style="margin:0">Remove</button></div>`).join("") || `<p class="muted">No phone paired yet. Scan the QR or type the code.</p>`;
      $$("#deviceList [data-rm]").forEach((b) => b.onclick = async () => {
        if (!confirm("Remove this phone? It will have to pair again.")) return;
        await fetch("/api/devices/" + encodeURIComponent(b.dataset.rm), { method: "DELETE" }); loadDevices(); toast("Phone removed");
      });
      // a new phone paired: the code that was just spent is dead, so show a fresh one
      if (lastDeviceCount >= 0 && list.length > lastDeviceCount) { toast("📱 Phone paired!"); newCode(); }
      lastDeviceCount = list.length;
    } catch {}
  }
  async function loadPairing() {
    const p = await (await fetch("/api/pair")).json();
    token = p.admin_token;            // only for this editor (preview / Test buttons)
    $("#lan").checked = cfg.lan_enabled;
    await loadDevices(); newCode();
    return p;
  }
  setInterval(() => { if ($("#tab-connect").classList.contains("on")) loadDevices(); }, 4000);
  $("#newCode").onclick = newCode;
  $("#lan").onchange = (e) => { cfg.lan_enabled = e.target.checked; changed(); toast("Click Save, then restart the agent"); };
  $("#rotate").onclick = async () => {
    if (!confirm("Sign out ALL phones? Each one will have to pair again with a new code.")) return;
    await fetch("/api/token/rotate", { method: "POST" }); lastDeviceCount = -1; await loadPairing(); loadPreview(); toast("All phones signed out");
  };
  $$("[data-copy]").forEach((b) => b.onclick = async () => {
    const inp = $("#" + b.dataset.copy);
    try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand("copy"); }
    toast("Copied ✓");
  });

  // ---------- live P&L tab ----------
  const pn = () => cfg.integrations.pnl;
  function renderPnl() {
    const c = pn();
    $("#pnlOn").checked = !!c.enabled; $("#pnlUrl").value = c.url || ""; $("#pnlHeader").value = c.auth_header || "Authorization";
    $("#pnlPath").value = c.path || ""; $("#pnlPathPct").value = c.path_pct || ""; $("#pnlCur").value = c.currency || "$"; $("#pnlInt").value = c.interval || 5;
    $("#pnlKey").value = c.auth_value || ""; $("#pnlKeyNote").textContent = c.auth_set && !c.auth_value ? "· saved ✓ (leave blank to keep it)" : "";
  }
  const bindPnl = (id, key, conv = (v) => v) => { $(id).oninput = $(id).onchange = (e) => { pn()[key] = conv(e.target.type === "checkbox" ? e.target.checked : e.target.value); changed(); }; };
  bindPnl("#pnlOn", "enabled"); bindPnl("#pnlUrl", "url", (v) => v.trim()); bindPnl("#pnlHeader", "auth_header"); bindPnl("#pnlKey", "auth_value");
  bindPnl("#pnlPath", "path", (v) => v.trim()); bindPnl("#pnlPathPct", "path_pct", (v) => v.trim()); bindPnl("#pnlCur", "currency");
  bindPnl("#pnlInt", "interval", (v) => Math.max(2, Math.min(300, parseInt(v, 10) || 5)));
  $("#pnlTest").onclick = async () => {
    const box = $("#pnlResult"), c = pn(); box.hidden = false; box.className = "pnl-result"; box.textContent = "Calling the API…";
    try {
      const r = await (await fetch("/api/integrations/pnl/test", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: c.url, auth_header: c.auth_header, auth_value: c.auth_value || "", path: c.path, path_pct: c.path_pct }) })).json();
      if (r.ok) {
        box.className = "pnl-result ok";
        box.innerHTML = `<b>✓ Read ${esc((c.currency || "$") + Number(r.value).toLocaleString(undefined, { minimumFractionDigits: 2 }))}</b>${r.pct != null ? ` · ${esc(r.pct)}%` : ""}<pre>${esc(r.raw)}</pre>`;
      } else { box.className = "pnl-result bad"; box.innerHTML = `<b>✗ ${esc(r.error)}</b><br><span class="muted">Check the URL, the key and the path to the number.</span>`; }
    } catch { box.className = "pnl-result bad"; box.textContent = "Request failed."; }
  };

  // ---------- save ----------
  $("#save").onclick = async () => {
    const r = await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(cfg) });
    if (r.ok) { savedJson = JSON.stringify(cfg); changed(); toast("Saved ✓"); }
    else { let msg = ""; try { msg = (await r.json()).detail; } catch {} toast("Save failed: " + (msg || r.status), true); }
  };
  document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); $("#save").click(); } });

  async function loadPreview() {
    const p = await (await fetch("/api/pair")).json();
    token = p.admin_token;
    $("#preview").src = "/panel/?token=" + encodeURIComponent(token) + "&t=" + Date.now();
  }

  // ---------- phone status chip + first-run onboarding ----------
  let lastCount = 0, statusReady = false;
  const ONB = "dockly-onboarded";
  const onboarded = () => { try { return localStorage.getItem(ONB) === "1"; } catch { return false; } };
  function hideOnboarding(remember) { $("#onboard").hidden = true; if (remember) try { localStorage.setItem(ONB, "1"); } catch {} }
  $("#obHide").onclick = () => hideOnboarding(true);
  $("#obConnect").onclick = () => $('#tabs [data-tab="connect"]').click();
  $("#obTemplates").onclick = () => $("#openTemplates").click();
  $("#phoneChip").onclick = () => $('#tabs [data-tab="connect"]').click();
  async function pollStatus() {
    try {
      const s = await (await fetch("/api/status", { cache: "no-store" })).json();
      const n = s.phones.length, chip = $("#phoneChip");
      chip.classList.toggle("on", n > 0);
      // say WHICH device: "iPhone (Safari) connected", or "2 phones" with the names in the tooltip
      chip.querySelector("span").textContent = n === 1 ? `${s.phones[0].name || "Phone"} connected` : n > 1 ? `${n} phones connected` : s.ever_connected ? "Phone disconnected" : "No phone yet";
      chip.title = n > 0 ? s.phones.map((p) => `${p.name || "Phone"} · ${p.ip} · connected ${ago(p.since)}`).join(String.fromCharCode(10)) : "Open Connect phone";
      if (n > 0 && lastCount === 0 && statusReady) toast("📱 Phone connected!");
      if (n > 0) hideOnboarding(true);
      else if (!statusReady && !s.ever_connected && !onboarded()) $("#onboard").hidden = false;
      lastCount = n; statusReady = true;
    } catch {}
  }
  setInterval(pollStatus, 3000);

  (async function init() {
    cfg = await (await fetch("/api/settings")).json();
    // older config files don't have the newer appearance keys yet
    cfg.theme = { card: "glass", radius: 22, density: "cozy", ...cfg.theme };
    cfg.ui = { dim_after_min: 0, island: true, labels: true, ...(cfg.ui || {}) };
    cfg.integrations = { pnl: { enabled: false, url: "", auth_header: "Authorization", auth_value: "", path: "pnl", path_pct: "", currency: "$", interval: 5, ...((cfg.integrations || {}).pnl || {}) } };
    savedJson = JSON.stringify(cfg);
    renderSwatches(); applyThemeToUi(); renderPalette();
    renderPages(); renderEditor(); renderProps(); renderActions();
    renderPnl(); snapshot(); pollStatus();
    await loadPreview();
  })();
})();
