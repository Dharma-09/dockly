@echo off
rem Dockly: one script to run the local server.
rem
rem   dockly              run in this window (Ctrl+C stops it). First run sets up Python + packages.
rem   dockly start        run hidden in the background (no window)
rem   dockly stop         stop the background server
rem   dockly status       is it running? is auto-start on?
rem   dockly autostart    start hidden at every Windows login
rem   dockly noautostart  turn that off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo First run: creating the Python environment...
  python -m venv .venv || (echo Python 3.10+ from python.org is required ^(tick "Add Python to PATH"^). & exit /b 1)
)
rem Install packages on first run, after an update changes requirements.txt, or if an earlier install was cut short.
fc /b agent\requirements.txt .venv\requirements.installed >nul 2>&1
if errorlevel 1 (
  echo Installing packages ^(this can take a minute^)...
  .venv\Scripts\python -m pip install -r agent\requirements.txt || (echo Could not install the packages. Check your internet connection and run dockly again. & exit /b 1)
  copy /y agent\requirements.txt .venv\requirements.installed >nul
)
set "PS=powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\autostart.ps1""
if /i "%~1"=="start"        (%PS% start & exit /b)
if /i "%~1"=="stop"         (%PS% stop & exit /b)
if /i "%~1"=="status"       (%PS% status & exit /b)
if /i "%~1"=="autostart"    (%PS% install & exit /b)
if /i "%~1"=="noautostart"  (%PS% remove & exit /b)
if not "%~1"=="" (echo Unknown option "%~1". Use: start ^| stop ^| status ^| autostart ^| noautostart & exit /b 1)
.venv\Scripts\python agent\run.py
