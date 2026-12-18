/* Touch, pointer, and keyboard interaction for the Control Deck shortcut wheel. */
(() => {
  const wheel = document.getElementById("shortcutWheel");
  const title = wheel.querySelector(".wheel-title");
  const rails = wheel.querySelector(".wheel-rails");
  const ray = wheel.querySelector(".wheel-ray");
  const options = wheel.querySelector(".wheel-options");
  const center = wheel.querySelector(".wheel-center");
  const note = wheel.querySelector(".wheel-note");
  const grid = document.getElementById("grid");
  const pager = document.getElementById("pager");
  const edge = 12, step = 5, steps = 360 / step, radians = Math.PI / 180;
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const angleGap = (a, b) => Math.abs((((a - b + 180) % 360 + 360) % 360) - 180);
  const glyph = (name) => window.DOCKLY_GLYPH(name);
  const palettes = {
    gmail: [353, 44, 275, 186, 145, 23],
    teamviewer: [207, 185, 261, 221],
    whatsapp: [151, 170, 111, 188],
    volume: [220, 182, 266, 148],
    default: [211, 267, 184],
  };
  const callActions = [
    { label: "Open chat", icon: "message-square", hue: 182 },
    { label: "Video call", icon: "video", call: "video", hue: 276 },
    { label: "Voice call", icon: "phone", call: "voice", hue: 143 },
  ];

  let state = null, hot = null, dwell = null, swallowUntil = 0;

  function fitArc(origin, radius, width, height) {
    const fits = Array.from({ length: steps }, (_, i) => {
      const angle = i * step * radians;
      const x = origin.x + Math.cos(angle) * radius;
      const y = origin.y + Math.sin(angle) * radius;
      return x >= edge + 47 && x <= width - edge - 47 && y >= edge + 38 && y <= height - edge - 38;
    });
    const spacing = 2 * Math.asin(98 / (2 * radius)) / radians;
    if (fits.every(Boolean)) return { radius, start: -90, span: 360, capacity: Math.min(7, Math.floor(360 / spacing)) };
    let longest = 0, length = 0, start = 0;
    for (let i = 0; i < steps * 2; i++) {
      length = fits[i % steps] ? length + 1 : 0;
      if (length > longest) { longest = length; start = (i - length + 1) % steps * step; }
    }
    if (!longest) return null;
    const span = (longest - 1) * step;
    return { radius, start, span, capacity: Math.min(7, Math.floor(span / spacing) + 1) };
  }

  function chooseArc(origin, width, height, radii, minimum) {
    const arcs = [...new Set(radii)].map((radius) => fitArc(origin, radius, width, height)).filter(Boolean);
    return arcs.find((arc) => arc.capacity >= minimum)
      || arcs.reduce((best, arc) => !best || arc.capacity > best.capacity ? arc : best, null);
  }

  function point(element, x, y) {
    element.style.setProperty("--x", `${x}px`);
    element.style.setProperty("--y", `${y}px`);
  }

  function drawRail(arc, parent = false) {
    const layer = document.createElement("div");
    layer.className = `wheel-rail${parent ? " parent" : ""}${arc.span === 360 ? " full" : ""}`;
    layer.style.setProperty("--rail-size", `${(arc.radius + 23) * 2}px`);
    layer.style.setProperty("--arc-start", `${arc.start + 90 - 9}deg`);
    layer.style.setProperty("--arc-size", `${Math.min(360, arc.span + 18)}deg`);
    rails.append(layer);
  }

  function ring(entries, arc) {
    const stepAngle = arc.span === 360 ? 360 / entries.length : arc.span / Math.max(1, entries.length - 1);
    return entries.map((entry, index) => {
      const angle = entries.length === 1 ? (arc.span === 360 ? -90 : arc.start + arc.span / 2) : arc.start + index * stepAngle;
      return { ...entry, angle, tolerance: entries.length === 1 ? 42 : Math.min(52, stepAngle / 2 + 5) };
    });
  }

  function clearHot() {
    clearTimeout(dwell);
    hot?.button.classList.remove("aimed");
    ray.hidden = true;
    wheel.style.removeProperty("--aim-hue");
    if (hot) {
      if (hot.main) drawCenter();
      else note.textContent = state.note;
    }
    hot = null;
  }

  function focusFirst() {
    (options.querySelector("button") || center).focus({ preventScroll: true });
  }

  function select(entry) {
    if (entry.more) {
      if (state.drag !== null) state.pageAngle = entry.angle;
      state.page = (state.page + 1) % state.pages;
      render();
      if (state.drag === null) focusFirst();
    } else if (entry.contact) {
      state.contact = entry;
      render();
      if (state.drag === null) focusFirst();
    } else {
      const { launch, contact } = state;
      close();
      launch(entry.main ? undefined : contact?.item || entry.item, entry.call);
    }
  }

  function addChoice(entry) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "wheel-choice";
    button.style.setProperty("--choice-hue", entry.hue);
    const icon = document.createElement("span");
    icon.className = "wheel-icon";
    icon.setAttribute("aria-hidden", "true");
    if (entry.initials) icon.textContent = entry.initials;
    else icon.innerHTML = glyph(entry.icon || entry.item?.icon || "arrow-up-right");
    const label = document.createElement("span");
    label.className = "wheel-label";
    label.textContent = entry.label;
    button.append(icon, label);
    button.title = entry.label;
    if (entry.contact) button.setAttribute("aria-haspopup", "dialog");
    const { radius } = state.arc;
    const dx = Math.cos(entry.angle * radians) * radius;
    const dy = Math.sin(entry.angle * radians) * radius;
    point(button, state.origin.x + dx, state.origin.y + dy);
    button.style.setProperty("--dx", `${dx}px`);
    button.style.setProperty("--dy", `${dy}px`);
    button.addEventListener("click", () => select(entry));
    button.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && state?.drag === null) highlight(entry);
    });
    button.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" && state?.drag === null && hot === entry) clearHot();
    });
    button.addEventListener("focus", () => {
      if (button.matches(":focus-visible")) note.textContent = entry.label;
    });
    button.addEventListener("blur", () => {
      if (state && !hot) note.textContent = state.note;
    });
    entry.button = button;
    options.append(button);
  }

  function render() {
    clearHot();
    rails.replaceChildren();
    options.replaceChildren();
    const { action, contact, origin, width, height, rootArc } = state;
    title.textContent = contact?.label || action.menu_title;
    let entries;
    if (contact) {
      const r = rootArc.radius;
      const arc = chooseArc(origin, width, height, [r + 58, r + 76, r + 95, r + 36, r], 3) || rootArc;
      const outer = arc.capacity >= 3 && arc.radius > r;
      if (outer) drawRail(rootArc, true);
      state.arc = arc;
      if (arc.span === 360) state.arc = { ...arc, start: contact.angle - 54, span: 108 };
      entries = callActions;
      state.note = `${contact.label} · Calls continue on your Mac`;
    } else {
      state.arc = rootArc;
      const capacity = rootArc.capacity;
      const perPage = action.menu.length > capacity ? Math.max(1, capacity - 1) : capacity;
      state.pages = Math.max(1, Math.ceil(action.menu.length / perPage));
      const accounts = action.shortcut_group === "gmail" || action.shortcut_group === "whatsapp";
      const from = state.page * perPage;
      entries = action.menu.slice(from, from + perPage).map((item, index) => ({
        item, label: item.label, contact: action.shortcut_group === "whatsapp",
        hue: state.palette[(from + index) % state.palette.length],
        initials: accounts && item.id !== "choose-account" ? item.label.trim().split(/\s+/).slice(0, 2)
          .map((word) => [...word][0]).join("").toUpperCase() : "",
      }));
      if (state.pages > 1) entries.push({ label: `More ${state.page + 1}/${state.pages}`, more: true, icon: "chevron-down", hue: state.palette[0] });
      state.note = entries.length ? "" : "Add favorites in Dockly Settings → Shortcuts.";
    }
    state.entries = ring(entries, state.arc);
    if (entries.length) drawRail(state.arc);
    state.entries.forEach(addChoice);
    drawCenter();
  }

  function drawCenter(main = false) {
    const label = main ? state.action.center_label || `Open ${state.action.label}` : state.contact ? "Back to contacts" : "Close shortcuts";
    center.setAttribute("aria-label", label);
    center.innerHTML = main ? glyph(state.action.center_label ? "volume-2" : "app-window") : state.contact ? "‹" : glyph("x");
    note.textContent = main ? label : state.note;
  }

  function highlight(entry) {
    if (entry === hot) return;
    clearHot();
    if (!entry) return;
    hot = entry;
    entry.button.classList.add("aimed");
    if (entry.main) drawCenter(true);
    else {
      note.textContent = entry.label;
      wheel.style.setProperty("--aim-hue", entry.hue);
      ray.style.setProperty("--ray-angle", `${entry.angle}deg`);
      ray.style.setProperty("--ray-length", `${state.arc.radius - 12}px`);
      ray.hidden = false;
    }
    if (entry.contact || (entry.more && state.drag !== null && state.pageAngle === undefined)) {
      dwell = setTimeout(() => {
        if (state && hot === entry) select(entry);
      }, 280);
    }
  }

  function aim(event) {
    const { origin, arc, entries } = state;
    const x = event.clientX - origin.x, y = event.clientY - origin.y;
    const distance = Math.hypot(x, y);
    if (distance >= state.rootArc.radius * .46) state.leftCenter = true;
    if (state.leftCenter && distance <= 27) return state.main;
    const minimum = state.contact ? Math.max(state.rootArc.radius + 22, arc.radius * .82) : arc.radius * .55;
    if (distance < minimum || distance > arc.radius + 50) return null;
    const angle = Math.atan2(y, x) / radians;
    if (state.pageAngle !== undefined && angleGap(angle, state.pageAngle) > 24) state.pageAngle = undefined;
    let best = null, nearest = Infinity;
    for (const entry of entries) {
      const gap = angleGap(angle, entry.angle);
      if (gap < nearest && gap <= entry.tolerance) { nearest = gap; best = entry; }
    }
    return best;
  }

  function open(action, tile, press, launch) {
    if (state) return;
    const { left, top, width: tileWidth, height: tileHeight } = tile.getBoundingClientRect();
    const width = window.visualViewport?.width || innerWidth;
    const height = window.visualViewport?.height || innerHeight;
    const origin = {
      x: clamp(press?.clientX ?? left + tileWidth / 2, 24, width - 24),
      y: clamp(press?.clientY ?? top + tileHeight / 2, 24, height - 24),
    };
    const radius = Math.round(clamp(Math.min(width, height) * .31, 85, 117));
    const radii = [radius, radius + 22, radius + 42];
    if (action.shortcut_group === "volume") radii.push(radius + 72, radius + 104);
    const rootArc = chooseArc(origin, width, height, [...radii, radius - 16, 68], clamp(action.menu.length, 2, 4));
    if (!rootArc) return;
    const palette = palettes[action.shortcut_group] || palettes.default;
    state = { action, tile, launch, origin, rootArc, width, height, palette, page: 0,
      drag: press?.pointerId ?? null, main: { main: true, button: center }, leftCenter: false };
    wheel.style.setProperty("--wheel-hue", palette[0]);
    point(wheel, origin.x, origin.y);
    point(note, origin.x, height - origin.y > 95 ? height - 24 : 24);
    tile.setAttribute("aria-expanded", "true");
    tile.classList.add("shortcuts-open");
    wheel.hidden = false;
    wheel.classList.toggle("held", !!press);
    grid.inert = pager.inert = true;
    render();
    if (press) {
      try { wheel.setPointerCapture(press.pointerId); } catch {}
    } else {
      focusFirst();
    }
  }

  function close() {
    if (!state) return;
    const { tile } = state;
    clearHot();
    state = null;
    wheel.hidden = true;
    grid.inert = pager.inert = false;
    tile.setAttribute("aria-expanded", "false");
    tile.classList.remove("shortcuts-open");
    tile.focus({ preventScroll: true });
  }

  function goBack() {
    if (!state?.contact) return close();
    state.contact = null;
    render();
    focusFirst();
  }

  window.addEventListener("pointerdown", () => { swallowUntil = 0; }, true);
  window.addEventListener("pointermove", (event) => {
    if (state?.drag === event.pointerId) highlight(aim(event));
  }, true);
  window.addEventListener("pointerup", (event) => {
    if (state?.drag !== event.pointerId) return;
    const entry = aim(event);
    state.drag = null;
    swallowUntil = performance.now() + 350;
    clearHot();
    if (entry && !entry.contact && !entry.more) select(entry);
    else close();
  }, true);
  window.addEventListener("pointercancel", (event) => { if (state?.drag === event.pointerId) close(); }, true);
  window.addEventListener("blur", close);
  window.addEventListener("dockly-multitouch", close);
  window.addEventListener("click", (event) => {
    if (!event.detail || performance.now() >= swallowUntil) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  wheel.addEventListener("pointerdown", (event) => { if (event.target === wheel) close(); });
  wheel.addEventListener("contextmenu", (event) => event.preventDefault());
  center.addEventListener("click", goBack);
  wheel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { event.preventDefault(); goBack(); return; }
    if (event.key !== "Tab" && !event.key.startsWith("Arrow")) return;
    const targets = [center, ...options.querySelectorAll("button")];
    const direction = event.shiftKey || event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
    const index = targets.indexOf(document.activeElement);
    event.preventDefault();
    targets[(index + direction + targets.length) % targets.length].focus({ preventScroll: true });
  });

  window.DOCKLY_SHORTCUT_WHEEL = { open, close, active: () => !!state, consumeSwipe: () => performance.now() < swallowUntil };
})();
