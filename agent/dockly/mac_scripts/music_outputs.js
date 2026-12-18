function run(args) {
  const music = Application("com.apple.Music");
  if (!music.running()) return JSON.stringify({ devices: [] });

  const devices = [];
  for (const device of music.currentAirPlayDevices()) {
    if (!device.available() || !device.supportsAudio() || device.kind() === "computer") continue;
    const name = device.name();
    let address = "";
    try { address = device.networkAddress() || ""; } catch {}
    const identity = address && address !== "00:00:00:00:00:00" ? `address:${address}` : `device:${device.id()}:${name}`;
    devices.push({ device, identity, name });
  }
  const [operation, identity, value] = args;
  let previousLevel = null;
  let blockedByGroup = false;
  if (operation !== "read") {
    if (!devices.length) return JSON.stringify({ devices: [], unavailable: true });
    if (operation === "group-mute") {
      music.mute = value === "on";
    } else if (operation === "group-level" || operation === "group-restore") {
      const restore = operation === "group-restore" ? JSON.parse(value) : null;
      const level = restore ? restore.level : Number(value);
      music.soundVolume = level;
      if (level > 0 && music.mute()) music.mute = false;
      if (restore) {
        for (const { device, identity } of devices) {
          const previous = restore.speakers[identity];
          if (typeof previous === "number" && device.soundVolume() !== previous) device.soundVolume = previous;
        }
      }
    } else if (operation === "speaker-level" || operation === "speaker-mute") {
      const matches = devices.filter((entry) => entry.identity === identity);
      if (matches.length !== 1) return JSON.stringify({ unavailable: true });
      const { device } = matches[0];
      previousLevel = device.soundVolume();
      if (operation === "speaker-level") {
        device.soundVolume = Number(value);
      } else {
        const request = JSON.parse(value);
        const on = request.mute === "on" || (request.mute === "toggle" && previousLevel > 0);
        blockedByGroup = (request.mute === "toggle" || !on)
          && (music.mute() || (request.groupMute && music.soundVolume() === 0));
        if (!blockedByGroup) {
          const level = on ? 0 : request.level ?? (previousLevel === 0 ? request.restore : null);
          if (level !== null) device.soundVolume = level;
        }
      }
    }
  }
  return JSON.stringify({
    level: music.soundVolume(), muted: music.mute(), previous_level: previousLevel, blocked_by_group: blockedByGroup,
    devices: devices.map(({ device, identity, name }) => {
      let level = null;
      try { level = device.soundVolume(); } catch {}
      return { identity, name, level };
    }),
  });
}
