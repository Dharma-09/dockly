/* Starter templates for the Settings editor ("Templates" button).
   Each preset = pages (12x6 grid) + the Control Deck actions its buttons use.
   Actions run on the PC, so values here are Windows-first:
     app   "spotify:" / "notion:" ...  -> protocol links open the desktop app if installed
     url   https://...                 -> default browser (works everywhere)
     hotkey "ctrl+shift+p"             -> sent to whatever window is focused on the PC (needs pynput)
   Edit any button afterwards in the Control Deck tab. */
(function () {
  const A = (label, icon, kind, value) => ({ label, icon, kind, value });
  const btn = (id, x, y) => ({ type: "button", x, y, w: 2, h: 2, opts: { action: id } });
  // two rows of six 2x2 buttons starting at y=2 / y=4
  const row = (ids, y) => ids.map((id, i) => btn(id, i * 2, y));
  const media = {
    "med-prev": A("Previous", "ic:prev", "media", "prev"),
    "med-play": A("Play/Pause", "ic:playpause", "media", "playpause"),
    "med-next": A("Next", "ic:next", "media", "next"),
    "med-vdn": A("Vol -", "ic:voldown", "media", "voldown"),
    "med-vup": A("Vol +", "ic:volup", "media", "volup"),
    "med-mute": A("Mute", "ic:mute", "media", "mute"),
  };
  const sys = {
    "sys-lock": A("Lock PC", "ic:lock", "system", "lock"),
    "sys-sleep": A("Sleep", "ic:moon", "system", "sleep"),
  };

  window.DOCKLY_PRESETS = [
    {
      key: "coding", name: "Coding", icon: "💻", hue: 210,
      desc: "VS Code, Claude Code, terminal, GitHub + editor shortcuts",
      actions: {
        "cod-vscode": A("VS Code", "ic:vscode", "app", "code"),
        "cod-claude": A("Claude Code", "ic:claude", "command", "wt claude"),
        "cod-term": A("Terminal", "ic:terminal", "command", "wt"),
        "cod-github": A("GitHub", "ic:github", "url", "https://github.com"),
        "cod-claudeai": A("Claude.ai", "ic:claude", "url", "https://claude.ai"),
        "cod-local": A("localhost", "ic:globe", "url", "http://localhost:3000"),
        "cod-palette": A("Palette", "ic:search", "hotkey", "ctrl+shift+p"),
        "cod-termtoggle": A("Terminal ⇄", "ic:window", "hotkey", "ctrl+`"),
        "cod-save": A("Save", "ic:save", "hotkey", "ctrl+s"),
        "cod-run": A("Run / Debug", "ic:run", "hotkey", "f5"),
        "cod-side": A("Sidebar", "ic:sidebar", "hotkey", "ctrl+b"),
        "sys-lock": sys["sys-lock"],
      },
      pages: [{
        name: "Coding",
        widgets: [
          { type: "clock", x: 0, y: 0, w: 3, h: 2, opts: { seconds: true } },
          { type: "cpu", x: 3, y: 0, w: 3, h: 2, opts: {} },
          { type: "ram", x: 6, y: 0, w: 3, h: 2, opts: {} },
          { type: "timer", x: 9, y: 0, w: 3, h: 2, opts: { minutes: 25 } },
          ...row(["cod-vscode", "cod-claude", "cod-term", "cod-github", "cod-claudeai", "cod-local"], 2),
          ...row(["cod-palette", "cod-termtoggle", "cod-save", "cod-run", "cod-side", "sys-lock"], 4),
        ],
      }],
    },
    {
      key: "productivity", name: "Productivity", icon: "📓", hue: 270,
      desc: "Notion, Calendar, Gmail, Drive, Slack, Meet + notes and a focus timer",
      actions: {
        "pro-notion": A("Notion", "ic:notion", "app", "notion:"),
        "pro-cal": A("Calendar", "ic:calendar", "url", "https://calendar.google.com"),
        "pro-gmail": A("Gmail", "ic:gmail", "url", "https://mail.google.com"),
        "pro-drive": A("Drive", "ic:drive", "url", "https://drive.google.com"),
        "pro-slack": A("Slack", "ic:slack", "app", "slack:"),
        "pro-meet": A("Meet", "ic:meet", "url", "https://meet.google.com"),
        "pro-docs": A("Docs", "ic:docs", "url", "https://docs.google.com"),
        "sys-lock": sys["sys-lock"],
      },
      pages: [{
        name: "Productivity",
        widgets: [
          { type: "clock", x: 0, y: 0, w: 4, h: 2, opts: {} },
          { type: "weather", x: 4, y: 0, w: 4, h: 2, opts: { city: "London", lat: 51.51, lon: -0.13 } },
          { type: "timer", x: 8, y: 0, w: 4, h: 2, opts: { minutes: 25 } },
          { type: "reminder", x: 0, y: 2, w: 4, h: 4, opts: { title: "Today", icon: "✏️", items: ["Plan the day", "Reply to emails", "Review pull requests", "Deep work: 2 hours"] } },
          ...["pro-notion", "pro-cal", "pro-gmail", "pro-drive"].map((id, i) => btn(id, 4 + i * 2, 2)),
          ...["pro-slack", "pro-meet", "pro-docs", "sys-lock"].map((id, i) => btn(id, 4 + i * 2, 4)),
        ],
      }],
    },
    {
      key: "entertainment", name: "Entertainment", icon: "🎬", hue: 340,
      desc: "Now Playing card, YouTube, Spotify, Netflix, Twitch, Prime + media and volume keys",
      actions: {
        "ent-yt": A("YouTube", "ic:youtube", "url", "https://www.youtube.com"),
        "ent-ytm": A("YT Music", "ic:ytmusic", "url", "https://music.youtube.com"),
        "ent-spotify": A("Spotify", "ic:spotify", "app", "spotify:"),
        "ent-netflix": A("Netflix", "ic:netflix", "url", "https://www.netflix.com"),
        "ent-twitch": A("Twitch", "ic:twitch", "url", "https://www.twitch.tv"),
        "ent-prime": A("Prime Video", "ic:prime", "url", "https://www.primevideo.com"),
        ...media,
      },
      pages: [{
        name: "Entertainment",
        widgets: [
          { type: "clock", x: 0, y: 0, w: 6, h: 2, opts: {} },
          { type: "nowplaying", x: 6, y: 0, w: 6, h: 2, opts: {} },
          ...row(["ent-yt", "ent-ytm", "ent-spotify", "ent-netflix", "ent-twitch", "ent-prime"], 2),
          ...row(["med-prev", "med-play", "med-next", "med-vdn", "med-vup", "med-mute"], 4),
        ],
      }],
    },
    {
      key: "media", name: "Media Center", icon: "🎛️", hue: 330,
      desc: "One card for everything: cover, progress, prev/play/next, shuffle, repeat, volume + streaming apps",
      actions: {
        "ent-yt": A("YouTube", "ic:youtube", "url", "https://www.youtube.com"),
        "ent-ytm": A("YT Music", "ic:ytmusic", "url", "https://music.youtube.com"),
        "ent-spotify": A("Spotify", "ic:spotify", "app", "spotify:"),
        "ent-netflix": A("Netflix", "ic:netflix", "url", "https://www.netflix.com"),
        "ent-twitch": A("Twitch", "ic:twitch", "url", "https://www.twitch.tv"),
        "ent-prime": A("Prime Video", "ic:prime", "url", "https://www.primevideo.com"),
      },
      pages: [{
        name: "Media",
        widgets: [
          { type: "mediacontrol", x: 0, y: 0, w: 8, h: 4, opts: {} },
          { type: "clock", x: 8, y: 0, w: 4, h: 2, opts: {} },
          { type: "weather", x: 8, y: 2, w: 4, h: 2, opts: { city: "London", lat: 51.51, lon: -0.13 } },
          ...row(["ent-yt", "ent-ytm", "ent-spotify", "ent-netflix", "ent-twitch", "ent-prime"], 4),
        ],
      }],
    },
    {
      key: "system", name: "System & OS", icon: "🖥️", hue: 150,
      desc: "CPU, RAM, GPU, network, disks, processes + Task Manager, Settings, Lock, Sleep",
      actions: {
        "os-taskmgr": A("Task Manager", "ic:chart", "command", "taskmgr"),
        "os-settings": A("Settings", "ic:gear", "app", "ms-settings:"),
        "os-files": A("Files", "ic:folder", "command", "explorer"),
        "os-term": A("Terminal", "ic:terminal", "command", "wt"),
        ...sys,
      },
      pages: [{
        name: "System",
        widgets: [
          { type: "cpu", x: 0, y: 0, w: 4, h: 2, opts: {} },
          { type: "ram", x: 4, y: 0, w: 4, h: 2, opts: {} },
          { type: "gpu", x: 8, y: 0, w: 4, h: 2, opts: {} },
          { type: "net", x: 0, y: 2, w: 4, h: 2, opts: {} },
          { type: "disk", x: 4, y: 2, w: 4, h: 2, opts: {} },
          { type: "processes", x: 8, y: 2, w: 4, h: 2, opts: {} },
          ...row(["os-taskmgr", "os-settings", "os-files", "os-term", "sys-lock", "sys-sleep"], 4),
        ],
      }],
    },
    {
      key: "desk", name: "Desk Clock", icon: "🕰️", hue: 40,
      desc: "Big ambient clock, weather, focus timer, notes + 3 media buttons",
      actions: { "med-prev": media["med-prev"], "med-play": media["med-play"], "med-next": media["med-next"] },
      pages: [{
        name: "Desk",
        widgets: [
          { type: "clock", x: 0, y: 0, w: 8, h: 4, opts: { seconds: true } },
          { type: "weather", x: 8, y: 0, w: 4, h: 2, opts: { city: "London", lat: 51.51, lon: -0.13 } },
          { type: "timer", x: 8, y: 2, w: 4, h: 2, opts: { minutes: 25 } },
          { type: "notes", x: 0, y: 4, w: 8, h: 2, opts: { title: "Notes" } },
          btn("med-prev", 8, 4), btn("med-play", 10, 4),
        ],
      }],
    },
  ];
})();
