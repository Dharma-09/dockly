#!/usr/bin/env python3
"""Run the same checks CI runs, on your own PC, before you open a pull request:   python scripts/check.py

  python scripts/check.py           everything (about a minute)
  python scripts/check.py --fast    skip the tests (a few seconds): good before every commit
Needs:  pip install -r requirements-dev.txt   (and Node.js for the JavaScript lint; it is skipped with a note if Node is missing)
"""
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable


def js_files() -> list[str]:
    out = []
    for d in ("panel", "settings", "docs/assets"):
        out += [str(p.relative_to(ROOT)) for p in sorted((ROOT / d).glob("*.js")) if ".local." not in p.name]
    return out


def steps(fast: bool):
    yield "Python lint (ruff)", [PY, "-m", "ruff", "check", "agent", "tests", "scripts"]
    yield "Python compiles", [PY, "-m", "compileall", "-q", "agent", "scripts", "tests"]
    node, npx = shutil.which("node"), shutil.which("npx")
    if node:
        yield "JavaScript syntax", ["__node_check__"]
    else:
        yield "JavaScript syntax", None
    if npx:
        yield "JavaScript lint (eslint)", [npx, "--yes", "eslint@9", "-c", "tests/eslint.config.mjs", "--ignore-pattern", "**/*.local.js", "panel/*.js", "settings/*.js", "docs/assets/*.js"]
    else:
        yield "JavaScript lint (eslint)", None
    yield "Repository hygiene (private files, secrets, size)", [PY, "scripts/check_repo.py"]
    if not fast:
        yield "Tests", [PY, "-m", "pytest", "-q"]


def main() -> int:
    fast = "--fast" in sys.argv
    results = []
    for name, cmd in steps(fast):
        t = time.time()
        if cmd is None:
            print(f"-- {name}: SKIPPED (Node.js is not installed; install it from nodejs.org to run this check)")
            results.append((name, "skipped", 0.0))
            continue
        print(f"-- {name}")
        if cmd == ["__node_check__"]:
            bad = [f for f in js_files() if subprocess.run(["node", "--check", f], cwd=ROOT).returncode]
            ok = not bad
        else:
            ok = subprocess.run(cmd, cwd=ROOT).returncode == 0
        results.append((name, "ok" if ok else "FAILED", time.time() - t))
    print("\nSummary")
    for name, res, secs in results:
        print(f"  {res:8} {name} ({secs:.1f}s)")
    failed = [n for n, r, _ in results if r == "FAILED"]
    print("\nAll good: your pull request will pass these checks." if not failed else f"\n{len(failed)} check(s) failed. Fix them and run again.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
