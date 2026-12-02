# How Dockly is built

```
 phone (browser / Android app)                      your PC
 +---------------------------+   HTTP + WebSocket   +------------------------------------------+
 | panel/  plain HTML/CSS/JS | -------------------> | agent/dockly (FastAPI, two ports)        |
 | draws the cards, sends    |   port 8765          |  phone app :8765  panel + token API      |
 | "run action a2"           | <------------------- |  admin app :8766  Settings + pairing     |
 +---------------------------+   layout, live data  |  (127.0.0.1 only, never exposed)         |
                                                    +------------------------------------------+
```

## The two ports (the most important design rule)
- **Phone port (8765)** serves the panel and a device-authenticated API. A paired phone can read its layout, fetch live data and **run an action by id**. It has **no route that edits settings or actions**, so a stolen phone cannot change what a button does.
- **Admin port (8766)** is always bound to `127.0.0.1`. It serves Settings, pairing and everything the phone port has (so the live preview works). It rejects cross-site requests (Host / Origin / `Sec-Fetch-Site` checks).

## Agent (`agent/dockly/`)
| Module | Job |
|---|---|
| `main.py` | Both web apps, auth, pairing, rate limits, routes, the WebSocket that streams live data |
| `config.py` | Loads and saves `config.json`, **validates every save** (`validate_settings`), builds the layout the phone may see (never commands) |
| `actions.py` | Runs a button: `url`, `app`, `command`, `browser`, `hotkey`, `media`, `system`. Focuses an open window before launching another |
| `browsers.py`, `browsertabs.py`, `winfocus.py` | Which browser is the default, jumping to an open tab or window |
| `nowplaying.py`, `media_mac.py`, `media_linux.py`, `webmedia.py`, `volume.py` | What's Playing and volume per operating system |
| `metrics.py`, `procs_fast.py`, `weather.py`, `github.py` | Live data for the cards |
| `claude_*.py` | Claude Code remote: sessions, approval hook, control |
| `cli.py`, `runner.py`, `paths.py` | The `dockly` command, the watchdog and tray icon, where files live |

## Panel (`panel/`) and Settings (`settings/`)
- `panel/panel.js` loads the layout, draws pages and routes live data to cards. `widgets.js` and `widgets-more.js` define the cards. `icons.js` holds the app logos. `haptics.js` handles the buzz and the click sound.
- `settings/settings.js` is the editor: palette, grid, inspector, Control Deck, pairing. `presets.js` holds the templates.
- A card is one object: `{ title, icon, size, fields?, mount(el, opts, ctx), update?(metrics, el) }`. `ctx.runAction(id)` runs a button on the PC.

## Private files
`agent/config.json`, `*.local.*`, `agent/dockly/local_*.py`, `private/` and `panel/logos.local/` are git-ignored and never packaged. CI fails if one is tracked.

## Tests (`tests/`)
`test_agent.py` covers auth, pairing, validation and actions through the real FastAPI apps. `test_cli.py` starts and stops a real agent. `test_repo_scripts.py` tests the pull request checks. `conftest.py` gives every run a throw-away config, so tests never touch yours.

## CI and releases
`.github/workflows/ci.yml` runs on every pull request; `pr-policy.yml` checks the pull request itself, using the scripts from `main`; `codeql.yml` scans for vulnerabilities; `publish.yml` builds and publishes a release when a `vX.Y.Z` tag is pushed. The pull request checks live in `scripts/` so you can run them yourself.
