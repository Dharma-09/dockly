#!/usr/bin/env python3
"""Repository hygiene checks. Run from the repo root:  python scripts/check_repo.py

Fails (exit 1) when a tracked file is something that must never be public or must never ship:
  - private files (your config, logs, *.local.*, keys, apks, owner-only media)
  - build tooling in the web pages (Dockly's panel is plain JS, no build step)
  - files that are too big
  - text files that are not valid UTF-8, or that contain mojibake or invisible control characters
  - something that looks like a secret (tokens, private keys)

`--diff BASE` scans only the lines added since BASE (used on pull requests).
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

PRIVATE = re.compile(
    r"(^|/)(\.env(\..*)?|id_rsa.*|.*\.(pem|key|p12|pfx|jks|keystore|apk|aab|log)|agent/config\.json|idea\.md|release-report\.md|"
    r"private/.*|.*\.local(\.[a-z0-9]+)?|local_[a-z_]+\.py|panel/logos\.local/.*|docs/img/dockly-demo\.(gif|mp4))$"
)
PRIVATE_PATH = re.compile(r"(^|/)([^/]*\.local\.[^/]+|private/|logos\.local/)")
BUILD_TOOLING = re.compile(r"(^|/)(package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|webpack\.config\.[a-z]+|vite\.config\.[a-z]+|"
                           r"rollup\.config\.[a-z]+|tsconfig\.json|babel\.config\.[a-z]+|\.babelrc|node_modules/.*)$")
WEB_DIRS = ("panel/", "settings/", "docs/")
MAX_BYTES = 2 * 1024 * 1024
BIG_OK = {"docs/media/dockly-demo.mp4": 12 * 1024 * 1024}      # the demo video on the website: the only big file allowed
TEXT_EXT = {".py", ".js", ".mjs", ".css", ".html", ".md", ".yml", ".yaml", ".toml", ".json", ".txt", ".ps1", ".sh", ".bat", ".kts", ".svg", ".webmanifest"}
# invisible characters that can hide code ("Trojan Source") or break text: bidi controls, zero-width, BOM in the middle, replacement char
INVISIBLE = re.compile("[\u202a-\u202e\u2066-\u2069\u200b-\u200d\u2060\u00ad\ufffd]")
MOJIBAKE = re.compile("(\u00c3[\u00a0-\u00bf]|\u00e2\u20ac|\u00c2[\u00a0-\u00bf])")
SUSPECT_PATTERNS = [
    ("AWS access key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("GitHub token", re.compile(r"\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b")),
    ("Slack token", re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("OpenAI / Anthropic key", re.compile(r"\bsk-(ant-|proj-)?[A-Za-z0-9_-]{32,}\b")),
    ("private key block", re.compile(r"-----BEGIN (RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY( BLOCK)?-----")),
    ("hard-coded Dockly secret", re.compile(r"""["'](token|ingest_key|auth_value|secret|password)["']\s*:\s*["'][A-Za-z0-9_\-+/=]{20,}["']""")),
]
# lines containing these are examples/placeholders, not secrets
ALLOW = re.compile(r"(example|placeholder|dummy|fake|your[-_ ]?token|xxxx|<token>|test-token|\.\.\.)", re.I)


def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True, encoding="utf-8", errors="replace").stdout


def tracked() -> list[str]:
    return [p for p in git("ls-files").splitlines() if p and (ROOT / p).is_file()]


def scan_text(path: str, text: str, errors: list[str]):
    for n, line in enumerate(text.splitlines(), 1):
        if ALLOW.search(line):
            continue
        for name, rx in SUSPECT_PATTERNS:
            if rx.search(line):
                errors.append(f"{path}:{n}: looks like a secret ({name}). Remove it, rotate it if it was real, and keep it in an untracked file")


def check_files(errors: list[str]):
    for p in tracked():
        if PRIVATE.search(p) or PRIVATE_PATH.search(p):
            errors.append(f"{p}: private or generated file is tracked (it must stay on your PC: see .gitignore)")
        if BUILD_TOOLING.search(p) and p.startswith(WEB_DIRS + ("package", "yarn", "pnpm", "webpack", "vite", "rollup", "tsconfig", "babel", ".babelrc", "node_modules")):
            errors.append(f"{p}: build tooling. The panel, settings and docs are plain HTML/CSS/JS with no build step")
        size = (ROOT / p).stat().st_size
        limit = BIG_OK.get(p, MAX_BYTES)
        if size > limit:
            errors.append(f"{p}: {size / 1024 / 1024:.1f} MB is too big (limit {limit // 1024 // 1024} MB). Compress it or host it elsewhere")
        ext = Path(p).suffix.lower()
        if ext in TEXT_EXT:
            raw = (ROOT / p).read_bytes()
            try:
                text = raw.decode("utf-8")
            except UnicodeDecodeError:
                errors.append(f"{p}: not valid UTF-8")
                continue
            if INVISIBLE.search(text):
                errors.append(f"{p}: contains an invisible or replacement character (zero-width, bidi control, U+FFFD). Remove it")
            if MOJIBAKE.search(text):
                errors.append(f"{p}: contains garbled text (mojibake). Re-save the file as UTF-8")
            scan_text(p, text, errors)


def check_diff(base: str, errors: list[str], head: str = "HEAD"):
    """Only what the pull request adds."""
    diff = git("diff", "--unified=0", "--no-color", f"{base}...{head}")
    path = "?"
    for line in diff.splitlines():
        if line.startswith("+++ b/"):
            path = line[6:]
        elif line.startswith("+") and not line.startswith("+++"):
            added = line[1:]
            if INVISIBLE.search(added):
                errors.append(f"{path}: the change adds an invisible character (zero-width / bidi control). Remove it")
            if ALLOW.search(added):
                continue
            for name, rx in SUSPECT_PATTERNS:
                if rx.search(added):
                    errors.append(f"{path}: the change adds something that looks like a secret ({name})")
    for p in git("diff", "--name-only", "--diff-filter=AM", f"{base}...{head}").splitlines():
        if PRIVATE.search(p) or PRIVATE_PATH.search(p):
            errors.append(f"{p}: private file added by this change")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--diff", metavar="BASE", help="only scan what changed since BASE (a branch or commit)")
    ap.add_argument("--head", default="HEAD", help="with --diff: the commit to scan, without checking it out")
    args = ap.parse_args()
    errors: list[str] = []
    if args.diff:
        check_diff(args.diff, errors, args.head)
    else:
        check_files(errors)
    for e in errors:
        print(f"::error::{e}" if sys.stdout.isatty() is False else f"ERROR {e}")
    print("repo checks: " + ("FAILED" if errors else "ok"))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
