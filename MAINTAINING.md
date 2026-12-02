# Maintaining Dockly

Notes for the maintainer. Contributors do not need this; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Repository settings that matter (Settings on GitHub)
- **Branch protection on `main`**: pull request required, 1 approving review from a code owner, the **CI passed** and **Pull request policy (person, not a bot)** checks required, conversations resolved, no force pushes, no deletions. Admins can bypass so the owner can merge their own pull requests.
- **Actions -> General**: workflow token read-only by default; "Require approval for all outside collaborators" before a fork's workflows run.
- **Code security**: Dependabot alerts and security updates, secret scanning with push protection, private vulnerability reporting, code scanning (CodeQL is in `.github/workflows/codeql.yml`).
- **Environments -> `pypi`**: add yourself as required reviewer so nothing is published by accident.
- **PyPI**: add a Trusted Publisher: project `dockly`, owner `Dharma-09`, repository `dockly`, workflow `publish.yml`, environment `pypi`.

## Reviewing a pull request
1. Read the **Pull request policy** result: it tells you if a person sent it, whether it follows the rules, and whether it touches sensitive files.
2. Read the diff. Anything that runs a command, opens a URL, reads a file or changes pairing / auth needs a second look.
3. Check out the branch and try it (a phone size and a desktop size for visual changes). Also try a layout saved before the change.
4. Squash-merge with a clear title (it becomes the commit message). Thank the author.

## Releasing
1. Set `__version__` in `agent/dockly/__init__.py`.
2. In `CHANGELOG.md`, move the "Unreleased" lines under `## X.Y.Z (date)`.
3. Merge to `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`.
4. The **Release** workflow checks the tag, runs CI, builds, creates the GitHub release from the changelog and (after you approve the `pypi` environment) publishes to PyPI. Run it manually from the Actions tab for a dry run.

## Dependabot
Weekly pull requests for Python dependencies and GitHub Actions. CI runs on them like on any pull request; review and merge.
