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

**Get started in a minute:** `git clone https://github.com/Dharma-09/dockly`, run `dockly.bat` (it sets up Python for you), then scan the QR code in Settings with your phone. Full walkthrough in the [guide](https://dharma-09.github.io/dockly/).

📖 **New here?** Read the guide in [`docs/`](docs/index.html) (served by GitHub Pages once published): how it works, quick start, pairing, templates, troubleshooting.

Dockly = **Re**use an old phone as a **Deck**: a small Python agent on your PC, a plain HTML/JS panel on the phone (no build step), and an optional Android app.

```
dockly/
├── agent/                 # PC side (Python)
│   ├── run.py             # start here
│   ├── requirements.txt
│   └── dockly/
│       ├── main.py        # API, WebSocket, static files
│       ├── config.py      # config.json: layout, actions, token
│       ├── metrics.py     # CPU/RAM/GPU/disk/net/processes
│       └── actions.py     # Control Deck actions (url/app/hotkey/media/system/command)
├── panel/                 # what the PHONE shows (HTML/CSS/JS)
│   ├── index.html  panel.css  panel.js
│   └── widgets.js         # widget registry — add new widgets here
├── settings/              # layout editor on the PC (drag/resize grid)
├── android/               # Kotlin fullscreen WebView app + QR pairing
└── scripts/usb.sh|ps1     # adb reverse for USB mode
```

---

## How it works

```
 ┌──────────── PC ────────────┐            ┌──────── Phone ────────┐
 │ agent (FastAPI :8765)      │  USB: adb  │ Dockly app (WebView)  │
 │  ├ /api/layout   (token)   │◄──reverse──┤  loads /panel/?token= │
 │  ├ /ws  metrics every 1s   │  or Wi-Fi  │  renders widgets      │
 │  ├ /api/action/{id}        │            │  taps → action id     │
 │  └ /settings  (localhost)  │            └───────────────────────┘
 └────────────────────────────┘
```
Security rule: **commands only live on the PC.** The phone just says "run action a2". It never sees what a2 does.

---

### Run it with one command (Windows)

```
dockly              run in this window (Ctrl+C stops it); first run sets up Python + packages
dockly start        run hidden in the background
dockly stop         stop it
dockly status       running? auto-start on?
dockly autostart    start hidden at every Windows login
dockly noautostart  turn that off
```

(In PowerShell type `.\dockly`.) These wrap `scripts/autostart.ps1`.

Log file: `agent/dockly.log`. Starting a second copy is harmless; it exits and says Dockly is already running.

## Step-by-step plan

### Phase 1 — Agent + panel in a browser (day 1) ✅ code included
1. Install Python 3.10+.
2. ```bash
   cd dockly
   python -m venv .venv
   # Windows: .venv\Scripts\activate    Mac/Linux: source .venv/bin/activate
   pip install -r agent/requirements.txt
   python agent/run.py
   ```
3. Settings opens at `http://127.0.0.1:8766/settings/` (admin port, this PC only; the phone uses port 8765). The **Live preview** at the bottom is exactly what the phone will show.
4. Learn the code in this order: `metrics.py` → `main.py` → `panel/panel.js` → `panel/widgets.js`.

### Phase 2 — Put it on the phone (day 2) ✅ code included
**Fastest test (no app):** turn on Wi-Fi mode in Settings → Connect phone, Save, restart the agent, then open the Wi-Fi URL in Chrome on the phone (same network). Allow port 8765 in your firewall if asked.

**USB mode (no Wi-Fi needed):**
1. On the phone: Settings → About → tap *Build number* 7× → Developer options → enable **USB debugging**.
2. Install [Android platform-tools](https://developer.android.com/tools/releases/platform-tools) (gives you `adb`).
3. Plug in the phone, accept the prompt, run `scripts/usb.sh` (or `scripts\usb.ps1`).
4. On the phone, open the USB URL from Settings → Connect phone.

### Phase 3 — Build the Android app (day 3–4) ✅ code included
1. Install Android Studio → *Open* the `android/` folder (it creates the Gradle wrapper for you).
2. Plug in the phone → ▶ Run. The app is fullscreen, keeps the screen on, and retries if the PC is offline.
3. First launch: **Scan QR** (from Settings → Connect phone) or paste the URL. Long-press the panel to change it later.
4. Build an APK: *Build → Build APK(s)*. Copy it to `scripts/dockly.apk` and the USB script installs it automatically.

### Phase 4 — Customize (ongoing) ✅ code included
- **Layout tab:** add widgets, drag to move, drag the corner to resize, multiple pages (swipe on the phone).
- **Control Deck tab:** add buttons. Kinds: `url`, `app`, `command`, `hotkey`, `media`, `system`.
- **Add your own widget:** add one object to `panel/widgets.js`:
  ```js
  W.uptime = {
    title: "Uptime",
    mount(el) { el.innerHTML = `<div class="label">Uptime</div><div class="big">–</div>`; },
    update(m, el) { el.querySelector(".big").textContent = Math.floor(m.uptime_s / 3600) + " h"; },
  };
  ```
  It appears in the editor automatically.

### Phase 5 — Hardening (next)
- [ ] **HTTPS on Wi-Fi** with a self-signed cert + certificate pinning in the Android app (`WebViewClient.onReceivedSslError` checks the cert fingerprint you got from the QR).
- [x] One-time pairing: the QR/code works once (10 min), the phone then gets its own long-lived device token (HttpOnly cookie, 1 year) - no re-scan after closing the app. Devices can be removed or all signed out in Settings. Tokens are stored hashed.
- [x] Separate admin port: settings/pairing live on `127.0.0.1:8766` only, the phone port (8765) has no settings routes. (v0.1.0)
- [x] Anti drive-by guard on admin (Host/Origin/Sec-Fetch-Site checks, JSON-only writes) + settings validation. (v0.1.0)
- [x] Rate-limit `/api/action` (20 per 10s). (v0.1.0)
- [ ] Run agent on boot: Task Scheduler (Windows), launchd (Mac), systemd user service (Linux) + a tray icon (`pystray`).

### Phase 6 — Feature roadmap (pick what you like)
| Feature | How |
|---|---|
| Now Playing | Windows: `winsdk` (GlobalSystemMediaTransportControls) · Linux: `playerctl` · Mac: `nowplaying-cli` |
| Volume slider | Windows: `pycaw` · Linux: `wpctl`/`pactl` · Mac: `osascript` |
| CPU temps | Windows: LibreHardwareMonitor web server · Linux: `psutil.sensors_temperatures()` |
| OBS controls | `obsws-python` (OBS WebSocket v5) |
| Home Assistant | REST API with a long-lived token stored in config |
| GitHub CI / PR widget | GitHub REST API with a PAT stored on the PC |
| Webhooks | `POST /api/webhook/{name}` → push value to a widget over the WebSocket |
| Calendar | parse an ICS URL on the agent |
| Package it | `pyinstaller --onefile agent/run.py` → single .exe, then a winget/Scoop manifest |
| GitHub Actions | build APK + exe on every tag and attach to a Release |

---

## API reference
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/layout` | token | widgets + action labels |
| GET | `/api/metrics` | token | one stats snapshot |
| WS | `/ws` | device cookie | stats every 1s + live media updates |
| POST | `/api/action/{id}` | token | run a Control Deck action |
| GET/PUT | `/api/settings` | admin port (8766) | read/save full config |
| GET | `/api/pair`, `/api/pair/qr.svg` | admin port (8766) | pairing URLs + QR |
| POST | `/api/pair/new` | admin port (8766) | new ONE-TIME pairing code |
| GET | `/pair?code=` | one-time code | pair a phone (sets the device cookie) |
| GET/DELETE | `/api/devices[/id]` | admin port (8766) | list / remove paired phones |
| POST | `/api/token/rotate` | admin port (8766) | sign out ALL phones |

Phones are identified by the `dockly_device` cookie set by `/pair?code=` (one-time). `x-dockly-token` / `?token=` still work for the editor's own preview.

## Troubleshooting
- **Phone can't connect over Wi-Fi:** same network? `lan_enabled` saved + agent restarted? Firewall allowing port 8765?
- **Media/hotkey buttons do nothing:** `pip install pynput`. On macOS, give your terminal *Accessibility* permission.
- **GPU widget empty:** only NVIDIA (`nvidia-smi`) for now.
- **Lost phone / leaked code?** Settings → Connect phone → remove the phone, or *Sign out ALL phones*. Pairing codes work once and expire after 10 minutes.
- **Run it:** `dockly` in a terminal at the project folder (or double-click `dockly.bat`; `./dockly.sh` in Git Bash). `dockly start` runs it hidden, `dockly stop` stops it, `dockly status` shows state.

MIT License, see [LICENSE](LICENSE).
