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
          hero("clock", { seconds: true }),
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
        "ent-ytm": A("YT Music", "ic:ytmusic", "url", "https://music.youtube.com"),
        "ent-spotify": A("Spotify", "ic:spotify", "app", "spotify:"),
        "ent-netflix": A("Netflix", "ic:netflix", "url", "https://www.netflix.com"),
        "ent-appletv": A("Apple TV", "ic:appletv", "url", "https://tv.apple.com"),
        "ent-prime": A("Prime Video", "ic:prime", "url", "https://www.primevideo.com"),
      },
      pages: [{
        name: "Entertainment",
        widgets: [
          hero("mediacontrol"), side("clock", 0), side("weather", 2, city),
          ...bottom(["ent-yt", "ent-ytm", "ent-spotify", "ent-netflix", "ent-appletv", "ent-prime"]),
        ],
      }],
    },
    {
      key: "coding", name: "Coding", icon: "💻", hue: 210,
      desc: "Live Claude Code sessions, GitHub PRs + issues of your active repo, VS Code, Claude Code, terminal, GitHub; page 2: editor keys + music",
      actions: {
        "cod-vscode": A("VS Code", "ic:vscode", "app", "code"),
        "cod-claude": A("Claude Code", "ic:claude", "command", "wt claude"),
        "cod-github": A("GitHub", "ic:github", "url", "https://github.com"),
        "cod-claudeai": A("Claude.ai", "ic:claude", "url", "https://claude.ai"),
        "cod-palette": A("Palette", "ic:search", "hotkey", "ctrl+shift+p"),
        "cod-termtoggle": A("Terminal ⇄", "ic:window", "hotkey", "ctrl+`"),
        "cod-save": A("Save", "ic:save", "hotkey", "ctrl+s"),
        "cod-run": A("Run / Debug", "ic:run", "hotkey", "f5"),
        "cod-side": A("Sidebar", "ic:sidebar", "hotkey", "ctrl+b"),
        ...use("app-terminal", "sys-lock"),
      },
      pages: [
        {
          name: "Coding",
          widgets: [
            hero("claude", { count: 4, snippets: true }),
            { type: "github", x: 8, y: 0, w: 4, h: 4, opts: {} },          // open PRs + issues of the repo you're working in
            ...bottom(["cod-vscode", "cod-claude", "app-terminal", "cod-github", "cod-claudeai", "sys-lock"]),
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
      key: "productivity", name: "Productivity", icon: "📓", hue: 270,
      desc: "A big checklist, clock, focus timer and Notion, Calendar, Gmail, Drive, Slack, Meet",
      actions: {
        "pro-notion": A("Notion", "ic:notion", "app", "notion:"),
        "pro-cal": A("Calendar", "ic:calendar", "url", "https://calendar.google.com"),
        "pro-gmail": A("Gmail", "ic:gmail", "url", "https://mail.google.com"),
        "pro-drive": A("Drive", "ic:drive", "url", "https://drive.google.com"),
        "pro-slack": A("Slack", "ic:slack", "app", "slack:"),
        "pro-meet": A("Meet", "ic:meet", "url", "https://meet.google.com"),
      },
      pages: [{
        name: "Productivity",
        widgets: [
          hero("reminder", { title: "Today", icon: "✏️", items: ["Plan the day", "Reply to emails", "Review pull requests", "Deep work: 2 hours", "Weekly report"] }),
          side("clock", 0), side("timer", 2, { minutes: 25 }),
          ...bottom(["pro-notion", "pro-cal", "pro-gmail", "pro-drive", "pro-slack", "pro-meet"]),
        ],
      }, {
        name: "Calendar",
        widgets: [
          hero("calendar", { monday: false }),
          side("clock", 0), side("reminder", 2, { title: "Today", icon: "✏️", items: ["Plan the day", "Reply to emails"] }),
          ...bottom(["pro-cal", "pro-gmail", "pro-notion", "pro-meet", "pro-slack", "pro-drive"]),
        ],
      }],
    },
    {
      key: "system", name: "System & OS", icon: "🖥️", hue: 150,
      desc: "CPU, RAM, GPU, network, disks, processes + Task Manager, Settings, Files, Terminal, Lock, Sleep",
      actions: {
        "os-taskmgr": A("Task Manager", "ic:chart", "command", "taskmgr"),
        "os-settings": A("Settings", "ic:gear", "app", "ms-settings:"),
        "os-files": A("Files", "ic:folder", "command", "explorer"),
        ...use("app-terminal", "sys-lock", "sys-sleep"),
      },
      pages: [{
        name: "System",
        widgets: [
          { type: "cpu", x: 0, y: 0, w: 4, h: 2, opts: {} }, { type: "ram", x: 4, y: 0, w: 4, h: 2, opts: {} },
          { type: "gpu", x: 0, y: 2, w: 4, h: 2, opts: {} }, { type: "net", x: 4, y: 2, w: 4, h: 2, opts: {} },
          side("disk", 0), side("processes", 2),
          ...bottom(["os-taskmgr", "os-settings", "os-files", "app-terminal", "sys-lock", "sys-sleep"]),
        ],
      }],
    },
  ];
})();
