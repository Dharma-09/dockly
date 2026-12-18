/* "Dynamic island": a black pill at the top of the phone that shows what is playing on the PC.
   Compact = cover + title + equaliser + a play/pause button (one tap, no need to expand).
   Tap the pill to expand: artist, progress bar (tap or drag to seek), previous / -15 s / play / +15 s / next,
   and a volume row with mute. It slides in when something plays, pops open when the track changes, and hides when
   nothing is playing - and also on pages that already have a What's Playing card (panel.js calls suppress()). */
(function () {
  const MU = window.DOCKLY_MEDIA_UI;
  const glyph = window.DOCKLY_GLYPH;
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
    <button type="button" class="isl-approval" hidden data-noswipe aria-expanded="false">
      <span class="isl-approval-icon" aria-hidden="true">${glyph("shield-alert")}</span>
      <strong class="isl-approval-text" aria-live="polite"></strong>
      <span class="isl-approval-chevron" aria-hidden="true">${glyph("chevron-down")}${glyph("x")}</span>
    </button>
    <iframe class="isl-approval-review" hidden title="Review pending Codex approvals"
      sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer" data-noswipe></iframe>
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
  const track = $(".isl-bar .track");
  let media = null, enabled = true, suppressed = false, open = false, trackKey = "", base = null, closeTimer = null, hideTimer = null;
  let tinyTimer = null, pend = null, seekHold = null;      // a tap wins over the (slightly late) server state for a moment
  let playRequest = false, playPressedAt = -Infinity;
  let latestMedia, latestVolume, approvalCount = 0, approvalState = null;
  let lastApprovalArrival;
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
    MU.paintTrack(track, p, d, !!base?.canSeek, fmt);
  }
  setInterval(() => { if (open && media) drawProgress(); }, 250);

  function setArt(m) {
    const url = m.art && api().artUrl ? api().artUrl(m.art, m.sid) : "";
    arts.forEach((a) => { a.style.backgroundImage = url ? `url("${url}")` : ""; a.classList.toggle("none", !url); a.textContent = url ? "" : "♪"; });
  }

  // ---------- volume row: drag the slider (throttled), tap the speaker to mute ----------
  const vslider = $(".isl-vol input"), vmute = $(".isl-vol .mute");
  let sliderControl, dedicatedVolume = false, vicon = "";
  function bindVolume(audio) {
    audio.bindSpeaker(vmute, { tap: () => { setOpen(true, 9000); audio.write({ mute: "toggle" }); } });
    sliderControl = audio.bindSlider(vslider, (level) => {
      setOpen(true, 9000);
      vslider.style.setProperty("--fill", `${level}%`);
    });
  }
  function showVolume(v) {
    const hidden = !v || dedicatedVolume;
    el.classList.toggle("novol", hidden);
    if (hidden) return;
    vslider.disabled = !v.available;
    vslider.setAttribute("aria-label", `Volume · ${v.label}`);
    vmute.title = `${v.label} · Hold to choose output`;
    vmute.setAttribute("aria-label", `${v.muted ? "Unmute" : "Mute"} ${v.label}`);
    if (sliderControl?.busy()) return;
    vslider.value = v.level ?? 0;
    vslider.style.setProperty("--fill", `${v.level ?? 0}%`);
    el.classList.toggle("vmuted", v.muted);
    const ic = v.muted ? "muted" : v.level < 40 ? "low" : "high";
    if (ic !== vicon) { vicon = ic; vmute.innerHTML = SPK[ic]; }
  }

  function update(m, vol) {
    latestMedia = m; latestVolume = vol;
    if (approvalCount) return;
    showVolume(vol);
    clearTimeout(hideTimer);
    if (!enabled || suppressed || !m || !m.title) {
      // short grace period so a track switch (media briefly null) doesn't make the island flicker away
      hideTimer = setTimeout(() => {
        scrubber.cancel(); seekHold = null; base = null; media = null; trackKey = "";
        el.classList.add("hide"); setOpen(false);
      }, enabled && !suppressed ? 2500 : 0);
      return;
    }
    const t = now();
    const key = MU.trackKey(m), canSeek = m.can_seek !== false && m.duration > 0;
    if (!canSeek || key !== trackKey) {
      seekHold = null;
      scrubber.cancel();
    }
    let playing = m.playing;
    if (pend && (t >= pend.until || playing === pend.val)) pend = null;
    if (pend) playing = pend.val;
    const [position, hold] = MU.seekPosition(seekHold, m, t);
    seekHold = hold;
    const keepScrub = base && base.scrub != null ? base.scrub : null;
    media = m; base = { position, duration: m.duration, playing, at: t, scrub: keepScrub, canSeek };
    if (el.classList.contains("hide")) wakeIsland();                      // just appeared: full size first, tiny after a while
    el.classList.remove("hide");
    el.classList.toggle("paused", !playing);
    el.classList.toggle("no-seek", !canSeek);
    $(".isl-title").textContent = m.title;
    $(".t").textContent = m.title; $(".a").textContent = [m.artist, m.app].filter(Boolean).join(" · ");
    setArt(m);
    if (key !== trackKey) { // new track: pop open for a moment, like iOS
      const first = trackKey === "";
      trackKey = key;
      if (!first) setOpen(true, 4500);
    }
    drawProgress();
  }

  function updateApprovals(state) {
    const count = state?.url ? state.count || 0 : 0;
    const arrived = count && (state.arrival ? state.arrival !== lastApprovalArrival : count > approvalCount);
    if (count && state.arrival) lastApprovalArrival = state.arrival;
    approvalState = state;
    if (count === approvalCount && !arrived) return;
    const trigger = $(".isl-approval");
    approvalCount = count;
    trigger.hidden = !count;
    el.dataset.approvalCount = String(count);
    el.classList.toggle("approval-mode", !!count);
    if (count) {
      clearTimeout(hideTimer);
      setOpen(false);
      clearTimeout(tinyTimer);
      $(".isl-approval-text").textContent = count === 1 ? "Codex needs approval" : `${count} Codex approvals`;
      el.classList.remove("hide");
      if (arrived && approvalState.frame_origin === location.origin) openApproval(true);
    } else {
      openApproval(false);
      el.classList.add("hide");
      update(latestMedia, latestVolume);
    }
  }

  function openApproval(on) {
    const frame = $(".isl-approval-review");
    const trigger = $(".isl-approval");
    if (on && approvalState?.frame_origin !== location.origin) {
      if (approvalState?.url) location.assign(approvalState.url);
      return;
    }
    el.classList.toggle("approval-open", on);
    trigger.setAttribute("aria-expanded", String(on));
    frame.hidden = !on;
    if (on && !frame.hasAttribute("src")) frame.src = new URL("/island", approvalState.url);
    if (!on) frame.removeAttribute("src");
  }
  $(".isl-approval").addEventListener("click", (e) => {
    e.stopPropagation();
    openApproval(!el.classList.contains("approval-open"));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && el.classList.contains("approval-open")) {
      openApproval(false);
      $(".isl-approval").focus();
    }
  });
  window.addEventListener("message", (event) => {
    const frame = $(".isl-approval-review");
    if (frame.hidden || event.source !== frame.contentWindow || !frame.hasAttribute("src")
        || event.origin !== new URL(frame.src).origin) return;
    if (event.data?.type === "dockly-approval-close") {
      openApproval(false);
      $(".isl-approval").focus();
    }
    if (event.data?.type === "dockly-approval-result") {
      const decision = event.data.decision;
      const label = decision === "allow" ? "Codex · Approved once"
        : decision === "deny" ? "Codex · Denied" : decision === "defer" ? "Returned to Codex" : "";
      if (label) api().feedback?.("Codex")?.(label, 2100);
    }
  });

  // ---------- interaction ----------
  function seekTo(sec) {
    if (!base?.canSeek) return;
    sec = Math.max(0, Math.min(media.duration, sec));
    const at = now();
    const hold = seekHold = { pos: sec, at, until: at + 4000 };
    base = { ...base, position: sec, at, scrub: null };
    drawProgress(); setOpen(true);
    api().media?.("seek", Math.round(sec)).then((ok) => {
      if (ok || seekHold !== hold) return;
      seekHold = null;
      update(latestMedia, latestVolume);
    });
  }
  // drag or tap the bar to scrub / fast-forward
  const scrubber = MU.scrub(track, () => base?.canSeek && media.duration, position,
    (ratio) => { base = { ...base, scrub: ratio }; drawProgress(); setOpen(true, 9000); }, (ratio) => seekTo(ratio * media.duration),
    () => { if (base) base.scrub = null; drawProgress(); });

  el.addEventListener("click", (e) => {
    if (approvalCount) return;
    if (e.target.closest(".isl-vol") || e.target.closest(".track")) { e.stopPropagation(); return; } // those handle themselves
    const btn = e.target.closest("button[data-c]");
    if (btn) {
      e.stopPropagation();
      if (btn.classList.contains("isl-mini") === false) setOpen(true); // keep it open a little longer while you use it
      if (navigator.vibrate) navigator.vibrate(10);
      const c = btn.dataset.c;
      if (c === "playpause") {
        if (playRequest || now() - playPressedAt < 300) return;
        playRequest = true;
        playPressedAt = now();
        const controls = el.querySelectorAll('[data-c="playpause"]');
        controls.forEach((button) => button.setAttribute("aria-busy", "true"));
        const playing = base ? !base.playing : true;
        if (base) base = { ...base, position: position(), at: now(), playing };
        const pending = pend = { val: playing, until: now() + 1500 };
        el.classList.toggle("paused", !playing);
        controls.forEach((b) => MU.anim(b, "pop"));
        api().media?.("playpause").then((ok) => {
          if (ok || pend !== pending) return;
          pend = null;
          update(latestMedia, latestVolume);
        }).finally(() => {
          playRequest = false;
          controls.forEach((button) => button.removeAttribute("aria-busy"));
        });
      } else if (c === "prev" || c === "next") { MU.anim(btn, c === "prev" ? "nudgeL" : "nudgeR"); api().media && api().media(c); }
      else if (c === "back" || c === "fwd") { MU.anim(btn, c === "back" ? "spinL" : "spinR"); seekTo(position() + (c === "back" ? -15 : 15)); }
      return;
    }
    setOpen(!open);
  });
  document.addEventListener("pointerdown", (e) => { if (open && !el.contains(e.target)) setOpen(false); });

  window.DOCKLY_ISLAND = {
    bindVolume,
    useDedicatedVolume(on) { dedicatedVolume = on; showVolume(latestVolume); },
    update,
    updateApprovals,
    configure(on) { enabled = on !== false; if (!enabled) update(null); },
    /** Hide the island while the current page already shows a What's Playing card. */
    suppress(v) { v = !!v; if (v === suppressed) return; suppressed = v; if (v) update(null); },
  };
})();
