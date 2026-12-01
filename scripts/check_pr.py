#!/usr/bin/env python3
"""Pull request policy: is this a real, finished, safe change that fits Dockly?  (runs in CI on every pull request)

Checks, in order of importance:
  1. A person sent it, not an unattended bot (account type, account age, the "I am a person" box, a real description).
  2. It does not quietly touch the files that decide what runs on people's PCs (workflows, installers, dependencies)
     unless a maintainer sent it.
  3. It follows the project: conventional title, CHANGELOG entry, tests for agent changes, a reasonable size.

Exit 1 = a problem the author must fix. Warnings are shown but do not fail.
Run locally:  python scripts/check_pr.py --base origin/main --title "fix: ..." --body-file body.md --author you
"""
import argparse
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# automated accounts we trust (they only open dependency / workflow update PRs, and a maintainer reviews them)
ALLOWED_BOTS = {"dependabot[bot]", "github-actions[bot]"}
MAINTAINER_ASSOCIATIONS = {"OWNER", "MEMBER", "COLLABORATOR"}
TITLE = re.compile(r"^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert|security)(\([\w./-]+\))?!?: \S.{2,}$")
# changes here decide what runs on other people's PCs, so only a maintainer may make them
SENSITIVE = re.compile(r"^(\.github/|scripts/check_|install\.(sh|ps1)$|dockly\.(sh|bat)$|pyproject\.toml$|agent/requirements\.txt$|requirements-dev\.txt$|SECURITY\.md$|CODEOWNERS$)")
NEEDS_CHANGELOG = re.compile(r"^(agent/dockly/|panel/|settings/|install\.|dockly\.|android/)")
NO_CHANGELOG_TITLE = re.compile(r"^(docs|style|test|ci|chore|build|refactor)(\(|!|:)")
AGENT_CODE = re.compile(r"^agent/dockly/.*\.py$")
MAX_LINES = 1500
FILLER = re.compile(r"^(n/?a|none|nothing|\.+|-+|todo|tbd|asdf+|test|\?+)$", re.I)


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True, encoding="utf-8", errors="replace").stdout


def prose(body: str) -> str:
    """What the author actually wrote: no HTML comments, headings, checkboxes or blank lines."""
    body = re.sub(r"<!--.*?-->", "", body or "", flags=re.S)
    keep = [ln.strip() for ln in body.splitlines() if ln.strip() and not ln.lstrip().startswith(("#", "- [", "* ["))]
    return " ".join(keep)


def ticked(body: str, phrase: str) -> bool:
    return bool(re.search(rf"^\s*[-*] \[[xX]\] .*{phrase}", body or "", re.M | re.I))


def account(login: str, token: str | None):
    """(age in days, public repos, followers) from the GitHub API, or None when it cannot be read."""
    try:
        req = urllib.request.Request(f"https://api.github.com/users/{login}", headers={"Accept": "application/vnd.github+json", "User-Agent": "dockly-pr-check", **({"Authorization": f"Bearer {token}"} if token else {})})
        with urllib.request.urlopen(req, timeout=10) as r:
            u = json.load(r)
        born = datetime.fromisoformat(u["created_at"].replace("Z", "+00:00"))
        return (datetime.now(timezone.utc) - born).days, u.get("public_repos", 0), u.get("followers", 0)
    except Exception:
        return None


def evaluate(*, title: str, body: str, author: str, author_type: str, association: str, files: list[str], numstat: list[tuple[int, int, str]],
             commit_emails: list[str], acct=None) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warns: list[str] = []
    maintainer = association in MAINTAINER_ASSOCIATIONS
    is_bot = author_type == "Bot" or author.endswith("[bot]")

    # 1. a person, not a bot --------------------------------------------------------------------------------------------
    if is_bot and author not in ALLOWED_BOTS:
        errors.append(f"@{author} is an automated account. Dockly takes pull requests from people (AI help is fine, but a person must own, run and answer for the change).")
    if author not in ALLOWED_BOTS:
        for mail in commit_emails:
            low = mail.lower()
            if "[bot]" in low or low.startswith(("bot@", "noreply-bot@")):
                errors.append(f"A commit is authored by a bot address ({mail}). Commits must come from a person.")
                break
    if not is_bot:
        if not ticked(body, r"I am a person"):
            errors.append('Tick the "I am a person ..." box in the pull request description: it confirms you read the diff and ran the change.')
        text = prose(body)
        if len(text) < 30 or FILLER.match(text):
            errors.append('Describe the change in your own words under "What does this change?" (at least a sentence). An empty or template-only description is not accepted.')
        if acct is not None and not maintainer:
            age, repos, followers = acct
            if age < 3 and repos == 0 and followers == 0:
                errors.append(f"@{author} is {age} day(s) old with no repositories and no followers, which looks like a throw-away account. A maintainer can approve it by hand: say hello in the pull request.")
            elif age < 30:
                warns.append(f"@{author} joined {age} days ago. A maintainer will look closely before merging.")

    # 2. files that decide what runs on people's PCs --------------------------------------------------------------------
    touched = sorted({f for f in files if SENSITIVE.search(f)})
    if touched and not maintainer and author not in ALLOWED_BOTS:
        errors.append("Only a maintainer may change these files (they decide what runs on people's PCs or in CI): " + ", ".join(touched) + ". Open an issue and we will do it together.")

    # 3. fits the project -----------------------------------------------------------------------------------------------
    if author not in ALLOWED_BOTS and not TITLE.match(title or ""):
        errors.append('Title must look like "type: summary", for example "fix: keep names under icons on narrow screens". Types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, security.')
    code = [f for f in files if NEEDS_CHANGELOG.search(f)]
    if code and author not in ALLOWED_BOTS and not NO_CHANGELOG_TITLE.match(title or "") and "CHANGELOG.md" not in files and not ticked(body, "no user-visible change"):
        errors.append('Add a line under "Unreleased" in CHANGELOG.md, or tick "No user-visible change" if users will not notice (a title starting with docs, test, ci, chore, build, style or refactor is exempt).')
    if any(AGENT_CODE.search(f) for f in files) and not any(f.startswith("tests/") for f in files) and not NO_CHANGELOG_TITLE.match(title or "") and not ticked(body, "no test needed"):
        warns.append("Agent code changed but no test did. Add one in tests/, or tick \"No test needed\" and say why.")
    changed = sum(a + d for a, d, _ in numstat)
    if changed > MAX_LINES:
        warns.append(f"{changed} lines changed. Smaller pull requests are reviewed faster: consider splitting it.")
    return errors, warns


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default=None, help="branch or commit the PR is compared against (default: from the event, else origin/main)")
    ap.add_argument("--title"), ap.add_argument("--body-file"), ap.add_argument("--author"), ap.add_argument("--association", default="NONE")
    args = ap.parse_args()

    event, pr = {}, {}
    if os.environ.get("GITHUB_EVENT_PATH") and Path(os.environ["GITHUB_EVENT_PATH"]).exists():
        event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
        pr = event.get("pull_request", {})
    title = args.title if args.title is not None else pr.get("title", "")
    body = Path(args.body_file).read_text(encoding="utf-8") if args.body_file else (pr.get("body") or "")
    user = pr.get("user", {})
    author = args.author or user.get("login", "")
    base = args.base or (pr.get("base", {}).get("sha")) or "origin/main"
    if not author:
        print("check_pr: no author given (use --author when running by hand)")
        return 2

    files = [f for f in git("diff", "--name-only", f"{base}...HEAD").splitlines() if f]
    numstat = []
    for ln in git("diff", "--numstat", f"{base}...HEAD").splitlines():
        a, d, name = ln.split("\t", 2)
        numstat.append((int(a) if a.isdigit() else 0, int(d) if d.isdigit() else 0, name))
    emails = sorted(set(git("log", "--format=%ae%n%ce", f"{base}..HEAD").split()))
    maintainer = (pr.get("author_association") or args.association) in MAINTAINER_ASSOCIATIONS
    acct = None if maintainer or user.get("type") == "Bot" else account(author, os.environ.get("GITHUB_TOKEN"))

    errors, warns = evaluate(title=title, body=body, author=author, author_type=user.get("type", "User"), association=pr.get("author_association") or args.association,
                             files=files, numstat=numstat, commit_emails=emails, acct=acct)
    for w in warns:
        print(f"::warning::{w}")
    for e in errors:
        print(f"::error::{e}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("### Pull request policy\n" + ("\n".join(f"- :x: {e}" for e in errors) or "- :white_check_mark: all good") + "\n" + "\n".join(f"- :warning: {w}" for w in warns) + "\n")
    print("pull request policy: " + ("FAILED" if errors else "ok"))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
