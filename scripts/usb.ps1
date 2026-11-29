# Forward the phone's localhost:8765 to this PC's agent over USB (no Wi-Fi needed).
param([int]$Port = 8765)
if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  Write-Host "adb not found. Install Android platform-tools and add it to PATH."; exit 1
}
adb wait-for-device
adb reverse tcp:$Port tcp:$Port
Write-Host "USB link ready. In Dockly Settings > Connect phone press New code, then open the USB link on the phone (http://127.0.0.1:$Port/pair?code=...)."
$apk = Join-Path $PSScriptRoot "dockly.apk"
if (Test-Path $apk) { adb install -r $apk }
