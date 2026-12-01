#!/usr/bin/env python3
"""Release helper used by the release pipeline (and by maintainers before tagging).

  python scripts/release_notes.py check vX.Y.Z    the tag matches agent/dockly/__init__.py and CHANGELOG.md has a section for it
  python scripts/release_notes.py notes vX.Y.Z    print that section of CHANGELOG.md (the release description)
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def version() -> str:
    m = re.search(r'__version__\s*=\s*"([^"]+)"', (ROOT / "agent/dockly/__init__.py").read_text(encoding="utf-8"))
    if not m:
        raise SystemExit("cannot read __version__ from agent/dockly/__init__.py")
    return m.group(1)


def section(ver: str) -> str:
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    m = re.search(rf"^## {re.escape(ver)}\b.*?\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    if not m or not m.group(1).strip():
        raise SystemExit(f"CHANGELOG.md has no filled-in '## {ver}' section: move the 'Unreleased' entries under it first")
    return m.group(1).strip() + "\n"


def main(argv: list[str]) -> int:
    if len(argv) != 3 or argv[1] not in ("check", "notes") or not re.fullmatch(r"v\d+\.\d+\.\d+([.-][0-9A-Za-z.]+)?", argv[2]):
        print(__doc__)
        return 2
    tag = argv[2][1:]
    if tag != version():
        raise SystemExit(f"tag v{tag} does not match __version__ {version()} in agent/dockly/__init__.py")
    notes = section(tag)
    if argv[1] == "notes":
        sys.stdout.write(notes)
    else:
        print(f"release v{tag}: version and changelog agree")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
