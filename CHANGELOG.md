# Changelog

## Unreleased

**Claude Code template (new)**
- Agents card: every running session with model, context fill and tokens used; tap one to open its window
- Usage card: tokens in the last 5 hours / 7 days (optional budgets), read from your own transcripts
- Approvals card: Claude's permission requests appear on the phone (Allow / Allow for this session / Deny) through Claude Code's PermissionRequest hook; if nobody answers, Claude asks in the terminal as before
- New session card and Fork button: start or fork a background session with a chosen model, effort and permission mode (never "bypass permissions"); stop background sessions from the phone
- Both phone powers are off by default; Settings -> Look asks before adding one hook entry to `~/.claude/settings.json` (backed up, removable)

**Hardening found by the new test pass**
- A model name starting with `-` could have been read as a command-line option; the launcher now refuses it
- Settings backups keep the first copy; a flood of fake requests is capped
- Every response now forbids framing and content sniffing; a test checks that every route demands a token and every admin route refuses other computers
- No more long harmless tracebacks in the log when a phone drops off Wi-Fi

- Fix: the Weather card showed "WX is not defined" (its drawing code was deleted by mistake)
- Fix: a damaged `config.json` was silently replaced by defaults; it is now kept as `config.broken-<time>.json`
- New: Settings -> Connect phone has a **Save & restart Dockly** button and explains that Wi-Fi is off by default
- Settings links opened from another page (chat, docs, mail) work again; the anti drive-by guard still blocks everything else cross-site
- New installs no longer accept the old reusable "token in the link" on the phone port
- Shows "Windows 11" instead of "Windows 10" on Windows 11
- Tests (pairing, auth, admin guard, validation, config safety) and an undefined-name lint now run in CI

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
