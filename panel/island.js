/* "Dynamic island": a black pill at the top of the phone that shows what is playing on the PC.
   Compact = cover + title + equaliser + a play/pause button (one tap, no need to expand).
   Tap the pill to expand: artist, progress bar (tap or drag to seek), previous / -15 s / play / +15 s / next,
   and a volume row with mute. It slides in when something plays, pops open when the track changes, and hides when
   nothing is playing - and also on pages that already have a What's Playing card (panel.js calls suppress()). */
(function () {
  const MU = window.DOCKLY_MEDIA_UI;
  const I = MU.ICON;
  const PLAY = '<svg class="i-play" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
  const SPK = {
    high: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="wv" d="M15 9q3 3 0 6M18 6.5q5 5.5 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    low: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="wv" d="M16 9.5q2.5 2.5 0 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    muted: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="wv" d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };

  const el = document.createElement("div");
  el.className = "island hide";
  el.innerHTML = `
    <div class="isl-compact">
      <span class="isl-art"></span><span class="isl-title"></span>
      <span class="eq"><i></i><i></i><i></i><i></i></span>
      <button class="isl-mini" data-c="playpause" aria-label="Play / pause">${PLAY}</button>
    </div>
    <div class="isl-open">
      <div class="isl-top">
        <span class="isl-art lg"></span>
        <div class="isl-meta"><b class="t"></b><span class="a"></span></div>
        <span class="eq big"><i></i><i></i><i></i><i></i></span>
      </div>
      <div class="isl-bar"><span class="cur">0:00</span><div class="track" data-noswipe><i></i></div><span class="dur">0:00</span></div>
      <div class="isl-ctl">
        <button data-c="prev" aria-label="Previous">${I.prev}</button>
        <button data-c="back" aria-label="Back 15 seconds">${I.back15}</button>
        <button data-c="playpause" class="pp" aria-label="Play / pause">${PLAY}</button>
        <button data-c="fwd" aria-label="Forward 15 seconds">${I.fwd15}</button>
        <button data-c="next" aria-label="Next">${I.next}</button>
      </div>
      <div class="isl-vol"><button class="mute" aria-label="Mute">${SPK.high}</button><input type="range" min="0" max="100" value="50" aria-label="Volume" data-noswipe /></div>
    </div>`;
  document.body.appendChild(el);

  const $ = (s) => el.querySelector(s);
  const arts = el.querySelectorAll(".isl-art");
  let media = null, enabled = true, suppressed = false, open = false, trackKey = "", base = null, closeTimer = null, hideTimer = null;
  let tinyTimer = null, pend = null, seekHold = null;      // a tap wins over the (slightly late) server state for a moment
  const now = () => performance.now();
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const api = () => window.DOCKLY_API || {};

  function setOpen(v, autoCloseMs) {
    open = v; el.classList.toggle("open", v);
    clearTimeout(closeTimer);
    if (v) closeTimer = setTimeout(() => setOpen(false), autoCloseMs || 7000);
    wakeIsland();
  }
  // after ~6 s without interaction the pill shrinks to cover + equaliser; any touch or a new track brings it back
  function wakeIsland() {
    el.classList.remove("tiny"); clearTimeout(tinyTimer);
    tinyTimer = setTimeout(() => { if (!open) el.classList.add("tiny"); }, 6000);
  }

  function position() { // current position, interpolated between server updates while playing
    if (!base) return 0;
    if (base.scrub != null) return base.scrub * base.duration; // finger on the progress bar
    const p = base.position + (base.playing ? (now() - base.at) / 1000 : 0);
    return base.duration ? Math.min(p, base.duration) : p;
  }
  function drawProgress() {
    if (!media) return;
    const p = position(), d = media.duration || 0;
    $(".cur").textContent = fmt(p); $(".dur").textContent = d ? fmt(d) : "live";
    $(".track i").style.width = d ? `${Math.min(100, (p / d) * 100)}%` : "0%";
  }
  setInterval(() => { if (open && media) drawProgress(); }, 250);

  function setArt(m) {
    const url = m.art && api().artUrl ? api().artUrl(m.art) : "";
    arts.forEach((a) => { a.style.backgroundImage = url ? `url("${url}")` : ""; a.classList.toggle("none", !url); a.textContent = url ? "" : "♪"; });
  }

  // ---------- volume row: drag the slider (throttled), tap the speaker to mute ----------
  const vslider = $(".isl-vol input"), vmute = $(".isl-vol .mute");
  let vdrag = false, vlast = 0, vhold = null, vicon = "";
  vslider.addEventListener("input", () => {
    vdrag = true; setOpen(true, 9000); vslider.style.setProperty("--fill", vslider.value + "%");
    const t = now(); if (t - vlast > 90) { vlast = t; api().volume && api().volume({ level: +vslider.value }); }
    clearTimeout(vhold); vhold = setTimeout(() => { vdrag = false; api().volume && api().volume({ level: +vslider.value }); }, 350);
  });
  vmute.addEventListener("click", (e) => {
    e.stopPropagation(); setOpen(true, 9000);
    if (navigator.vibrate) navigator.vibrate(10);
    const m = !el.classList.contains("vmuted"); el.classList.toggle("vmuted", m);
    vmute.innerHTML = m ? SPK.muted : SPK.high; vicon = ""; MU.anim(vmute, "pop");
    api().volume && api().volume({ mute: "toggle" });
  });
  function showVolume(v) {
    el.classList.toggle("novol", !v);
    if (!v || vdrag) return;
    vslider.value = v.level; vslider.style.setProperty("--fill", v.level + "%"); el.classList.toggle("vmuted", v.muted);
    const ic = v.muted ? "muted" : v.level < 40 ? "low" : "high";
    if (ic !== vicon) { vicon = ic; vmute.innerHTML = SPK[ic]; }
  }

  function update(m, vol) {
    showVolume(vol);
    clearTimeout(hideTimer);
    if (!enabled || suppressed || !m || !m.title) {
      // short grace period so a track switch (media briefly null) doesn't make the island flicker away
      hideTimer = setTimeout(() => { el.classList.add("hide"); setOpen(false); media = null; trackKey = ""; }, enabled && !suppressed ? 2500 : 0);
      return;
    }
    const t = now();
    let playing = m.playing, position = m.position;
    if (pend && t < pend.until) playing = pend.val;
    if (seekHold && t < seekHold.until && Math.abs(m.position - seekHold.pos) > 2) position = seekHold.pos;
    const keepScrub = base && base.scrub != null ? base.scrub : null;
    media = m; base = { position, duration: m.duration, playing, at: t, scrub: keepScrub };
    if (el.classList.contains("hide")) wakeIsland();                      // just appeared: full size first, tiny after a while
    el.classList.remove("hide");
    el.classList.toggle("paused", !playing);
    el.classList.toggle("no-seek", !(m.can_seek !== false && m.duration > 0));
    $(".isl-title").textContent = m.title;
    $(".t").textContent = m.title; $(".a").textContent = [m.artist, m.app].filter(Boolean).join(" · ");
    const key = `${m.title}|${m.artist}`;
    setArt(m);
    if (key !== trackKey) { // new track: pop open for a moment, like iOS
      const first = trackKey === "";
      trackKey = key;
      if (!first) setOpen(true, 4500);
    }
    drawProgress();
  }

  // ---------- interaction ----------
  function seekTo(sec) {
    if (!media || !media.duration) return;
    sec = Math.max(0, Math.min(media.duration, sec));
    base = { ...base, position: sec, at: now(), scrub: null }; seekHold = { pos: sec, until: now() + 1300 };
    drawProgress(); setOpen(true);
    if (api().media) api().media("seek", Math.round(sec));
  }
  // drag or tap the bar to scrub / fast-forward
  MU.scrub($(".isl-bar .track"), () => media && media.duration && media.can_seek !== false,
    (ratio) => { base = { ...base, scrub: ratio }; drawProgress(); setOpen(true, 9000); }, (ratio) => seekTo(ratio * media.duration));

  el.addEventListener("click", (e) => {
    if (e.target.closest(".isl-vol") || e.target.closest(".track")) { e.stopPropagation(); return; } // those handle themselves
    const btn = e.target.closest("button[data-c]");
    if (btn) {
      e.stopPropagation();
      if (btn.classList.contains("isl-mini") === false) setOpen(true); // keep it open a little longer while you use it
      if (navigator.vibrate) navigator.vibrate(10);
      const c = btn.dataset.c;
      if (c === "playpause") {
        const playing = base ? !base.playing : true;
        if (base) base = { ...base, position: position(), at: now(), playing };
        pend = { val: playing, until: now() + 1500 };
        el.classList.toggle("paused", !playing);
        el.querySelectorAll('[data-c="playpause"]').forEach((b) => MU.anim(b, "pop"));
        api().media && api().media("playpause");
      } else if (c === "prev" || c === "next") { MU.anim(btn, c === "prev" ? "nudgeL" : "nudgeR"); api().media && api().media(c); }
      else if (c === "back" || c === "fwd") { MU.anim(btn, c === "back" ? "spinL" : "spinR"); seekTo(position() + (c === "back" ? -15 : 15)); }
      return;
    }
    setOpen(!open);
  });
  document.addEventListener("pointerdown", (e) => { if (open && !el.contains(e.target)) setOpen(false); });

  window.DOCKLY_ISLAND = {
    update,
    configure(on) { enabled = on !== false; if (!enabled) update(null); },
    /** Hide the island while the current page already shows a What's Playing card. */
    suppress(v) { v = !!v; if (v === suppressed) return; suppressed = v; if (v) update(null); },
  };
})();
