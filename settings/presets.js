/* Starter templates for the Settings editor ("Templates" button).
   Every template follows the SAME layout as the Entertainment deck, so all your pages look like one app:

        +-----------------------------+--------------+
        |                             |   clock      |   hero  = the most important thing for that deck (8 x 4)
        |   HERO  (8 cols x 4 rows)   +--------------+   side  = two 4 x 2 cards
        |                             |   side card  |   bottom = six 2 x 2 app icons (or one wide card + two buttons)
        +--+--+--+--+--+--+-----------+--------------+
        |  |  |  |  |  |  |   six app icons (2 x 2)  |
        +--+--+--+--+--+--+--------------------------+

   The agent supplies macOS equivalents for built-in actions:
     app   "spotify:" / "notion:" ...  -> protocol links open the desktop app if installed
     url   https://...                 -> default browser (works everywhere)
     hotkey "ctrl+shift+p"             -> sent to whatever window is focused on the PC (needs pynput)
   Edit any button afterwards in the Control Deck tab. */
(function () {
  const A = (label, icon, kind, value) => ({ label, icon, kind, value });
  const btn = (id, x, y) => ({ type: "button", x, y, w: 2, h: 2, opts: { action: id } });
  const widget = (type, x, y, w, h = 2) => ({ type, x, y, w, h, opts: {} });
  const bottom = (ids) => ids.map((id, i) => btn(id, i * 2, 4));      // the app-icon row (y = 4)
  const hero = (type, opts = {}) => ({ type, x: 0, y: 0, w: 8, h: 4, opts });
  const side = (type, y, opts = {}) => ({ type, x: 8, y, w: 4, h: 2, opts });
  const city = { auto: true };   // weather follows this PC's location; change it in the widget settings
  // ONE definition per app/feature that appears in more than one template. Templates pick from here with use(...),
  // so changing an app (or its action) here changes it in every template. Weather's options are `city` above.
  const shared = {
    "sys-lock": A("Lock PC", "ic:lock", "system", "lock"),
    "sys-sleep": A("Sleep", "ic:moon", "system", "sleep"),
    "app-terminal": A("Terminal", "ic:terminal", "command", "wt"),
    "cod-vscode": A("VS Code", "ic:vscode", "app", "code"),
    "cod-github": A("GitHub", "ic:github", "url", "https://github.com"),
    "cod-claudeai": A("Claude.ai", "ic:claude", "url", "https://claude.ai"),
    "pro-gmail": A("Gmail", "ic:gmail", "gmail", ""),
    "app-teamviewer": A("TeamViewer", "ic:teamviewer", "teamviewer", ""),
    "app-whatsapp": A("WhatsApp", "ic:whatsapp", "whatsapp", ""),
    "ent-applemusic": A("Apple Music", "ic:applemusic", "url", "https://music.apple.com/"),
  };
  const use = (...ids) => Object.fromEntries(ids.map((id) => [id, shared[id]]));
  const sys = use("sys-lock", "sys-sleep");

  function systemPreset(mac) {
    const utilities = mac ? {
      "sys-diskutil": A("Disk Utility", "ic:harddrive", "app", "com.apple.DiskUtility"),
      "sys-console": A("Console", "ic:systemlog", "app", "com.apple.Console"),
    } : use("sys-lock", "sys-sleep");
    return {
      key: "system", name: "System", icon: "🖥️", hue: 150,
      desc: mac ? "CPU, memory, storage, GPU, network and top processes, with Mac utilities"
        : "CPU, memory, storage, GPU, network and top processes, with system shortcuts",
      actions: {
        "os-taskmgr": A("Task Manager", "ic:chart", "command", "taskmgr"),
        "os-settings": A("Settings", "ic:gear", "app", "ms-settings:"),
        "os-files": A("Files", "ic:folder", "command", "explorer"),
        ...use("app-terminal"), ...utilities,
      },
      pages: [{
        name: "System",
        widgets: [
          widget("processes", 0, 0, 5, 4),
          widget("cpu", 5, 0, 3), widget("ram", 8, 0, 4),
          widget("disk", 5, 2, 3), widget("gpu", 8, 2, 2), widget("net", 10, 2, 2),
          ...bottom(["os-taskmgr", "os-files", "os-settings", "app-terminal", ...Object.keys(utilities)]),
        ],
      }],
    };
  }

  window.DOCKLY_SYSTEM_PRESET = systemPreset;
  window.DOCKLY_PRESETS = [
    {
      key: "controls", name: "Controls", icon: "🎚️", hue: 222,
      desc: "Sound bars, mute, Night Shift, Bluetooth batteries, Brave and YouTube",
      actions: {
        "controls-sound": A("Sound", "ic:sound", "app", "x-apple.systempreferences:com.apple.Sound-Settings.extension"),
        "controls-displays": A("Displays", "ic:display", "app", "x-apple.systempreferences:com.apple.Displays-Settings.extension"),
        "controls-brave": A("Brave", "ic:brave", "app", "com.brave.Browser"),
        "controls-youtube": A("YouTube", "ic:youtube", "command", "/usr/bin/open -b com.brave.Browser -- https://www.youtube.com/"),
      },
      pages: [{
        name: "Controls",
        widgets: [widget("audiomute", 0, 0, 2), widget("nightshift", 2, 0, 2),
          btn("controls-sound", 4, 0), btn("controls-displays", 6, 0),
          btn("controls-brave", 8, 0), btn("controls-youtube", 10, 0),
          widget("audiocontrol", 0, 2, 7, 4), widget("bluetoothdevices", 7, 2, 5, 3)],
      }],
    },
    {
      key: "desk", name: "Main / Desk", icon: "🕰️", hue: 40, pageName: "Main",
      desc: "Clock, weather, focus timer, media, Gmail, WhatsApp, TeamViewer and Apple Music",
      actions: { ...sys, ...use("pro-gmail", "app-teamviewer", "app-whatsapp", "ent-applemusic") },
      pages: [{
        name: "Main",
        widgets: [
          { ...hero("clock", { seconds: true }), w: 6 },
          { ...side("weather", 0, city), x: 6, w: 3 },
          { ...side("timer", 0, { minutes: 25 }), x: 9, w: 3 },
          btn("pro-gmail", 6, 2), btn("app-teamviewer", 8, 2), btn("ent-applemusic", 10, 2),
          { type: "nowplaying", x: 0, y: 4, w: 6, h: 2, opts: {} },
          btn("app-whatsapp", 6, 4), btn("sys-lock", 8, 4), btn("sys-sleep", 10, 4),
        ],
      }],
    },
    {
      key: "entertainment", name: "Entertainment", icon: "🎬", hue: 340,
      desc: "What's Playing + Volume, clock, weather and your streaming apps",
      actions: {
        ...use("ent-applemusic"),
        ...use("ent-applemusic"),
        "ent-yt": A("YouTube", "ic:youtube", "url", "https://www.youtube.com"),
        "ent-whatsapp": A("WhatsApp", "ic:whatsapp", "url", "https://web.whatsapp.com"),
        "ent-spotify": A("Spotify", "ic:spotify", "app", "spotify:"),
        "ent-netflix": A("Netflix", "ic:netflix", "url", "https://www.netflix.com"),
        "ent-appletv": A("Apple TV", "ic:appletv", "url", "https://tv.apple.com"),
        "ent-prime": A("Prime Video", "ic:prime", "url", "https://www.primevideo.com"),
      },
      pages: [{
        name: "Entertainment",
        widgets: [
          hero("mediacontrol"), { ...side("clock", 0), w: 2 }, btn("ent-applemusic", 10, 0), side("weather", 2, city),
          ...bottom(["ent-yt", "ent-whatsapp", "ent-spotify", "ent-netflix", "ent-appletv", "ent-prime"]),
        ],
      }],
    },
    {
      key: "coding", name: "Coding", icon: "💻", hue: 210,
      desc: "Live Claude Code sessions, GitHub PRs + commits of your active repo, VS Code, terminal, GitHub, Claude.ai; page 2: editor keys + music",
      actions: {
        "cod-palette": A("Palette", "ic:search", "hotkey", "ctrl+shift+p"),
        "cod-termtoggle": A("Terminal ⇄", "ic:window", "hotkey", "ctrl+`"),
        "cod-save": A("Save", "ic:save", "hotkey", "ctrl+s"),
        "cod-run": A("Run / Debug", "ic:run", "hotkey", "f5"),
        "cod-side": A("Sidebar", "ic:sidebar", "hotkey", "ctrl+b"),
        ...use("cod-vscode", "cod-github", "cod-claudeai", "app-terminal", "sys-lock", "sys-sleep"),
      },
      pages: [
        {
          name: "Coding",
          widgets: [
            hero("claude", { count: 4, snippets: true }),
            { type: "github", x: 8, y: 0, w: 4, h: 4, opts: {} },          // open PRs + latest commits of the repo you're working in
            ...bottom(["cod-vscode", "app-terminal", "cod-github", "cod-claudeai", "sys-lock", "sys-sleep"]),
          ],
        },
        {
          name: "Editor keys",
          widgets: [
            hero("mediacontrol"), side("cpu", 0), side("ram", 2),
            ...bottom(["cod-palette", "cod-termtoggle", "cod-save", "cod-run", "cod-side", "sys-lock"]),
          ],
        },
      ],
    },
    {
      key: "claude", name: "Claude Code", icon: "🤖", hue: 20,
      desc: "All your Claude Code agents at a glance: tap one to open it, answer permission requests from the phone, see usage per session, start or fork sessions with the model and effort you choose",
      actions: { ...use("cod-vscode", "cod-claudeai", "cod-github", "app-terminal", "sys-lock", "sys-sleep") },
      pages: [
        {
          name: "Agents",
          widgets: [
            hero("ccagents", { count: 4, snippets: true }),               // every running session; tap = open its window
            side("ccapprove", 0),                                          // Allow / Allow for session / Deny
            side("ccusage", 2),                                            // 5-hour and weekly tokens
            ...bottom(["cod-vscode", "app-terminal", "cod-github", "cod-claudeai", "sys-lock", "sys-sleep"]),
          ],
        },
        {
          name: "New session",
          widgets: [
            hero("cclaunch"),                                              // folder, model, effort, permissions, first message
            side("ccapprove", 0),
            side("ccusage", 2),
            ...bottom(["cod-vscode", "app-terminal", "cod-github", "cod-claudeai", "sys-lock", "sys-sleep"]),
          ],
        },
      ],
    },
    {
      key: "gaming", name: "Gaming", icon: "🎮", hue: 290,
      desc: "GPU / CPU / memory hero, play-time timer, K/D/A tracker, plus Steam, Discord, Epic, Game Bar, Twitch and a clip hotkey; page 2: GPU temperature, VRAM, ping, win / loss streak and respawn timers",
      actions: {
        "gam-steam": A("Steam", "ic:gamepad", "app", "steam:"),
        "gam-discord": A("Discord", "ic:discord", "app", "discord:"),
        "gam-epic": A("Epic Games", "ic:epic", "app", "com.epicgames.launcher:"),
        "gam-bar": A("Game Bar", "ic:apps", "hotkey", "win+g"),
        "gam-clip": A("Save clip", "ic:save", "hotkey", "win+alt+g"),
        "gam-twitch": A("Twitch", "ic:twitch", "url", "https://www.twitch.tv"),
        "gam-mute": A("Mute", "ic:mute", "media", "mute"),
        ...use("sys-lock"),
      },
      pages: [
        {
          name: "Gaming",
          widgets: [
            hero("sysmon"),                                                // GPU / CPU / Memory / Disks / Apps: tap to switch
            side("sessiontimer", 0), side("kda", 2),
            ...bottom(["gam-steam", "gam-discord", "gam-epic", "gam-bar", "gam-clip", "gam-twitch"]),
          ],
        },
        {
          name: "Match",
          widgets: [
            hero("mediacontrol"),
            { type: "gputemp", x: 8, y: 0, w: 2, h: 2, opts: {} }, { type: "vram", x: 10, y: 0, w: 2, h: 2, opts: {} },
            { type: "winloss", x: 8, y: 2, w: 4, h: 2, opts: {} },
            ...bottom(["gam-mute", "gam-discord", "gam-clip", "gam-bar", "gam-steam", "sys-lock"]),
          ],
        },
      ],
    },
    {
      key: "codex", name: "Codex", icon: "⌘", hue: 215,
      desc: "Projects, live activity, recent chats, usage limits, and approvals",
      actions: {
        "codex-new": A("New chat", "ic:codex", "app", "codex://threads/new"),
        ...use("app-terminal"),
      },
      pages: [{
        name: "Codex",
        widgets: [
          hero("codex"), { ...side("codexlimits", 0), h: 4 },
          { ...btn("codex-new", 0, 4), w: 4 },
          { ...btn("app-terminal", 4, 4), w: 4 },
        ],
      }],
    },
    {
      key: "productivity", name: "Productivity", icon: "📓", hue: 270,
      desc: "A big checklist, clock, focus timer and Notion, Calendar, Gmail, Drive, Teams, Outlook",
      actions: {
        "pro-notion": A("Notion", "ic:notion", "app", "notion:"),
        "pro-cal": A("Calendar", "ic:calendar", "url", "https://calendar.google.com"),
        ...use("pro-gmail"),
        "pro-drive": A("Drive", "ic:drive", "url", "https://drive.google.com"),
        "pro-teams": A("Teams", "ic:teams", "url", "https://teams.microsoft.com"),
        "pro-outlook": A("Outlook", "ic:outlook", "url", "https://outlook.office.com/mail/"),
      },
      pages: [{
        name: "Productivity",
        widgets: [
          hero("reminder", { title: "Today", icon: "✏️", items: ["Plan the day", "Reply to emails", "Review pull requests", "Deep work: 2 hours", "Weekly report"] }),
          side("clock", 0), side("timer", 2, { minutes: 25 }),
          ...bottom(["pro-notion", "pro-cal", "pro-gmail", "pro-drive", "pro-teams", "pro-outlook"]),
        ],
      }, {
        name: "Calendar",
        widgets: [
          hero("calendar", { monday: false }),
          side("clock", 0), side("reminder", 2, { title: "Today", icon: "✏️", items: ["Plan the day", "Reply to emails"] }),
          ...bottom(["pro-cal", "pro-gmail", "pro-notion", "pro-outlook", "pro-teams", "pro-drive"]),
        ],
      }],
    },
    {
      key: "system-overview", name: "System & OS", icon: "🖥️", hue: 150,
      desc: "Everything at once: CPU graph + cores, Memory, GPU, busiest apps, Network, Disks and this PC. Tap a tile for the full view. Task Manager, Settings, Files, Terminal, Lock, Sleep below",
      actions: {
        "os-taskmgr": A("Task Manager", "ic:chart", "command", "taskmgr"),
        "os-settings": A("Settings", "ic:gear", "app", "ms-settings:"),
        "os-files": A("Files", "ic:folder", "command", "explorer"),
        ...use("app-terminal", "sys-lock", "sys-sleep"),
      },
      pages: [{
        name: "System",
        widgets: [
          { type: "sysdash", x: 0, y: 0, w: 12, h: 5, opts: {} },   // CPU, Memory, GPU, apps, network, disks, this PC: all at once; tap a tile for the full view
          ...["os-taskmgr", "os-settings", "os-files", "app-terminal", "sys-lock", "sys-sleep"].map((id, i) => ({ type: "button", x: i * 2, y: 5, w: 2, h: 1, opts: { action: id } })),   // slim button strip
        ],
      }],
    },
    systemPreset(false),
  ];
})();
