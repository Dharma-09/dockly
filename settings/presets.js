/* Starter templates for the Settings editor ("Templates" button).
   Every template follows the SAME layout as the Entertainment deck, so all your pages look like one app:

        +-----------------------------+--------------+
        |                             |   clock      |   hero  = the most important thing for that deck (8 x 4)
        |   HERO  (8 cols x 4 rows)   +--------------+   side  = two 4 x 2 cards
        |                             |   side card  |   bottom = six 2 x 2 app icons (or one wide card + two buttons)
        +--+--+--+--+--+--+-----------+--------------+
        |  |  |  |  |  |  |   six app icons (2 x 2)  |
        +--+--+--+--+--+--+--------------------------+

   Actions run on the PC, so values here are Windows-first:
     app   "spotify:" / "notion:" ...  -> protocol links open the desktop app if installed
     url   https://...                 -> default browser (works everywhere)
     hotkey "ctrl+shift+p"             -> sent to whatever window is focused on the PC (needs pynput)
   Edit any button afterwards in the Control Deck tab. */
(function () {
  const A = (label, icon, kind, value) => ({ label, icon, kind, value });
  const btn = (id, x, y) => ({ type: "button", x, y, w: 2, h: 2, opts: { action: id } });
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
  };
  const use = (...ids) => Object.fromEntries(ids.map((id) => [id, shared[id]]));
  const sys = use("sys-lock", "sys-sleep");

  window.DOCKLY_PRESETS = [
    {
      key: "desk", name: "Main / Desk", icon: "🕰️", hue: 40, pageName: "Main",
      desc: "Big clock, weather, focus timer, What's Playing and quick Lock / Sleep",
      actions: { ...sys },
      pages: [{
        name: "Main",
        widgets: [
          hero("clock"),
          side("weather", 0, city),
          side("timer", 2, { minutes: 25 }),
          { type: "nowplaying", x: 0, y: 4, w: 8, h: 2, opts: {} },
          btn("sys-lock", 8, 4), btn("sys-sleep", 10, 4),
        ],
      }],
    },
    {
      key: "entertainment", name: "Entertainment", icon: "🎬", hue: 340,
      desc: "What's Playing + Volume, clock, weather and your streaming apps",
      actions: {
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
          hero("mediacontrol"), side("clock", 0), side("weather", 2, city),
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
      key: "streaming", name: "Streaming", icon: "🎙️", hue: 0,
      desc: "For streaming with OBS: CPU / GPU monitor, clock, upload speed, and buttons for record, stream, three scenes and mic mute. Set the same hotkeys in OBS -> Settings -> Hotkeys",
      actions: {
        // OBS has no default hotkeys: these are the keys the description asks you to set in OBS -> Settings -> Hotkeys
        "str-record": A("Record", "⏺️", "hotkey", "ctrl+alt+r"),
        "str-stream": A("Go live", "ic:obs", "hotkey", "ctrl+alt+s"),
        "str-scene1": A("Scene 1", "1️⃣", "hotkey", "ctrl+alt+1"),
        "str-scene2": A("Scene 2", "2️⃣", "hotkey", "ctrl+alt+2"),
        "str-scene3": A("Scene 3", "3️⃣", "hotkey", "ctrl+alt+3"),
        "str-mic": A("Mute mic", "🎙️", "hotkey", "ctrl+alt+m"),
      },
      pages: [{
        name: "Streaming",
        widgets: [
          hero("sysmon"),                                                  // watch CPU / GPU while live
          side("clock", 0),
          side("net", 2),                                                  // upload speed matters when streaming
          ...bottom(["str-record", "str-stream", "str-scene1", "str-scene2", "str-scene3", "str-mic"]),
        ],
      }],
    },
    {
      key: "productivity", name: "Productivity", icon: "📓", hue: 270,
      desc: "A big checklist, clock, focus timer and Notion, Calendar, Gmail, Drive, Teams, Outlook",
      actions: {
        "pro-notion": A("Notion", "ic:notion", "app", "notion:"),
        "pro-cal": A("Calendar", "ic:calendar", "url", "https://calendar.google.com"),
        "pro-gmail": A("Gmail", "ic:gmail", "url", "https://mail.google.com"),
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
      key: "system", name: "System & OS", icon: "🖥️", hue: 150,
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
  ];
})();
