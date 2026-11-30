<p align="center"><img src="panel/brand/dockly-512.png" width="128" alt="Dockly logo"></p>

# Dockly: turn an old phone into a desk dashboard + control deck for your PC

<p align="center">
  <a href="https://dharma-09.github.io/dockly/"><img src="docs/img/social-preview.png" alt="Dockly: an old phone as a desk dashboard and control deck" width="820"></a>
</p>

<p align="center">
  <a href="https://github.com/Dharma-09/dockly/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Dharma-09/dockly?style=social"></a>
  <a href="https://github.com/Dharma-09/dockly/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Dharma-09/dockly?color=4f9dff"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Windows" src="https://img.shields.io/badge/PC-Windows%2010%2F11-0078d4">
  <img alt="No cloud, no account" src="https://img.shields.io/badge/cloud-none-3ddc97">
</p>

**Put a spare phone on your desk and see everything at a glance: the time, weather, what's playing, your PC's CPU and memory, your Claude Code sessions and GitHub pull requests. Tap its big buttons to open apps, switch windows, control the volume, lock or sleep your PC.** Free, no account, nothing leaves your network.

A free Stream Deck alternative: an old phone dashboard for your PC, with a built-in Claude Code monitor.

<p align="center"><img src="docs/img/dockly-demo.gif" width="820" alt="A short tour of Dockly: pages, volume slider, Claude sessions, calendar, system monitor"></p>
<p align="center"><a href="docs/img/dockly-demo.mp4"><b>▶ Watch the demo video (MP4, about 1 MB)</b></a></p>

<p align="center">
  <img src="docs/img/panel-coding-coding.png" width="49%" alt="Coding page"> <img src="docs/img/panel-system-system.png" width="49%" alt="System page">
</p>
<p align="center">
  <img src="docs/img/panel-entertainment-entertainment.png" width="49%" alt="Entertainment page"> <img src="docs/img/panel-productivity-calendar.png" width="49%" alt="Calendar page">
</p>

## Download and install

**You need:** a Windows 10/11 PC with [Python 3.10 or newer](https://www.python.org/downloads/) (tick "Add Python to PATH" when installing), and a phone (any old iPhone or Android).

1. **Download Dockly:** click **Code -> Download ZIP** on this page and unzip it, or run `git clone https://github.com/Dharma-09/dockly`.
2. **Start it:** open the folder and double-click **`dockly.bat`**. The first time it sets everything up by itself (about a minute), then opens the Settings page.
3. **Pick a look:** in Settings press **Templates**, choose one (Desk, Entertainment, Coding, Productivity or System) and press **Save**.
4. **Connect your phone:** open the **Connect phone** tab, switch on **Allow phone over Wi-Fi** and press **Save & restart Dockly** (Wi-Fi is off until you allow it). Then scan the QR code with the phone's camera (phone and PC on the same Wi-Fi). On an iPhone, tap Share -> **Add to Home Screen** for a full-screen app.

That's it. Prefer pictures? There is a step-by-step **[guide with screenshots](https://dharma-09.github.io/dockly/)**.

## Everyday use

| Command | What it does |
|---|---|
| `dockly` | Start Dockly in this window (Ctrl+C stops it) |
| `dockly start` / `dockly stop` | Run it hidden in the background / stop it |
| `dockly status` | Is it running? Is auto-start on? |
| `dockly autostart` | Start Dockly automatically when you log in to Windows |
| `dockly noautostart` | Turn that off |

Open a terminal in the Dockly folder and type these (in PowerShell type `.\dockly`). Settings is always at `http://127.0.0.1:8766/settings/` on your PC.

## What you get

| | |
|---|---|
| **Dashboard** | A flip clock (or classic digits), weather for where you are (a live sky: clouds drift by, rain and snow fall, a moon and stars at night), a month calendar like the iPhone one, a sand-timer focus timer and checklists |
| **System monitor** | The **System** template shows everything at once: a CPU graph with every core, your busiest apps, Memory, GPU, Network, Disks and battery. Tap a tile for a full-screen view, tap again to go back |
| **What's Playing** | Spotify, YouTube, VLC and more: drag the progress bar, skip, shuffle, repeat, and slide the volume up and down. Next/previous work for YouTube videos in your browser too. With two players open (Spotify and YouTube, say) the card becomes a **stack**: dots show how many, swipe sideways to pick which one you control, and starting one pauses the other. A **Playlists** button lists your Spotify and YouTube playlists (add them in the card's options) and plays one on the PC |
| **App buttons** | Tap an app or website: if it's already open Dockly jumps straight to it, otherwise it opens. **Long-press** to open a new window or tab. Also hotkeys, media keys, lock and sleep |
| **Claude Code sessions** | See which Claude Code sessions are working, which need you, and what Claude said last |
| **Claude Code control** | The **Claude Code** template: every agent with its model and how full its context is, tokens used per session / last 5 hours / last 7 days, tap an agent to read its conversation (messages, tools used, model, context, branch) and open, fork or stop it, answer Claude's permission requests from the phone (Allow / Allow for session / Deny), and start or fork background sessions with the model, effort and permission mode you pick. Approving and starting are **on by default** for phones you paired (switch either off in Settings -> Look); Dockly adds its one hook entry to Claude Code when it starts, with a backup |
| **GitHub** | Open pull requests (with review and CI status) and the latest commits of the repo you are working on |
| **Control who can do what** | Each paired phone can be Full control, Buttons only (no commands or hotkeys) or View only, can forget itself after idle days, and a Recent activity list shows what was pressed. Dockly runs under a watchdog with a tray icon, so a crash is restarted |
| **Your own layout** | Drag and resize cards, add pages (swipe left / right or up / down to change; the page name shows above the dots), change colours, pick **Liquid glass** cards (Apple-style frosted glass over a moving colour backdrop, with a transparency slider), undo and redo, live preview |
| **Gentle on batteries** | No cloud and light on both the PC and the phone: files are compressed, the live feed only sends what changed (about 1 KB/s), the PC only measures what a card on screen needs, and the phone stops drawing when its screen is off. Optional dimming when idle and a **Battery saver** switch |

## Connect your phone

| Way | Best for | How |
|---|---|---|
| **Wi-Fi** | Easiest | Settings -> **Connect phone** -> scan the QR code |
| **Tailscale** | Use it from anywhere (mobile data, office Wi-Fi) | Install [Tailscale](https://tailscale.com) on the PC and the phone, then use the Tailscale link or QR in the same tab |
| **USB cable** (Android) | No Wi-Fi at all | Turn on USB debugging, plug in, run `scripts\usb.ps1`, open the USB link |

A QR code works once and expires after 10 minutes. To remove a phone, or sign every phone out, use Settings -> Connect phone.

## Make it yours

- **Templates:** Settings -> **Templates** -> **Add** keeps your pages, **Replace** starts fresh. Whatever you change on a page is remembered as your version of that template.
- **Buttons:** open the **Control Deck** tab to add or edit buttons (open a website, start an app, press a hotkey, lock or sleep the PC). Each button has a **Test** button.
- **Weather:** by default it follows your PC's location. Turn that off in the widget's options to pick a city. The card shows day or night and animates the sky; untick **Animated sky** in the card's options for a still picture.
- **GitHub card:** install the [GitHub CLI](https://cli.github.com) and run `gh auth login` once. The card then shows the repo of your latest Claude Code session, or any repo you type in.

## Privacy

Everything runs on your own PC and network: no account, no cloud, no tracking. The weather card is fetched by your PC from [Open-Meteo](https://open-meteo.com), and when it follows your PC's location it asks a public IP-location service (ipwho.is, ipapi.co as a backup) for your city: turn that off in the card's options and pick a city to avoid it. The GitHub card uses your own `gh` login. Only pair phones on networks you trust, or use Tailscale. Details in [SECURITY.md](SECURITY.md).

## Problems?

- **The phone can't connect:** are the phone and PC on the same Wi-Fi? Is Wi-Fi mode on in Settings (then Save and restart Dockly)? Allow port 8765 if Windows Firewall asks. Or use Tailscale.
- **Weather says "unavailable":** your PC needs internet. Reload the phone page.
- **GitHub card is empty:** install the GitHub CLI and run `gh auth login`.
- **A button does nothing:** try its **Test** button in the Control Deck tab.
- **Lost a phone?** Settings -> Connect phone -> remove it, or **Sign out ALL phones**.

Found a bug or have an idea? [Open an issue](https://github.com/Dharma-09/dockly/issues/new/choose).

## Star history

<a href="https://star-history.com/#Dharma-09/dockly&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Dharma-09/dockly&type=Date&theme=dark" />
    <img alt="Star history chart for Dharma-09/dockly" src="https://api.star-history.com/svg?repos=Dharma-09/dockly&type=Date" />
  </picture>
</a>

If Dockly is useful to you, a ⭐ helps others find it.

## Contributing and license

Want to help? Read [CONTRIBUTING.md](CONTRIBUTING.md) (good first contributions: a new card, a template or an app logo) and the [Code of Conduct](CODE_OF_CONDUCT.md). Dockly is free software under the [MIT License](LICENSE).
