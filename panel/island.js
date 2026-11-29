/* "Dynamic island": a small black pill at the top of the phone that shows what is playing on the PC.
   Compact = cover + title + live equaliser. Tap to expand: artist, progress bar (tap to seek), prev / play / next.
   It slides in when something plays, pops open for a few seconds when the track changes, and hides when
   nothing is playing. Fed by panel.js through DOCKLY_ISLAND.update(media); media comes from the agent. */
(function () {
  const esc = window.DOCKLY_ESC;
  const el = document.createElement("div");
  el.className = "island hide";
  el.innerHTML = `
    <div class="isl-compact">
      <span class="isl-art"></span><span class="isl-title"></span>
      <span class="eq"><i></i><i></i><i></i><i></i></span>
    </div>
    <div class="isl-open">
      <div class="isl-top">
        <span class="isl-art lg"></span>
        <div class="isl-meta"><b class="t"></b><span class="a"></span></div>
        <span class="eq big"><i></i><i></i><i></i><i></i></span>
      </div>
      <div class="isl-bar"><span class="cur">0:00</span><div class="track"><i></i></div><span class="dur">0:00</span></div>
      <div class="isl-ctl">
        <button data-c="prev" aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
        <button data-c="playpause" class="pp" aria-label="Play / pause"><svg class="i-play" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
        <button data-c="next" aria-label="Next"><svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/></svg></button>
      </div>
    </div>`;
  document.body.appendChild(el);

  const $ = (s) => el.querySelector(s);
  const arts = el.querySelectorAll(".isl-art");
  let media = null, enabled = true, open = false, trackKey = "", base = null, closeTimer = null, hideTimer = null;

  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const api = () => window.DOCKLY_API || {};

  function setOpen(v, autoCloseMs) {
    open = v; el.classList.toggle("open", v);
    clearTimeout(closeTimer);
    if (v) closeTimer = setTimeout(() => setOpen(false), autoCloseMs || 7000);
  }

  function position() { // current position, interpolated between server updates while playing
    if (!base) return 0;
    const p = base.position + (base.playing ? (performance.now() - base.at) / 1000 : 0);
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
    arts.forEach((a) => {
      a.style.backgroundImage = url ? `url("${url}")` : "";
      a.classList.toggle("none", !url);
      a.textContent = url ? "" : "♪";
    });
  }

  function update(m) {
    clearTimeout(hideTimer);
    if (!enabled || !m || !m.title) {
      // short grace period so a track switch (media briefly null) doesn't make the island flicker away
      hideTimer = setTimeout(() => { el.classList.add("hide"); setOpen(false); media = null; trackKey = ""; }, enabled ? 2500 : 0);
      return;
    }
    media = m; base = { position: m.position, duration: m.duration, playing: m.playing, at: performance.now() };
    el.classList.remove("hide");
    el.classList.toggle("paused", !m.playing);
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
  el.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-c]");
    if (btn) { // transport buttons
      e.stopPropagation(); setOpen(true);                       // any touch keeps it open a little longer
      if (navigator.vibrate) navigator.vibrate(10);
      const c = btn.dataset.c;
      if (c === "playpause" && base) { base = { ...base, position: position(), at: performance.now(), playing: !base.playing }; el.classList.toggle("paused", !base.playing); }
      if (api().media) api().media(c);
      return;
    }
    const track = e.target.closest(".track");
    if (track && open && media && media.duration && media.can_seek !== false) { // tap the bar to seek
      const r = track.getBoundingClientRect(), ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      base = { ...base, position: ratio * media.duration, at: performance.now() };
      drawProgress(); setOpen(true);
      if (api().media) api().media("seek", Math.round(ratio * media.duration));
      return;
    }
    setOpen(!open);
  });
  document.addEventListener("pointerdown", (e) => { if (open && !el.contains(e.target)) setOpen(false); });

  window.DOCKLY_ISLAND = {
    update,
    configure(on) { enabled = on !== false; if (!enabled) update(null); },
  };
})();
