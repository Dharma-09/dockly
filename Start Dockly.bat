@echo off
rem Starts the Dockly agent. First run creates the Python environment and installs the requirements.
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo First run: creating the Python environment...
  python -m venv .venv
  .venv\Scripts\python -m pip install -r agent\requirements.txt
)
.venv\Scripts\python agent\run.py
pause
