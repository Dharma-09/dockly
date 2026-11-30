# Dockly installer for Windows.  One line in PowerShell:
#   irm https://raw.githubusercontent.com/Dharma-09/dockly/main/install.ps1 | iex
# It installs Dockly for your user (with pipx, no admin needed), starts it hidden and opens the Settings page.
$ErrorActionPreference = "Stop"
$src = "git+https://github.com/Dharma-09/dockly.git"     # becomes `dockly` once it is on PyPI
function Say($t) { Write-Host "  $t" -ForegroundColor Cyan }

Say "Dockly installer"
$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py -or ($py.Source -like "*WindowsApps*" -and -not (& python -c "import sys;print(sys.version_info >= (3,10))" 2>$null))) {
  Say "Python 3.10+ was not found. Installing it with winget..."
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Write-Host "Please install Python from https://www.python.org/downloads/ (tick 'Add Python to PATH') and run this again." -ForegroundColor Yellow; exit 1 }
  winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements | Out-Null
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
if (-not (& python -c "import sys;print(sys.version_info >= (3,10))")) { Write-Host "Dockly needs Python 3.10 or newer." -ForegroundColor Yellow; exit 1 }
if (-not (Get-Command pipx -ErrorAction SilentlyContinue)) {
  Say "Installing pipx..."
  & python -m pip install --user --quiet pipx
  & python -m pipx ensurepath | Out-Null
  $env:Path += ";" + (Join-Path $env:USERPROFILE ".local\bin") + ";" + (Join-Path $env:APPDATA "Python\Scripts")
}
Say "Installing Dockly (about a minute)..."
if (Get-Command pipx -ErrorAction SilentlyContinue) { pipx install --force $src } else { & python -m pipx install --force $src }
$dockly = Get-Command dockly -ErrorAction SilentlyContinue
if (-not $dockly) { $dockly = Get-Item (Join-Path $env:USERPROFILE ".local\bin\dockly.exe") -ErrorAction SilentlyContinue }
if (-not $dockly) { Write-Host "Installed, but the 'dockly' command is not on PATH yet. Open a NEW terminal and run:  dockly start" -ForegroundColor Yellow; exit 0 }
Say "Starting Dockly..."
& $dockly.Source start
Write-Host ""
Write-Host "  Done. Next time:  dockly start   |   dockly stop   |   dockly status   |   dockly autostart" -ForegroundColor Green
Write-Host "  Windows may ask to allow Python through the firewall: allow it (private networks)." -ForegroundColor DarkGray
