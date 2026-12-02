"""The checks that guard pull requests are code too: test them, so a contributor (or a bot) cannot slip past a broken check."""
import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import check_pr
import check_repo

GOOD_BODY = "## What does this change?\nFixes the tab bar on narrow windows so all four tabs stay visible.\n\n- [x] I am a person, I read my own diff and I ran it\n- [x] No user-visible change\n"
BASE = dict(title="fix: keep the tab bar visible", body=GOOD_BODY, author="alice", author_type="User", association="FIRST_TIME_CONTRIBUTOR",
            files=["settings/settings.css"], numstat=[(10, 2, "settings/settings.css")], commit_emails=["alice@example.com"], acct=(400, 5, 3))


def run(**kw):
    return check_pr.evaluate(**{**BASE, **kw})


def test_a_good_pull_request_passes():
    errors, warns = run()
    assert errors == [] and warns == []


@pytest.mark.parametrize("kw, text", [
    (dict(author="spam-bot[bot]", author_type="Bot"), "automated account"),
    (dict(author="mallory", author_type="Bot"), "automated account"),
    (dict(commit_emails=["123+evil[bot]@users.noreply.github.com"]), "bot address"),
    (dict(body=GOOD_BODY.replace("[x] I am a person", "[ ] I am a person")), "I am a person"),
    (dict(body="- [x] I am a person\n- [x] No user-visible change\n"), "own words"),
    (dict(body="<!-- describe it -->\n## What does this change?\n\nn/a\n- [x] I am a person\n- [x] No user-visible change\n"), "own words"),
    (dict(acct=(0, 0, 0)), "throw-away"),
    (dict(files=[".github/workflows/ci.yml"]), "Only a maintainer"),
    (dict(files=["install.ps1"]), "Only a maintainer"),
    (dict(files=["pyproject.toml"]), "Only a maintainer"),
    (dict(title="Update stuff"), "Title must look like"),
    (dict(body=GOOD_BODY.replace("- [x] No user-visible change\n", ""), files=["panel/widgets.js"]), "CHANGELOG"),
])
def test_bad_pull_requests_are_refused(kw, text):
    errors, _ = run(**kw)
    assert any(text in e for e in errors), errors


AI_FOOTER = "Co-Authored-By: " + "Claude Sonnet <noreply@" + "anthropic.com>"
NL = chr(10)


@pytest.mark.parametrize("kw", [
    dict(commit_messages=["fix: thing" + NL + NL + AI_FOOTER]),
    dict(commit_messages=["fix: thing" + NL + NL + "Generated with [Claude Code](https://claude.com/claude-code)"]),
    dict(commit_messages=["feat: x" + NL + NL + "Co-authored-by: GitHub Copilot <copilot@github.com>"]),
    dict(body=GOOD_BODY + NL + chr(0x1f916) + " Generated with Cursor"),
    dict(title="fix: tidy things, written by ChatGPT"),
    dict(author="copilot-swe-agent", author_type="Bot"),
    dict(author="Copilot", author_type="User"),
    dict(head_ref="copilot/fix-123"),
    dict(head_ref="claude/add-card"),
])
def test_ai_generated_pull_requests_are_rejected(kw):
    errors, _ = run(**kw)
    assert any("AI-generated" in e or "automated account" in e for e in errors), errors


def test_normal_human_pull_requests_are_not_mistaken_for_ai():
    errors, _ = run(commit_messages=["fix: keep the tab bar visible", "feat: add an air-quality card (main page)"], head_ref="fix/narrow-settings",
                    title="feat: show the airplane mode state", body=GOOD_BODY + NL + "This uses the main grid and a plain chart.")
    assert errors == []
    assert run(author="claudia", head_ref="claudia-fix")[0] == []      # a real person whose name starts the same way


def test_maintainers_dependabot_and_docs_are_not_blocked():
    assert run(association="OWNER", files=[".github/workflows/ci.yml"], acct=None)[0] == []
    assert run(author="dependabot[bot]", author_type="Bot", title="Bump x from 1 to 2", body="", files=["requirements-dev.txt"], commit_emails=["49+dependabot[bot]@users.noreply.github.com"], acct=None)[0] == []
    assert run(title="docs: fix a typo", body=GOOD_BODY.replace("- [x] No user-visible change\n", ""), files=["README.md"])[0] == []
    assert run(title="docs: fix a typo", body=GOOD_BODY.replace("- [x] No user-visible change\n", ""), files=["panel/widgets.js"])[0] == []   # docs/test/ci/chore titles skip the changelog rule


def test_young_or_big_pull_requests_get_a_warning_not_a_failure():
    errors, warns = run(acct=(10, 1, 0))
    assert errors == [] and any("joined 10 days ago" in w for w in warns)
    errors, warns = run(numstat=[(2000, 0, "panel/widgets.js")], title="docs: huge", files=["README.md"])
    assert errors == [] and any("lines changed" in w for w in warns)
    errors, warns = run(files=["agent/dockly/main.py", "CHANGELOG.md"])
    assert errors == [] and any("no test" in w.lower() for w in warns)


@pytest.mark.parametrize("line", [
    'key = "AKIA' + 'ABCDEFGHIJKLMNOP"',
    'token = "ghp_' + "a" * 36 + '"',
    "-----BEGIN OPENSSH " + "PRIVATE KEY-----",
    '"ingest_' + 'key": "nr8JOv5ESTME9LcsMVVnyPfQZAfAbCdEf"',
    'x = "sk-ant-' + "a1" * 20 + '"',
])
def test_secrets_are_recognised(line):
    errors: list[str] = []
    check_repo.scan_text("f.py", line, errors)
    assert errors


def test_placeholders_and_normal_code_are_not_flagged():
    errors: list[str] = []
    check_repo.scan_text("f.md", 'token = "your-token-here-xxxxxxxxxxxxxxxxxxxx"\nname = "dockly"\nlimit = 20\n', errors)
    assert errors == []


def test_private_files_and_invisible_characters_are_recognised():
    for p in ["agent/config.json", "panel/icons.local.js", "private/x.txt", "agent/dockly/local_market.py", "agent/dockly.log", "release.apk", ".env", "docs/img/dockly-demo.mp4"]:
        assert check_repo.PRIVATE.search(p) or check_repo.PRIVATE_PATH.search(p), p
    for p in ["panel/panel.js", "agent/dockly/main.py", "docs/img/logo-512.png", "agent/requirements.txt"]:
        assert not (check_repo.PRIVATE.search(p) or check_repo.PRIVATE_PATH.search(p)), p
    assert check_repo.INVISIBLE.search("if (isAdmin\u202e) {")
    assert check_repo.INVISIBLE.search("a\u200bb")
    assert not check_repo.INVISIBLE.search("plain text, caf\u00e9, \u65e5\u672c\u8a9e, \u2713")


def test_the_repository_itself_passes_its_own_checks():
    errors: list[str] = []
    check_repo.check_files(errors)
    assert errors == []


def test_a_pull_request_is_judged_without_checking_it_out(tmp_path, monkeypatch):
    """CI runs the scripts from main, so they must read the pull request's commits while main stays checked out."""
    def git(*args):
        cmd = ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", *args]
        return subprocess.run(cmd, cwd=tmp_path, check=True, capture_output=True, text=True).stdout.strip()

    git("init", "-q")
    git("commit", "-q", "--allow-empty", "-m", "chore: start")
    base = git("rev-parse", "HEAD")
    (tmp_path / "notes.txt").write_text('key = "AKIA' + 'ABCDEFGHIJKLMNOP"' + NL, encoding="utf-8")
    git("add", "notes.txt")
    git("commit", "-q", "-m", "docs: add notes" + NL + NL + AI_FOOTER)
    head = git("rev-parse", "HEAD")
    git("checkout", "-q", base)
    monkeypatch.setattr(check_repo, "ROOT", tmp_path)
    monkeypatch.setattr(check_pr, "ROOT", tmp_path)

    errors: list[str] = []
    check_repo.check_diff(base, errors, head)
    assert any("notes.txt" in e for e in errors), errors

    event = tmp_path / "event.json"
    event.write_text(json.dumps({"pull_request": {"title": "docs: add notes", "body": GOOD_BODY, "author_association": "OWNER",
                                                  "user": {"login": "alice", "type": "User"}, "base": {"sha": base}, "head": {"sha": head, "ref": "notes"}}}), encoding="utf-8")
    monkeypatch.setenv("GITHUB_EVENT_PATH", str(event))
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    monkeypatch.setattr(sys, "argv", ["check_pr.py"])
    assert check_pr.main() == 1     # the AI trailer is only in the pull request's commit, not in what is checked out


def test_the_policy_workflow_never_checks_out_the_pull_request():
    text = (Path(check_pr.ROOT) / ".github/workflows/pr-policy.yml").read_text(encoding="utf-8")
    assert "pull_request_target" in text and "edited" in text
    assert "ref: \"${{ github.event.repository.default_branch }}\"" in text
    assert "git checkout" not in text and "git switch" not in text and "pip install" not in text


def test_the_pull_request_template_works_with_the_policy_check():
    template = (Path(check_pr.ROOT) / ".github/PULL_REQUEST_TEMPLATE.md").read_text(encoding="utf-8")
    errors, _ = run(body=template)
    assert any("I am a person" in e for e in errors) and any("own words" in e for e in errors), errors
    filled = template.replace("## How did you test it?", "Keeps the tab bar visible on narrow settings windows." + NL + "## How did you test it?")
    filled = filled.replace("[ ] I am a person", "[x] I am a person")
    errors, _ = run(body=filled.replace("[ ] CHANGELOG.md", "[x] CHANGELOG.md"), files=["panel/widgets.js"])
    assert any("CHANGELOG" in e for e in errors), errors     # ticking the changelog line is not the same as adding the line
    assert run(body=filled.replace("[ ] No user-visible change", "[x] No user-visible change"), files=["panel/widgets.js"])[0] == []
