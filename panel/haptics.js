/* Haptic feedback for taps.
   Android (the Dockly app / Chrome): the normal Vibration API, already used by the widgets.
   iPhone: Safari has no Vibration API, but iOS 17.4+ plays a haptic tick when a hidden <input type="checkbox" switch> is
   toggled from a tap. We do exactly that, and also make navigator.vibrate() work on iOS so every widget that already calls it
   gets feel for free. Older iOS versions simply get nothing.
   Off switch: Settings -> Look -> "Buzz on tap" (ui.haptics, for every phone), or on one phone localStorage "dockly-haptics" = "0".
   panel.js calls DOCKLY_HAPTICS(true/false) with the layout's setting. */
(function () {
  const localOff = localStorage.getItem("dockly-haptics") === "0";
  let enabled = !localOff;
  window.DOCKLY_HAPTICS = (on) => { enabled = !localOff && on !== false; };
  const native = typeof navigator.vibrate === "function" ? navigator.vibrate.bind(navigator) : null;
  let label = null, last = 0;

  function iosTick() {
    try {
      if (!label) {
        const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); i.id = "dockly-hx"; i.tabIndex = -1;
        const l = document.createElement("label"); l.htmlFor = i.id;
        for (const n of [i, l]) { n.setAttribute("aria-hidden", "true"); Object.assign(n.style, { position: "fixed", left: "-200px", top: "0", opacity: "0", pointerEvents: "none" }); }
        document.body.append(i, l); label = l;
      }
      label.click();
    } catch (e) {}
  }

  function haptic(pattern) {
    if (!enabled) return false;
    const now = performance.now();
    if (now - last < 35) return true;              // never buzz twice for one touch
    last = now;
    if (native) return native(pattern == null ? 10 : pattern);
    const p = Array.isArray(pattern) ? pattern : [pattern || 10];
    let t = 0;
    p.forEach((ms, i) => { if (i % 2 === 0) setTimeout(iosTick, t); t += ms; });   // even entries = "buzz" segments
    return true;
  }
  window.DOCKLY_HAPTIC = haptic;
  // iOS: widgets call navigator.vibrate(...) and now it works. Android: the same call, but it obeys the off switch.
  navigator.vibrate = native ? (p) => (enabled ? native(p) : false) : haptic;

  // ---- Button press sound: for phones where the buzz does not work (iPhone, iOS 26.5+) and for anyone who likes to hear it ----
  // A tiny click made with Web Audio (no sound files). The first touch unlocks the audio; after that it can play any time.
  // "playback" ignores the iPhone silent switch. A web page can never ignore the phone's media volume: that stays the loudness.
  let soundOn = localStorage.getItem("dockly-sound") !== "0", ac = null;
  window.DOCKLY_SOUND_ON = (on) => { soundOn = localStorage.getItem("dockly-sound") !== "0" && on !== false; };
  function audio() {
    try {
      if (!ac) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ac = new C({ latencyHint: "interactive" });
        if (navigator.audioSession) navigator.audioSession.type = "playback";   // iPhone: play even when the silent switch is on
      }
      if (ac.state !== "running") ac.resume().catch(() => {});
      return ac;
    } catch (e) { return null; }
  }
  // A soft, round "button press": a short low "pop" (pitch drops fast, like a finger on a key) plus a very quiet bright
  // transient so it feels clicked, not beeped. About 70 ms long, low volume.
  function press() {
    const t = ac.currentTime, out = ac.createGain();
    out.gain.value = 0.4; out.connect(ac.destination);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(190, t + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.09);
    const n = Math.floor(ac.sampleRate * 0.012), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ac.createBufferSource(), hp = ac.createBiquadFilter(), ng = ac.createGain();
    src.buffer = buf; hp.type = "highpass"; hp.frequency.value = 2500; ng.gain.value = 0.05;
    src.connect(hp); hp.connect(ng); ng.connect(out); src.start(t);
  }
  // Your own click: put an audio file at panel/click.local.mp3 (git-ignored, so it stays on this PC) and it is used instead
  // of the built-in pop. Loaded once after the first touch; if the file is not there, the built-in pop plays.
  let clip = null, clipTried = false;
  function loadClip() {
    if (clipTried || !ac) return;
    clipTried = true;
    fetch("/panel/click.local.mp3").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => new Promise((ok, no) => ac.decodeAudioData(b, ok, no)))
      .then((buf) => { clip = buf; }).catch(() => {});
  }
  window.DOCKLY_SOUND = () => {            // one press sound per button tap, nothing else
    if (!soundOn || !audio()) return;
    loadClip();
    try {
      if (!clip) return press();
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = clip; g.gain.value = 0.5; src.connect(g); g.connect(ac.destination); src.start();
    } catch (e) {}
  };
  document.addEventListener("pointerdown", () => { if (soundOn && audio()) loadClip(); }, { passive: true, capture: true });   // unlock on the first touch

  // a light tick for any tap (not for drags / swipes)
  let sx = 0, sy = 0, moved = false;
  document.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; moved = false; }, { passive: true, capture: true });
  document.addEventListener("pointermove", (e) => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 12) moved = true; }, { passive: true, capture: true });
  document.addEventListener("pointerup", (e) => {
    if (!enabled || moved || e.target.closest("input[type=range], .vtrack, .np-track, textarea")) return;
    const stamp = last;                             // if the widget under your finger plays its own (stronger) pattern, keep that one
    setTimeout(() => { if (last === stamp) haptic(8); }, 45);
  }, { passive: true, capture: true });
})();
