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
