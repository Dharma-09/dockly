(() => {
  const W = window.DOCKLY_WIDGETS;
  const glyph = window.DOCKLY_GLYPH;
  const esc = window.DOCKLY_ESC;
  const api = () => window.DOCKLY_API;
  const symbols = {
    speaker: '<path d="M3 9.5h3.2l4.4-3.6a.9.9 0 0 1 1.5.7v10.8a.9.9 0 0 1-1.5.7l-4.4-3.6H3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"/><path d="M15 9a4 4 0 0 1 0 6m3-8a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>',
    muted: '<path d="M3 9.5h3.2l4.4-3.6a.9.9 0 0 1 1.5.7v10.8a.9.9 0 0 1-1.5.7l-4.4-3.6H3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    night: '<path class="night-moon" d="M11.3 3.7a8.3 8.3 0 1 0 9 11A7.6 7.6 0 0 1 11.3 3.7Z" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/><path class="night-star" d="M17.9 2.7 18.7 5l2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8.8-2.3Z"/>',
    mac: '<path d="M5 5.2h14a1.4 1.4 0 0 1 1.4 1.4v9H3.6v-9A1.4 1.4 0 0 1 5 5.2Zm.2 1.6v7.1h13.6V6.8H5.2ZM2.1 17h19.8c.6 0 .8.6.4 1l-.8.7c-.3.3-.7.4-1.1.4H3.6c-.4 0-.8-.1-1.1-.4l-.8-.7c-.4-.4-.2-1 .4-1Z"/>',
    music: '<path d="M10 6a1 1 0 0 1 .8-1l7-1.5A1 1 0 0 1 19 4.6v11.1c0 1.5-1.4 2.7-3.2 2.7-1.3 0-2.3-.7-2.3-1.7 0-1.4 1.5-2.6 3.2-2.6.2 0 .5 0 .7.1v-6l-5.9 1.3v8.3c0 1.5-1.4 2.7-3.2 2.7-1.3 0-2.3-.7-2.3-1.7 0-1.4 1.5-2.6 3.2-2.6.3 0 .5 0 .8.1V6Z"/>',
  };
  const symbol = (name) => `<svg class="glyph" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${symbols[name]}</svg>`;
  const listeners = new Set();
  let details, pending, timer, version = 0;

  function showDetails(data) {
    details = data;
    for (const listener of listeners) listener(data);
  }

  function refreshDetails() {
    if (pending || document.hidden) return;
    const issued = version;
    pending = fetch("/api/controls/devices", { headers: window.DOCKLY_AUTH(), cache: "no-store" })
      .then((response) => { if (!response.ok) throw Error(); return response.json(); })
      .then((data) => { if (issued === version) showDetails(data); })
      .catch(() => { if (issued === version) showDetails(undefined); })
      .finally(() => { pending = null; });
  }

  function watch(listener) {
    listeners.add(listener);
    if (details) listener(details);
    if (!timer) {
      refreshDetails();
      timer = setInterval(refreshDetails, 10000);
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) { clearInterval(timer); timer = null; }
    };
  }

  async function control(button, pathname, label, success) {
    if (api().preview || button.disabled || button.getAttribute("aria-busy") === "true") return;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    const done = api().feedback(label);
    try {
      const response = await fetch(`/api/controls/${pathname}`, { method: "POST", headers: window.DOCKLY_AUTH() });
      const data = await response.json();
      if (!response.ok || !data.ok) throw Error(data.detail || `Could not change ${label}.`);
      done(success(data), 2200);
    } catch (error) {
      done("");
      api().error(error.message || `Could not reach ${label}.`);
    } finally { button.disabled = false; button.removeAttribute("aria-busy"); }
  }

  W.audiocontrol = {
    title: "Sound bars", icon: "🔊", size: { w: 7, h: 3 }, fullWidth: true, live: true,
    mount(el, _options, { audio }) {
      el.classList.add("sound-bars");
      el.innerHTML = `<div class="sound-rows" role="group" aria-label="Sound bars" data-noswipe></div>`;
      const list = el.firstElementChild, rows = new Map();
      el._drawSoundBars = () => {
        const targets = audio.destinations();
        const selected = audio.current().id;
        targets.forEach(({ id, label, level, available, muted, group_muted: groupMuted }, index) => {
          let row = rows.get(id);
          if (!row) {
            const node = document.createElement("div");
            node.className = "sound-row";
            node.innerHTML = `<button type="button" class="sound-target">${symbol(id === "mac" ? "mac" : id === "music" ? "music" : "speaker")}<span></span></button>
              <input class="audio-slider" type="range" min="0" max="100" value="0" data-noswipe disabled><output></output>`;
            const [target, slider, output] = node.children;
            target.onclick = () => audio.choose(id);
            const drag = audio.bindSlider(slider, (value) => {
              slider.style.setProperty("--fill", `${value}%`);
              output.value = `${value}%`;
            }, id);
            row = { node, target, slider, output, drag };
            rows.set(id, row);
          }
          const { node, target, slider, output, drag } = row;
          if (list.children[index] !== node) list.insertBefore(node, list.children[index] || null);
          node.classList.toggle("selected", id === selected);
          target.querySelector("span").textContent = label;
          target.title = `Select ${label} for mute and gestures`;
          target.setAttribute("aria-pressed", String(id === selected));
          target.disabled = !available && id !== "mac";
          slider.setAttribute("aria-label", `Volume · ${label}`);
          slider.disabled = !available;
          output.title = groupMuted ? "Muted by All Music speakers" : "";
          if (!drag.busy()) {
            slider.value = level ?? 0;
            slider.style.setProperty("--fill", `${level ?? 0}%`);
            output.value = !available ? "Offline" : muted ? "Muted" : `${level}%`;
          }
        });
        const visible = new Set(targets.map(({ id }) => id));
        for (const [id, row] of rows) {
          if (!visible.has(id)) { row.drag.dispose(); row.node.remove(); rows.delete(id); }
        }
      };
      el._drawSoundBars();
      return () => { for (const row of rows.values()) row.drag.dispose(); };
    },
    update(_metrics, el) { el._drawSoundBars(); },
  };

  W.audiomute = {
    title: "Mute", icon: "🔇", size: { w: 2, h: 2 }, live: true, nativeButton: true,
    mount(el, _options, { audio }) {
      el.classList.add("btn", "control-toggle", "speaker-toggle");
      el.setAttribute("aria-label", "Mute");
      el.innerHTML = `<span class="icon" aria-hidden="true"><span class="app-ic">${symbol("speaker")}</span></span><span class="name">Mute</span>`;
      return audio.bindSpeaker(el);
    },
    update({ volume }, mute) {
      if (!volume) return;
      const label = volume.muted ? "Unmute" : "Mute";
      mute.setAttribute("aria-label", `${label} ${volume.label}`);
      mute.title = `${label} ${volume.label} · Hold to choose output`;
      mute.setAttribute("aria-pressed", String(!!volume.muted));
      const icon = volume.muted ? "muted" : "speaker";
      if (mute.dataset.icon !== icon) { mute.dataset.icon = icon; mute.querySelector(".app-ic").innerHTML = symbol(icon); }
      mute.querySelector(".name").textContent = label;
    },
  };

  W.bluetoothdevices = {
    title: "Bluetooth devices", icon: "🎧", size: { w: 5, h: 3 }, fullWidth: true,
    mount(el) {
      el.classList.add("controls-card", "bluetooth-card");
      el.innerHTML = `<header class="control-head"><span class="control-icon">${glyph("bluetooth")}</span><h2>Bluetooth</h2>
        <button type="button" class="control-link" aria-label="Bluetooth Settings">${glyph("settings")}</button></header>
        <div class="bluetooth-rows" data-noswipe><p>Looking for devices…</p></div>`;
      const settings = el.querySelector("button"), rows = el.querySelector(".bluetooth-rows");
      settings.onclick = () => control(settings, "settings/bluetooth", "Bluetooth Settings", () => "Opened Bluetooth Settings");
      let previous;
      return watch((data) => {
        settings.hidden = data?.mac === false;
        const serialized = JSON.stringify(data?.bluetooth);
        if (serialized === previous && rows.childNodes.length && data) return;
        previous = serialized;
        const devices = data?.bluetooth;
        rows.innerHTML = devices?.length ? devices.map(({ name, batteries }) => {
          const levels = Object.entries(batteries);
          return `<div class="bluetooth-device"><div><strong>${esc(name)}</strong>${levels.length === 0 ? "<small>Connected</small>" : ""}</div>
            <div class="device-batteries">${levels.map(([label, value]) => `<span class="device-charge${value <= 20 ? " low" : ""}" aria-label="${esc(label)} battery ${value}%">${label === "Battery" ? "" : `<small>${esc(label)}</small>`}${value}%</span>`).join("")}</div></div>`;
        }).join("") : `<p>${devices ? "No Bluetooth devices connected" : "Bluetooth information unavailable"}</p>`;
      });
    },
  };

  W.nightshift = {
    title: "Night Shift", icon: "🌙", size: { w: 2, h: 2 }, nativeButton: true,
    mount(button) {
      button.classList.add("btn", "control-toggle", "night-shift");
      button.setAttribute("aria-label", "Night Shift");
      button.disabled = true;
      button.innerHTML = `<span class="icon" aria-hidden="true"><span class="app-ic">${symbol("night")}</span></span>
        <span class="name">Night Shift</span>`;
      let state;
      button.onclick = () => {
        if (typeof state !== "boolean") {
          control(button, "settings/displays", "Displays", () => "Opened Displays on the Mac");
          return;
        }
        control(button, `night-shift?enabled=${!state}`, "Night Shift", (data) => {
          version++;
          showDetails({ ...details, night_shift: data.night_shift });
          return `Night Shift ${data.night_shift ? "on" : "off"}`;
        });
      };
      return watch((data) => {
        state = data?.night_shift;
        button.disabled = !data?.mac || button.getAttribute("aria-busy") === "true";
        if (typeof state === "boolean") button.setAttribute("aria-pressed", String(state));
        else button.removeAttribute("aria-pressed");
        button.title = typeof state === "boolean" ? "Night Shift" : "Manage Night Shift in Displays";
      });
    },
  };
})();
