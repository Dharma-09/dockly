# Contributing to Dockly

Thanks for helping! Dockly is small on purpose: a Python agent, a plain HTML/CSS/JS panel (no build step) and a tiny Android WebView app.

## Run it
```
git clone https://github.com/Dharma-09/dockly
cd dockly
dockly.bat        # Windows: creates .venv, installs the requirements, starts the agent
```
Settings opens at http://127.0.0.1:8766/settings/ (this PC only). The phone panel is served on port 8765.

## Good first contributions
- **A new widget** (the easiest): add one object to `panel/widgets.js` (`title`, `icon`, `size`, optional `fields`, and `mount(el, opts, ctx)`). It shows up in the Settings editor on its own. Look at `W.calendar` or `W.github` as a small example.
- **A new template**: add an entry to `settings/presets.js` (a page layout plus the actions it uses). Shared apps live in the `shared` catalogue at the top of that file.
- **An app logo**: `panel/icons.js` holds simple inline-SVG logos.
- **macOS / Linux support**: media control and window focus are Windows-first (`agent/dockly/nowplaying.py`, `winfocus.py`).

## Guidelines
- No build tools or big dependencies in the panel: plain JS only.
- Test your widget at a few sizes (phone landscape and portrait, small and large).
- Keep secrets out of commits. Files named `*.local.*` and `agent/config.json` are git-ignored on purpose.
- Open an issue first for big changes so we can agree on the direction.

By contributing you agree your work is released under the MIT license.

Translations: the short README lives in `docs/translations/` (one file per language). Arabic and Italian are open: see the issues labelled `translation`. Keep commands and links exactly as in the English text.
