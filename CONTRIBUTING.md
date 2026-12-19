# Contributing to Dockly

Thank you for helping! Dockly turns an old phone into a desk dashboard and control deck for your PC. It is small on purpose: a **Python agent** (FastAPI), a **plain HTML / CSS / JS panel** (no build step) and a tiny Android WebView app. Everyone is welcome, from a typo fix to a new template. Please read the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## The short version
1. Find or open an issue (a small fix can go straight to a pull request).
2. Fork, create a branch, make the change.
3. Run **`python scripts/check.py`**. It runs the same checks CI runs.
4. Open a pull request and fill in the template. CI runs, then a maintainer reviews.

## Set up
You need **Python 3.10+** and, for the JavaScript checks, **Node.js 20+**.
```
git clone https://github.com/<your-name>/dockly      # your fork
cd dockly
python -m venv .venv
.venv\Scripts\activate            # macOS / Linux:  source .venv/bin/activate
pip install -r requirements-dev.txt
python agent/run.py               # starts the agent
```
Settings opens at http://127.0.0.1:8766/settings/ (this PC only) and the phone panel is served on port 8765. On Windows, `dockly.bat` does the same in one step. You do not need a phone to develop: Settings has a live preview, and `http://127.0.0.1:8766/panel/` shows the panel in your browser.

Your own layout, tokens and logs live in `agent/config.json`, `agent/dockly.log`, `*.local.*` files and the `private/` folder. They are git-ignored on purpose: **never commit them**.

## Where things are
| You want to... | Look at |
|---|---|
| Add a card (widget) for the phone | `panel/widgets.js` or `panel/widgets-more.js`: one object with `title`, `icon`, `size`, optional `fields`, and `mount(el, opts, ctx)`. Copy a small one such as `W.calendar`. It shows up in the Settings palette on its own |
| Add a template (a ready-made page) | `settings/presets.js`: a page layout plus the actions it uses. Shared apps live in the `shared` catalogue at the top |
| Add an app logo | `panel/icons.js` (simple inline SVG) |
| Change what a button can do | `agent/dockly/actions.py` and `config.py` (**security sensitive**, see below) |
| Add or change a PC feature (media, volume, metrics) | the matching module in `agent/dockly/` (`nowplaying.py`, `volume.py`, `metrics.py`...) |
| Translate the README | `docs/translations/` (one file per language, keep commands and links exactly as in English) |
| Fix the website | `docs/` (plain HTML) |

A longer tour is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Good first contributions
Look for issues labelled [`good first issue`](https://github.com/Dharma-09/dockly/labels/good%20first%20issue) and [`help wanted`](https://github.com/Dharma-09/dockly/labels/help%20wanted). A new card, a template, an app logo or a translation are the easiest. Comment on the issue ("I'll take this") so two people do not do the same work.

## Rules the project follows
- **Plain JS in `panel/`, `settings/` and `docs/`.** No bundler, no framework, no npm dependencies. CI refuses a pull request that adds `package.json` or similar.
- **Few dependencies in the agent.** Ask in an issue before adding one. Anything new must work on Windows, macOS and Linux, or fail gracefully.
- **The phone never decides what runs on the PC.** A phone sends an action id; what it does is defined on the PC.
- **Validate everything the phone or the browser sends.** See `validate_settings` in `agent/dockly/config.py`.
- **Test it.** Agent changes come with a test in `tests/`. Panel changes are checked at a small and a large phone size, portrait and landscape.
- **Keep the diff small and focused.** One change per pull request. Do not reformat files you did not need to touch.
- **No secrets, tokens, personal paths or private files** in a commit, an issue or a screenshot.
- **Anything you add (sounds, images, fonts) must be free to redistribute.** Say where it comes from in the pull request.

## Commit messages and pull request titles
Use a short "type: summary" title, written the way you would tell a colleague:
```
feat: add a world-clock card
fix: keep the tab bar visible on narrow settings windows
docs: explain pairing over tailscale
```
Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `security`. Mention the issue (`Closes #28`). Pull requests are squash-merged, so your title becomes the commit message.

## Changelog
A user-visible change gets one line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md). Docs, tests, CI and refactors do not need one (use a matching title type, or tick "No user-visible change" in the template).

## What CI checks, and how to run it yourself
`python scripts/check.py` runs the lint, hygiene and test checks on your PC (add `--fast` to skip the tests). A pull request must pass **CI passed** and **Pull request policy** before it can be merged:

| Check | What it protects |
|---|---|
| **Pull request policy** | A **person** wrote it (no bot or AI-agent account, no AI signature in the commits or description), it has a real description, a conventional title, a changelog line, tests for agent changes, and only maintainers touch the CI files, installers and dependencies |
| **Lint** | `ruff` for Python (unused or undefined names, likely bugs), `eslint` for JavaScript, `node --check` for syntax |
| **Repository hygiene** | No private files, no secrets or tokens, no invisible or garbled characters, no build tooling, no oversized files |
| **Tests** on Ubuntu (Python 3.10 and 3.13), Windows and macOS | Pairing, authentication, the admin guard, settings validation, actions, and the pull request checks themselves |
| **Installable package** on all three systems | The wheel builds, contains no private file, installs into a fresh environment and starts |
| **Dependency review** | A new dependency with a known serious vulnerability fails the pull request |
| **CodeQL** (runs separately) | GitHub's scanner for injection, path traversal and similar problems |

The policy check runs straight away, and again when you edit the title or description. On a pull request from a fork, the other checks wait until a maintainer approves the run. That is normal.

## Security-sensitive code
Dockly can press keys, open apps and run commands on someone's PC. Changes to `agent/dockly/actions.py`, `config.py`, `main.py` (pairing and the admin guard), the installers and the CI files get extra care and are reviewed by the maintainer. If you find a vulnerability, **do not open a public issue or pull request**: follow [SECURITY.md](SECURITY.md).

## AI-generated pull requests are not accepted
Dockly wants changes written by a person who understands them and will still be around to maintain them. A pull request is rejected automatically (the **Pull request policy** check fails and it cannot be merged) when it carries a sign that an AI tool wrote it:
- a `Co-Authored-By:` line naming an AI tool, or a "Generated with ..." line, in a commit or in the description
- an AI agent as the author (Copilot, Devin, Claude, Codex and similar), or a branch name an agent creates (`copilot/...`, `codex/...`, `claude/...`)
- an automated account, a throw-away account, or an empty description

Looking something up or asking an assistant to explain an error is your own business, but the change you send must be yours: write the code, the commit messages and the description yourself, in plain words, and be ready to explain every line in review. Removing the signatures from an AI-written change does not make it acceptable, and a maintainer may close any pull request that is clearly machine-written.

## Review and merging
- A maintainer reviews every pull request; expect a first answer within a few days. This is volunteer time, so please be patient and kind.
- Review comments are about the code, never the person. If you disagree, say why.
- Keep your branch up to date with `main` and resolve conversations once you have fixed them.
- Maintainers squash-merge. A pull request with no reply for 30 days may be closed; reopen it any time.

## Translations
The short README lives in `docs/translations/`, one file per language. Keep commands and links exactly as in the English text.

By contributing you agree your work is released under the [GNU General Public License v3.0](LICENSE) (GPL-3.0-only).

Questions? Use [Discussions](https://github.com/Dharma-09/dockly/discussions), not issues.
