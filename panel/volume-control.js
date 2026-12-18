/* Destination-specific volume bars and one remembered target for mute and gestures. */
window.DOCKLY_VOLUME_CONTROL = function ({ preview, headers, changed, feedback, error }) {
  const storageKey = "dockly-volume-target";
  const defaultTarget = { id: "mac", label: "Mac output" };
  let selected = defaultTarget, system = null, output = null, targets = [], discovery, revision = 0;
  const muting = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && /^(mac|music|speaker-[a-f0-9]{24})$/.test(saved.id) && typeof saved.label === "string") selected = saved;
  } catch {}

  function current(id = selected.id) {
    if (id === "mac") return { ...system, id, label: output || defaultTarget.label, available: !!system };
    const match = targets.find((item) => item.id === id);
    return match ? { ...match, available: true } : { id, label: selected.id === id ? selected.label : "Speaker", available: false };
  }

  function destinations() {
    const available = [current("mac"), ...targets.map((target) => ({ ...target, available: true }))];
    if (!available.some(({ id }) => id === selected.id)) available.push(current());
    return available;
  }

  function setSystem(state) { system = state; }

  function refresh() {
    if (discovery) return discovery;
    const issued = revision;
    discovery = (async () => {
      try {
        const response = await fetch("/api/audio/targets", { headers: headers(), cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (issued !== revision) return;
        const previous = JSON.stringify(destinations());
        output = data.output;
        targets = data.targets;
        if (JSON.stringify(destinations()) !== previous) changed();
      } catch {}
      finally { discovery = null; }
    })();
    return discovery;
  }

  function choose(id) {
    if (preview) return;
    const target = id === "mac" ? defaultTarget : targets.find((item) => item.id === id);
    if (!target) return error("That speaker is no longer available.");
    selected = { id: target.id, label: target.label };
    try { localStorage.setItem(storageKey, JSON.stringify(selected)); } catch {}
    changed();
    feedback("Volume target")(`Volume · ${current().label}`, 2600);
  }

  async function write({ level, mute, target = selected.id, after } = {}) {
    if (preview) return true;
    const state = current(target);
    if (!state.available) {
      error(`${state.label} is unavailable. Hold the speaker button to choose another output.`);
      return false;
    }
    if (mute && muting.has(target)) return false;
    if (mute) muting.add(target);
    const done = mute ? feedback(state.label) : () => {};
    const query = new URLSearchParams({ target });
    if (level != null) query.set("level", level);
    if (mute != null) query.set("mute", mute);
    try {
      if (after) await after;
      revision++;
      const response = await fetch(`/api/volume?${query}`, { method: "POST", headers: headers() });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.detail || `Could not change volume on ${state.label}.`);
      if (target === "mac") {
        if (result.volume) system = result.volume;
        else if (level != null) system = { level, muted: level > 0 ? false : state.muted };
      } else if (result.volume) {
        targets = targets.map((item) => {
          if (item.id === target) return result.volume;
          if (target === "music") return { ...item, group_muted: result.volume.muted, muted: result.volume.muted || item.level === 0 };
          return item;
        });
      }
      changed();
      const updated = current(target);
      done(mute ? (result.volume ? `${updated.label} · ${updated.muted ? "Muted" : "Sound on"}` : "Mute command sent") : "", 2200);
      return true;
    } catch (failure) {
      done("");
      error(failure instanceof TypeError ? "Could not reach Dockly." : failure.message);
      return false;
    } finally {
      revision++;
      muting.delete(target);
      if (target === "music" || (mute && target !== "mac")) refresh();
    }
  }

  function open(button, press) {
    const state = current();
    window.DOCKLY_SHORTCUT_WHEEL.open({
      label: "Volume", menu_title: "Volume targets", shortcut_group: "volume",
      center_label: state.muted ? "Unmute" : "Mute",
      menu: [{ ...defaultTarget, icon: "volume-2" }, ...targets.map((item) => ({ ...item, icon: item.id === "music" ? "activity" : "volume-2" }))],
    }, button, press, (item) => item ? choose(item.id) : write({ mute: "toggle", target: state.id }));
  }

  function bindSpeaker(button, { tap = () => write({ mute: "toggle" }) } = {}) {
    let timer, start, held = false;
    const stop = () => { clearTimeout(timer); start = null; };
    button.classList.add("volume-speaker");
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("data-noswipe", "");
    const listeners = new AbortController(), { signal } = listeners;
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      held = false;
      start = { x: event.clientX, y: event.clientY };
      refresh();
      timer = setTimeout(() => { held = true; stop(); open(button, event); }, 450);
    }, { signal });
    button.addEventListener("pointermove", (event) => {
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) stop();
    }, { signal });
    for (const event of ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"]) button.addEventListener(event, stop, { signal });
    window.addEventListener("dockly-multitouch", stop, { signal });
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (event.button === 2 || event.ctrlKey || event.pointerType === "mouse") open(button);
    }, { signal });
    button.addEventListener("keydown", (event) => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) { event.preventDefault(); open(button); }
    }, { signal });
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!held || !event.detail) tap();
      held = false;
    }, { signal });
    return () => { stop(); listeners.abort(); };
  }

  function bindSlider(slider, show, targetId) {
    let next, sending = false, timer;
    async function flush() {
      timer = null;
      const request = next;
      next = null;
      sending = true;
      await write(request);
      sending = false;
      if (next) timer = setTimeout(flush, 90);
      else changed();
    }
    function input() {
      const level = Number(slider.value);
      show(level);
      next = { target: targetId ?? selected.id, level };
      if (!sending && !timer) timer = setTimeout(flush, 70);
    }
    slider.addEventListener("input", input);
    return { busy: () => sending || !!timer, dispose() { slider.removeEventListener("input", input); clearTimeout(timer); next = null; } };
  }

  return { current, destinations, choose, setSystem, refresh, write, open, bindSpeaker, bindSlider };
};
