/* Claude Code control cards. They read `m.cc` (sessions, usage, waiting requests) from the live stream and call /api/claude/*.
     ccagents  - every running Claude Code session: status, model, how full its context is, tokens used. Tap = open that window.
     ccusage   - tokens used in the last 5 hours / 7 days (optional budgets), and which sessions used the most
     ccapprove - permission requests Claude is waiting on: Allow / Allow for this session / Deny
     cclaunch  - start a background session with a model, effort level and permission mode
   Things that change what Claude may do (approve, start, stop) are on by default and can be switched off in Settings. */
(function () {
  const W = window.DOCKLY_WIDGETS;
  if (!W) return;
  const esc = window.DOCKLY_ESC || ((s) => String(s ?? ""));
  const PREVIEW = window.parent !== window;
  const auth = () => (window.DOCKLY_AUTH && window.DOCKLY_AUTH()) || {};

  async function post(url, body) {
    if (PREVIEW) return { ok: true, msg: "" };   // the editor's live preview never touches the real PC
    try {
      const r = await fetch(url, { method: "POST", headers: { ...auth(), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      let msg = ""; try { const j = await r.json(); msg = j.detail || j.did || ""; } catch {}
      return { ok: r.ok, msg };
    } catch { return { ok: false, msg: "PC not reachable" }; }
  }

  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n || 0));
  const hm = (s) => (s <= 0 ? "-" : s >= 3600 ? Math.floor(s / 3600) + " h " + Math.round((s % 3600) / 60) + " min" : Math.max(1, Math.round(s / 60)) + " min");
  const ago = (s) => (s < 60 ? "now" : s < 3600 ? Math.round(s / 60) + " min" : Math.round(s / 3600) + " h");
  const level = (p) => (p >= 85 ? "bad" : p >= 60 ? "warn" : "ok");
  function modelName(id) {   // claude-sonnet-5-5 -> Sonnet 5.5
    const m = /claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?/.exec(id || "");
    return m ? m[1][0].toUpperCase() + m[1].slice(1) + " " + m[2] + (m[3] ? "." + m[3] : "") : (id || "model ?");
  }
  const STATE = { needs: "Needs you", working: "Working", done: "Done", idle: "Idle" };
  const buzz = (pat) => { try { if (navigator.vibrate) navigator.vibrate(pat); } catch {} };

  // ---- demo data (?demo=1 for documentation screenshots) ----
  const DEMO = () => ({
    approve: true, launch: true, hook: true, cli: true, models: ["opus", "sonnet", "haiku", "opusplan"], efforts: ["low", "medium", "high", "xhigh", "max"], modes: ["manual", "acceptEdits", "plan"],
    folders: ["D:\\code\\dockly", "D:\\code\\api-server", "D:\\code\\website"],
    usage: { five_hour: { tokens: 1840000, output: 210000, resets_in: 5400 }, week: { tokens: 21400000, output: 2600000, resets_in: 0 } },
    pending: [{ id: "p1", session: "a1", tool: "Bash", summary: "npm run migrate -- --env staging", cwd: "api-server", age: 12, always: true }],
    sessions: [
      { id: "a1", short: "a1b2c3d4", name: "api-server", kind: "terminal", state: "needs", model: "claude-opus-5-5", ctx: 142000, ctx_max: 200000, tokens: 3100000, age: 12, claude: "Want me to run the migration against the staging database?", pending: 1 },
      { id: "a2", short: "e5f6a7b8", name: "dockly", kind: "terminal", state: "working", model: "claude-sonnet-5-5", ctx: 311000, ctx_max: 1000000, tokens: 5400000, age: 3, claude: "Wiring the weather widget to ask the PC instead of the phone..." },
      { id: "a3", short: "c9d0e1f2", name: "website", kind: "background", state: "done", model: "claude-haiku-5-5", ctx: 38000, ctx_max: 200000, tokens: 410000, age: 840, claude: "Done. The landing page builds clean and all 14 tests pass." },
    ],
  });
  const data = (m) => (window.DOCKLY_DEMO ? DEMO() : m && m.cc) || null;
  const off = (what) => `<div class="cc-empty">${what}</div>`;

  // ---------- thread view: tap an agent to read its recent conversation (and open / fork / stop it from there) ----------
  const DEMO_THREAD = () => ({ branch: "main", turns: [
    { role: "you", text: "The weather card should ask the PC for the forecast, not the phone.", tools: [], ts: Date.now() / 1000 - 540 },
    { role: "claude", text: "Good call: the phone may have no internet in USB mode. I'll add a /api/weather route on the agent and point the card at it.", tools: [{ name: "Read", desc: "agent/dockly/main.py" }, { name: "Edit", desc: "agent/dockly/weather.py" }], ts: Date.now() / 1000 - 420 },
    { role: "you", text: "also keep a fallback for a manual city", tools: [], ts: Date.now() / 1000 - 200 },
    { role: "claude", text: "Done. The card tries the PC first and falls back to Open-Meteo directly when a city is set. Running the tests now.", tools: [{ name: "Bash", desc: "python -m pytest -q" }], ts: Date.now() / 1000 - 30 },
  ] });
  function openThread(el, id) {
    el.querySelectorAll(".cc-thread").forEach((n) => n.remove());
    const th = document.createElement("div");
    th.className = "cc-thread"; th.dataset.noswipe = "";
    th.innerHTML = `<div class="cc-th-head"><button class="cc-th-back" aria-label="Back">‹</button><b class="cc-th-name"></b><span class="cc-th-state"></span></div>
      <div class="cc-th-meta"></div><div class="cc-th-list"><div class="cc-empty">Loading…</div></div><div class="cc-th-foot"></div>`;
    el.appendChild(th);
    const q = (s) => th.querySelector(s), list = q(".cc-th-list");
    let timer = null, shown = "";
    const close = () => { clearInterval(timer); th.remove(); };
    const sOf = () => (el._cc && el._cc.sessions || []).find((x) => x.id === id);
    const head = () => {
      const s = sOf(), c = el._cc || {};
      if (!s) { q(".cc-th-name").textContent = "Session ended"; q(".cc-th-state").textContent = ""; q(".cc-th-meta").textContent = ""; q(".cc-th-foot").innerHTML = ""; return; }
      const pct = Math.min(100, Math.round((s.ctx / Math.max(1, s.ctx_max)) * 100));
      q(".cc-th-name").textContent = s.name;
      const st = q(".cc-th-state"); st.textContent = STATE[s.state] || s.state; st.className = "cc-th-state " + esc(s.state);
      q(".cc-th-meta").textContent = [s.model ? modelName(s.model) : "", s.kind === "background" ? "background" : "", `context ${pct}%`, `${fmt(s.tokens)} tokens`, s.cwd ? s.cwd.split(/[\\/]/).slice(-2).join("/") : "", th._branch ? "⎇ " + th._branch : ""].filter(Boolean).join(" · ");
      q(".cc-th-foot").innerHTML = `<button data-do="open">Open on PC</button>${c.launch ? `<button data-do="fork">Fork</button>` : ""}${c.launch && s.kind === "background" ? `<button data-do="stop" class="danger">Stop</button>` : ""}`;
    };
    const render = (turns) => {
      const sig = JSON.stringify(turns);
      if (sig === shown) return; shown = sig;
      const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40 || !list.dataset.ready;
      list.innerHTML = turns.map((t) => `<div class="cc-msg ${t.role}"><div class="cc-who">${t.role === "you" ? "You" : "Claude"}${t.ts ? " · " + ago(Math.max(0, Date.now() / 1000 - t.ts)) : ""}</div>${t.text ? `<div class="cc-txt">${esc(t.text)}</div>` : ""}${(t.tools || []).map((x) => `<div class="cc-tool"><b>${esc(x.name)}</b><span>${esc(x.desc)}</span>${x.diff ? `<i class="cc-diff">${esc(x.diff)}</i>` : ""}${x.out ? `<div class="cc-out">${esc(x.out)}</div>` : ""}</div>`).join("")}</div>`).join("")
        || `<div class="cc-empty">No messages yet.</div>`;
      list.dataset.ready = "1"; if (atEnd) list.scrollTop = list.scrollHeight;
    };
    const load = async () => {
      if (!th.isConnected) return clearInterval(timer);
      head();
      if (PREVIEW || window.DOCKLY_DEMO) { th._branch = "main"; head(); return render(DEMO_THREAD().turns); }
      try {
        const r = await fetch(`/api/claude/thread/${encodeURIComponent(id)}`, { headers: auth(), cache: "no-store" });
        if (!r.ok) { let m = ""; try { m = (await r.json()).detail; } catch {} list.innerHTML = `<div class="cc-empty">${esc(m || "Could not load the conversation")}</div>`; shown = ""; return; }
        const j = await r.json(); th._branch = j.branch || ""; head(); render(j.turns || []);
      } catch { /* PC unreachable: keep what is shown */ }
    };
    q(".cc-th-back").addEventListener("click", (e) => { e.stopPropagation(); buzz(8); close(); });
    q(".cc-th-foot").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-do]"); if (!b) return; e.stopPropagation(); buzz(15);
      const s = sOf(); if (!s) return;
      if (b.dataset.do === "open") { const r = await post(`/api/claude/focus/${id}`); el._toast(r.ok ? (r.msg === "attached" ? "Opened a terminal on it" : "Opened on your PC") : r.msg || "Window not found", !r.ok); }
      else if (b.dataset.do === "fork") { close(); openSheet(el, s, el._cc); }
      else if (b.dataset.do === "stop") { const r = await post(`/api/claude/stop/${id}`); el._toast(r.ok ? "Stopped" : r.msg || "Could not stop", !r.ok); if (r.ok) close(); }
    });
    load(); timer = setInterval(load, 5000);
  }

  // ---------- ccagents ----------
  W.ccagents = {
    title: "Claude agents", icon: "🤖", size: { w: 8, h: 4 },
    defaults: { count: 4, snippets: true },
    fields: [{ key: "count", label: "Sessions to show", type: "number", min: 1, max: 8 },
             { key: "snippets", label: "Show what Claude last said", type: "bool" }],
    mount(el, o) {
      el.classList.add("cc"); el._o = o;
      el.innerHTML = `<div class="cc-head"><span class="cc-title">🤖 Claude agents</span><span class="cc-sum"></span></div><div class="cc-list"></div><div class="cc-toast"></div>`;
      const toast = (t, bad) => { const x = el.querySelector(".cc-toast"); x.textContent = t; x.className = "cc-toast show" + (bad ? " bad" : ""); clearTimeout(el._tt); el._tt = setTimeout(() => (x.className = "cc-toast"), 2600); };
      el._toast = toast;
      el.querySelector(".cc-list").addEventListener("click", async (e) => {
        const row = e.target.closest("[data-id]"); if (!row) return;
        const id = row.dataset.id, s = (el._cc.sessions || []).find((x) => x.id === id);
        const btn = e.target.closest("[data-act]");
        if (btn && btn.dataset.act === "fork") { buzz(15); return openSheet(el, s, el._cc); }
        if (btn && btn.dataset.act === "stop") {
          buzz(15); const r = await post(`/api/claude/stop/${id}`); return toast(r.ok ? "Stopped" : r.msg || "Could not stop", !r.ok);
        }
        buzz(15);
        openThread(el, id);                    // tap an agent: read its conversation (Open on PC is in there)
      });
      if (window.DOCKLY_DEMO) W.ccagents.update({}, el);
    },
    update(m, el) {
      const c = data(m), o = el._o || {}; el._cc = c || {};
      const list = el.querySelector(".cc-list");
      if (!c) { list.innerHTML = off("Waiting for your PC..."); return; }
      const rows = (c.sessions || []).slice(0, Math.max(1, Math.min(8, Number(o.count) || 4)));
      const need = rows.filter((s) => s.state === "needs").length, busy = rows.filter((s) => s.state === "working").length;
      el.querySelector(".cc-sum").textContent = need ? `${need} need${need > 1 ? "" : "s"} you` : busy ? `${busy} working` : rows.length ? "all quiet" : "";
      const html = rows.map((s) => {
        const pct = Math.min(100, Math.round((s.ctx / Math.max(1, s.ctx_max)) * 100));
        const bg = s.kind === "background";
        return `<div class="cc-row ${esc(s.state)}" data-id="${esc(s.id)}">
          <span class="cc-dot"></span>
          <div class="cc-main">
            <div class="cc-top"><b>${esc(s.name)}</b><span class="cc-state">${esc(STATE[s.state] || s.state)}</span>${s.model ? `<span class="cc-tag">${esc(modelName(s.model))}</span>` : ""}${bg ? `<span class="cc-tag bg">background</span>` : ""}<span class="cc-age">${esc(ago(s.age))}</span></div>
            <div class="cc-ctx" title="context ${fmt(s.ctx)} of ${fmt(s.ctx_max)}"><i class="${level(pct)}" style="width:${pct}%"></i></div>
            <div class="cc-meta"><span>context ${pct}% (${fmt(s.ctx)})</span><span>${fmt(s.tokens)} tokens used</span></div>
            ${o.snippets !== false && (s.claude || s.you) ? `<div class="cc-snip">${esc(s.claude || s.you)}</div>` : ""}
          </div>
          ${c.launch ? `<div class="cc-acts"><button data-act="fork" title="Continue this conversation in a new background session with another model / effort">Fork</button>${bg ? `<button data-act="stop" title="Stop this background session">Stop</button>` : ""}</div>` : ""}
        </div>`;
      }).join("") || off("No Claude Code session is running.<br>Start one with <code>claude</code> in any project.");
      if (el._html !== html) { el._html = html; list.innerHTML = html; }   // untouched rows keep their DOM, so a tap is never lost to a redraw
    },
  };

  // ---------- fork / new-session sheet (shared by ccagents and cclaunch) ----------
  function formHtml(c, s) {
    const opt = (arr, cur) => arr.map((v) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
    return `${s ? `<div class="cc-sheet-t">Fork <b>${esc(s.name)}</b> into a background session</div>` : `<label>Folder<select data-f="cwd">${(c.folders || []).map((f) => `<option value="${esc(f)}">${esc(f.split(/[\\/]/).slice(-2).join("/"))}</option>`).join("")}</select></label>`}
      <div class="cc-grid3">
        <label>Model<select data-f="model"><option value="">default</option>${opt(c.models || [], "")}</select></label>
        <label>Effort<select data-f="effort"><option value="">default</option>${opt(c.efforts || [], "")}</select></label>
        <label>Permissions<select data-f="mode">${opt(c.modes || ["manual"], "manual")}</select></label>
      </div>
      <input data-f="prompt" type="text" placeholder="${s ? "What should the fork do next? (optional)" : "First message for Claude"}" maxlength="2000" />
      <div class="cc-sheet-b"><button data-do="go" class="go">${s ? "Fork" : "Start"}</button>${s ? `<button data-do="x">Cancel</button>` : ""}</div>`;
  }
  async function submitForm(root, c, s, toast, done) {
    const v = (k) => (root.querySelector(`[data-f="${k}"]`) || {}).value || "";
    const body = { model: v("model"), effort: v("effort"), mode: v("mode") || "manual", prompt: v("prompt"), name: s ? s.name + " fork" : "phone" };
    if (s) { body.resume = s.id; body.fork = true; } else body.cwd = v("cwd");
    buzz(20);
    const r = await post("/api/claude/new", body);
    toast(r.ok ? (s ? "Forked into a background session" : "Started") : r.msg || "Could not start", !r.ok);
    if (r.ok) done();
  }
  function openSheet(el, s, c) {
    if (!c.launch) return el._toast("Switch on 'Start and stop sessions from the phone' in Dockly Settings", true);
    let sh = el.querySelector(".cc-sheet"); if (sh) sh.remove();
    sh = document.createElement("div"); sh.className = "cc-sheet"; sh.innerHTML = formHtml(c, s); el.appendChild(sh);
    sh.addEventListener("click", (e) => {
      const b = e.target.closest("[data-do]"); if (!b) return;
      if (b.dataset.do === "x") sh.remove(); else submitForm(sh, c, s, el._toast, () => sh.remove());
    });
  }

  // ---------- ccusage ----------
  W.ccusage = {
    title: "Claude usage", icon: "📈", size: { w: 4, h: 2 },
    defaults: { five_budget: 0, week_budget: 0 },
    fields: [{ key: "five_budget", label: "5-hour budget, million tokens (0 = just show usage)", type: "number", min: 0, max: 1000 },
             { key: "week_budget", label: "Weekly budget, million tokens (0 = just show usage)", type: "number", min: 0, max: 10000 }],
    mount(el, o) { el.classList.add("cc"); el._o = o; el.innerHTML = `<div class="cc-head"><span class="cc-title">📈 Claude usage</span><span class="cc-sum"></span></div><div class="cc-use"></div>`; if (window.DOCKLY_DEMO) W.ccusage.update({}, el); },
    update(m, el) {
      const c = data(m), o = el._o || {}, box = el.querySelector(".cc-use");
      if (!c) { box.innerHTML = off("Waiting for your PC..."); return; }
      const bar = (label, u, budgetM, extra) => {
        const b = Number(budgetM) * 1e6, pct = b ? Math.min(100, Math.round((u.tokens / b) * 100)) : 0;
        return `<div class="cc-u"><div class="cc-u-top"><span>${label}</span><b>${fmt(u.tokens)}${b ? ` <small>/ ${fmt(b)}</small>` : ""}</b></div>
          ${b ? `<div class="cc-ctx"><i class="${level(pct)}" style="width:${pct}%"></i></div>` : ""}
          <div class="cc-meta"><span>${esc(extra)}</span><span>${fmt(u.output)} written by Claude</span></div></div>`;
      };
      const u = c.usage || { five_hour: { tokens: 0, output: 0, resets_in: 0 }, week: { tokens: 0, output: 0 } };
      el.querySelector(".cc-sum").textContent = u.counting ? "counting..." : "from your PC's transcripts";
      const html = bar("Last 5 hours", u.five_hour, o.five_budget, u.five_hour.resets_in ? "oldest part ages out in " + hm(u.five_hour.resets_in) : "nothing in the window") + bar("Last 7 days", u.week, o.week_budget, "all sessions together");
      if (el._html !== html) { el._html = html; box.innerHTML = html; }
    },
  };

  // ---------- ccapprove ----------
  W.ccapprove = {
    title: "Claude approvals", icon: "✅", size: { w: 4, h: 2 },
    mount(el) {
      el.classList.add("cc"); el._seen = new Set();
      el.innerHTML = `<div class="cc-head"><span class="cc-title">✅ Approvals</span><span class="cc-sum"></span></div><div class="cc-ap"></div><div class="cc-toast"></div>`;
      el._toast = (t, bad) => { const x = el.querySelector(".cc-toast"); x.textContent = t; x.className = "cc-toast show" + (bad ? " bad" : ""); clearTimeout(el._tt); el._tt = setTimeout(() => (x.className = "cc-toast"), 2600); };
      el.querySelector(".cc-ap").addEventListener("click", async (e) => {
        const b = e.target.closest("[data-d]"); if (!b) return;
        buzz(b.dataset.d === "deny" ? [20, 40, 20] : 20);
        b.closest(".cc-req").classList.add("sent");
        const r = await post(`/api/claude/permission/${b.closest("[data-id]").dataset.id}/${b.dataset.d}`);
        if (!r.ok) { b.closest(".cc-req").classList.remove("sent"); el._toast(r.msg || "Could not answer", true); }
      });
      if (window.DOCKLY_DEMO) W.ccapprove.update({}, el);
    },
    update(m, el) {
      const c = data(m), box = el.querySelector(".cc-ap");
      if (!c) { box.innerHTML = off("Waiting for your PC..."); return; }
      if (!c.cli) { box.innerHTML = off("The <code>claude</code> command was not found on your PC."); return; }
      const names = Object.fromEntries((c.sessions || []).map((s) => [s.id, s.name]));
      const list = c.pending || [];
      el.querySelector(".cc-sum").textContent = list.length ? `${list.length} waiting` : c.approve ? "all clear" : "off";
      for (const p of list) if (!el._seen.has(p.id)) { el._seen.add(p.id); buzz([120, 70, 120]); }   // a new request: tap on the phone
      if (!c.approve) { box.innerHTML = off("Approvals are off.<br>Switch them on in Dockly Settings (Look tab) to answer Claude from here."); return; }
      const key = list.map((p) => p.id).join(",");
      if (el._key === key && !window.DOCKLY_DEMO) return;       // don't rebuild while a finger is on a button
      el._key = key;
      box.innerHTML = list.map((p) => `<div class="cc-req" data-id="${esc(p.id)}">
          <div class="cc-req-top"><b>${esc(names[p.session] || p.cwd.split(/[\\/]/).pop() || "Claude")}</b> wants to use <span class="cc-tag">${esc(p.tool)}</span></div>
          <div class="cc-cmd">${esc(p.summary)}</div>
          <div class="cc-btns"><button data-d="allow" class="ok">Allow</button>${p.always ? `<button data-d="always" title="Allow this kind of request until the session ends">Allow for session</button>` : ""}<button data-d="deny" class="no">Deny</button></div>
        </div>`).join("") || off("Nothing waiting.<br>When Claude asks to run something, it shows up here.");
    },
  };

  // ---------- cclaunch ----------
  W.cclaunch = {
    title: "New Claude session", icon: "➕", size: { w: 8, h: 4 },
    mount(el) {
      el.classList.add("cc"); el._built = "";
      el.innerHTML = `<div class="cc-head"><span class="cc-title">➕ New Claude session</span><span class="cc-sum"></span></div><div class="cc-form"></div><div class="cc-toast"></div>`;
      el._toast = (t, bad) => { const x = el.querySelector(".cc-toast"); x.textContent = t; x.className = "cc-toast show" + (bad ? " bad" : ""); clearTimeout(el._tt); el._tt = setTimeout(() => (x.className = "cc-toast"), 2600); };
      el.querySelector(".cc-form").addEventListener("click", (e) => {
        const b = e.target.closest("[data-do]"); if (!b || b.dataset.do !== "go") return;
        submitForm(el.querySelector(".cc-form"), el._cc, null, el._toast, () => { const p = el.querySelector('[data-f="prompt"]'); if (p) p.value = ""; });
      });
      if (window.DOCKLY_DEMO) W.cclaunch.update({}, el);
    },
    update(m, el) {
      const c = data(m), f = el.querySelector(".cc-form"); el._cc = c || {};
      if (!c) { f.innerHTML = off("Waiting for your PC..."); return; }
      if (!c.cli) { f.innerHTML = off("The <code>claude</code> command was not found on your PC."); return; }
      if (!c.launch) { f.innerHTML = off("Starting sessions from the phone is off.<br>Switch it on in Dockly Settings (Look tab)."); return; }
      const key = (c.folders || []).join("|");
      if (el._built === key) return;                                // keep what you typed; only rebuild when the folder list changes
      el._built = key; f.innerHTML = formHtml(c, null);
    },
  };
})();
