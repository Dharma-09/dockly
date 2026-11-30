<p align="center"><img src="panel/brand/dockly-512.png" width="128" alt="Dockly logo"></p>

# 📱 Dockly — turn an old phone into a desk dashboard + control deck for your PC

<p align="center">
  <a href="https://dharma-09.github.io/dockly/"><img src="docs/img/social-preview.png" alt="Dockly: an old phone as a desk dashboard and control deck" width="820"></a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Python 3.10+" src="https://img.shields.io/badge/python-3.10%2B-3776ab">
  <img alt="Windows first" src="https://img.shields.io/badge/PC-Windows-0078d4">
  <img alt="No cloud, no account" src="https://img.shields.io/badge/cloud-none-3ddc97">
  <a href="https://dharma-09.github.io/dockly/"><img alt="Guide" src="https://img.shields.io/badge/guide-GitHub%20Pages-8c89ff"></a>
</p>

**Live stats, what's playing, app launchers, Claude Code sessions and GitHub PRs on a spare phone, plus one-tap control of your PC.** Open source, runs on your own network, no cloud and no account.

<p align="center"><img src="docs/img/dockly-demo.gif" width="820" alt="A short tour of Dockly: pages, volume slider, Claude sessions, calendar, system monitor"></p>

<p align="center">
  <img src="docs/img/panel-coding-coding.png" width="49%" alt="Coding page"> <img src="docs/img/panel-system-system.png" width="49%" alt="System page">
</p>
<p align="center">
  <img src="docs/img/panel-entertainment-entertainment.png" width="49%" alt="Entertainment page"> <img src="docs/img/panel-productivity-calendar.png" width="49%" alt="Calendar page">
</p>

## Quick start

You need a PC running **Windows 10/11** and **Python 3.10+**, plus a phone (any old iPhone or Android).

```
git clone https://github.com/Dharma-09/dockly
cd dockly
dockly.bat          # first run creates the Python environment and installs everything, then starts Dockly
```

1. Dockly opens its **Settings** page at `http://127.0.0.1:8766/settings/` (this PC only).
2. Press **Templates**, pick one (Desk, Entertainment, Coding, Productivity, System), then **Save**.
3. Open **Connect phone**, scan the **QR code** with the phone's camera (same Wi-Fi), and the panel appears. Add it to the Home Screen for a full-screen app.

Prefer a walkthrough with screenshots? Read the **[guide](https://dharma-09.github.io/dockly/)**.

### Run it with one command

```
dockly              run in this window (Ctrl+C stops it); first run sets up Python + packages
dockly start        run hidden in the background
dockly stop         stop it
dockly status       running? auto-start on?
dockly autostart    start hidden at every Windows login
dockly noautostart  turn that off
```
In PowerShell type `.\dockly`. On Git Bash, macOS or Linux use `./dockly.sh`. The log file is `agent/dockly.log`. Starting a second copy is harmless: it exits and says Dockly is already running.

## Features

| | |
|---|---|
| **Live dashboard** | Flip clock (or classic digits), weather that follows your PC's location, a month calendar like the iPhone one, a sand-timer focus timer, checklists |
| **System monitor** | One card you tap to switch between CPU (every core), Memory, GPU (NVIDIA), Disks and Apps; plus battery and network |
| **What's Playing** | Reads the Windows media session: Spotify, YouTube, VLC, Apple Music... Drag the progress bar, skip, shuffle/repeat, vertical volume slider. Next/previous even work for plain YouTube videos in the browser |
| **Control Deck** | Big app buttons. Tap = jump to the window or browser tab that is already open (no duplicate tabs), long-press = open a new one. Also hotkeys, media keys, lock and sleep |
| **Claude Code sessions** | Which of your Claude Code sessions are working, which need you, and what Claude said last. Read locally from `~/.claude/projects` |
| **GitHub card** | Open pull requests (review and CI status) and the latest commits of the repo you're working in, via your own `gh` login (Dockly never stores a token) |
| **Templates + editor** | Five ready-made templates, a drag-and-resize 12x6 grid editor, multiple pages, themes, live preview, undo/redo |
| **Made to idle** | No cloud, no accounts. Light on the PC (a few percent of one CPU core with a phone connected) and on the phone (no endless animations, no blur); optional idle dimming |
| **Feels good** | Haptic taps (Android vibration; iPhone with iOS 17.4+), dynamic-island style now-playing pill, three-finger mute |

## How it works

```
 +------------- PC --------------+            +--------- Phone ---------+
 | agent (FastAPI, port 8765)    |  USB: adb  | Dockly app / Safari     |
 |  /api/layout   (device auth)  |<--reverse--+  loads /panel/          |
 |  /ws  stats every second      |  or Wi-Fi  |  renders the widgets    |
 |  /api/action/{id}             |  or        |  a tap sends an action  |
 |  settings (127.0.0.1:8766)    |  Tailscale |  id, nothing else       |
 +-------------------------------+            +-------------------------+
```

A small Python agent runs on the PC. The phone shows a plain HTML/CSS/JS panel (no build step) that the agent serves. **Commands only live on the PC:** the phone just says "run action a2" and never sees what a2 does.

### Connecting the phone

| Way | Good for | How |
|---|---|---|
| **Wi-Fi** (same network) | Easiest | Settings -> Connect phone -> scan the QR |
| **Tailscale** | From any network (mobile data, office Wi-Fi) | Install [Tailscale](https://tailscale.com) on the PC and the phone, then use the Tailscale link and QR in Settings. Traffic is end-to-end encrypted |
| **USB** (Android) | No Wi-Fi at all | Enable USB debugging, run `scripts/usb.ps1` (or `usb.sh`), open the USB link |

The one-time pairing QR/code works once and expires after 10 minutes; the phone then keeps its own long-lived device token. Remove a phone, or sign all phones out, in Settings -> Connect phone.

### The Android app (optional)

A tiny Kotlin WebView app that is fullscreen, keeps the screen on and retries if the PC is offline. Open `android/` in Android Studio and press Run, or build an APK (*Build -> Build APK(s)*). First launch: scan the QR from Settings -> Connect phone.

## Privacy and security

- **Nothing leaves your network.** No cloud, no analytics, no account. The weather and GitHub widgets are fetched by the PC.
- **Two ports.** The phone port (8765) serves only the panel and the device-authenticated API. Settings and pairing live on `127.0.0.1:8766` and are never exposed.
- **Pairing** uses one-time codes; device tokens are stored hashed and can be revoked. Settings are validated on every save and the editor rejects saves from out-of-date pages.
- **Plain HTTP on your LAN.** Pair only on networks you trust, or use Tailscale. See [SECURITY.md](SECURITY.md) for the full model and how to report a problem.
- Files named `*.local.*`, `agent/config.json`, `agent/dockly.log` and the `private/` folder are git-ignored on purpose, for anything personal.

## Customize and extend

- **Layout tab:** add widgets, drag to move, drag the corner to resize, add pages (swipe on the phone).
- **Control Deck tab:** add buttons. Kinds: `url`, `app`, `command`, `hotkey`, `media`, `system`.
- **Your own widget:** add one object to `panel/widgets.js`; it appears in the editor on its own.
  ```js
  W.uptime = {
    title: "Uptime", icon: "⏱️", size: { w: 4, h: 2 },
    mount(el) { el.innerHTML = `<div class="label">Uptime</div><div class="big">–</div>`; },
    update(m, el) { el.querySelector(".big").textContent = Math.floor(m.uptime_s / 3600) + " h"; },
  };
  ```
- **Your own template:** add an entry to `settings/presets.js`.

```
dockly/
├── agent/                  PC side (Python)
│   ├── run.py              start here
│   └── dockly/             main.py (API + WebSocket), config.py, metrics.py, actions.py (Control Deck),
│                           nowplaying.py, volume.py, winfocus.py, browsertabs.py, webmedia.py (Windows),
│                           weather.py, github.py, claude_sessions.py, tailscale.py, procs_fast.py
├── panel/                  what the PHONE shows: index.html, panel.js, widgets.js, icons.js, haptics.js, panel.css
├── settings/               the layout editor + templates (settings.js, presets.js)
├── android/                Kotlin WebView app + QR pairing
├── scripts/                usb.ps1 / usb.sh (adb reverse), autostart.ps1 (login auto-start)
└── docs/                   the GitHub Pages guide
```

## API reference

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/layout` | device | widgets + action labels |
| GET | `/api/metrics` | device | one stats snapshot |
| WS | `/ws` | device | stats every second + live media updates |
| POST | `/api/action/{id}` | device | run a Control Deck action (`?new=1` = open a new window/tab) |
| GET | `/api/weather`, `/api/github` | device | fetched by the PC for the widgets |
| GET/PUT | `/api/settings` | admin port | read / save the config (saves carry a revision number) |
| GET | `/api/pair`, `/api/pair/qr.svg` | admin port | pairing links + QR |
| POST | `/api/pair/new` | admin port | new one-time pairing code |
| GET | `/pair?code=` | one-time code | pair a phone (sets the device cookie) |
| GET/DELETE | `/api/devices[/id]` | admin port | list / remove paired phones |
| POST | `/api/token/rotate` | admin port | sign out all phones |

## Troubleshooting

- **Phone can't connect:** same Wi-Fi? "Wi-Fi mode" on in Settings and saved, agent restarted, firewall allowing port 8765? Or use Tailscale.
- **Media/hotkey buttons do nothing:** `pip install pynput` (already in the requirements). Media info needs Windows 10/11.
- **GPU card empty:** only NVIDIA (`nvidia-smi`) is supported.
- **Weather says unavailable:** the PC needs internet. With "Use this PC's location" on, the city comes from your IP address; or pick a city.
- **GitHub card empty:** install the [GitHub CLI](https://cli.github.com) and run `gh auth login`.
- **Lost a phone?** Settings -> Connect phone -> remove it, or **Sign out ALL phones**.

More in the [guide's troubleshooting section](https://dharma-09.github.io/dockly/#troubleshooting).

## Roadmap

Windows is the first-class platform today. Ideas that would be great contributions: macOS and Linux support for media/window control, HTTPS with a pinned certificate for the Android app, a tray icon, OBS and Home Assistant widgets, a packaged `.exe` / winget install. See [CONTRIBUTING.md](CONTRIBUTING.md) and open an issue to discuss.

## Contributing

Dockly is small on purpose and easy to extend. Read [CONTRIBUTING.md](CONTRIBUTING.md); good first contributions are a new widget, a template or an app logo. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

MIT License, see [LICENSE](LICENSE).
