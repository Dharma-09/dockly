"""Start the Dockly agent from a git checkout:  python agent/run.py   (installed copies use the `dockly` command)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dockly.runner import main  # noqa: E402

if __name__ == "__main__":
    main()
