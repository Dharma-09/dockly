# Changelog

## 1.0.0 (first public release)

Dockly turns an old phone into a desk dashboard and control deck for your PC.

**Dashboard**
- Flip clock (default) or classic digits, weather that follows your PC's location, month calendar, sand-timer focus timer, checklists
- Interactive System monitor (CPU per core, Memory, GPU, Disks, Apps), battery and network cards
- What's Playing with progress scrubbing, skip, shuffle/repeat and a vertical volume slider; next/previous for YouTube in the browser
- Claude Code sessions card (working / needs you / done) and a GitHub card (open PRs with review and CI status, latest commits)

**Control Deck**
- App buttons that jump to the window or browser tab that is already open (long-press opens a new one), plus hotkeys, media keys, lock and sleep
- Safer sleep (no replayed requests after wake)

**Templates and editor**
- Five templates (Desk, Entertainment, Coding, Productivity, System), drag-and-resize grid editor, multiple pages, themes, live preview, undo/redo
- Your edits to a template page are remembered as your own template defaults
- The editor refuses to overwrite a newer layout with an out-of-date page

**Connecting**
- One-time QR pairing over Wi-Fi, USB (adb) or Tailscale; per-phone device tokens that can be revoked
- Start at Windows login (`dockly autostart`), single instance, one `dockly` command

**Performance**
- Fast process listing, cached volume and session reads, no endless animations or blur on the phone, haptic taps

**Docs**
- GitHub Pages guide, README, SECURITY.md, CONTRIBUTING.md, issue and PR templates, CI
