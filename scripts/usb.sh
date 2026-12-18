#!/usr/bin/env bash
# Forward the phone's localhost:8765 to this PC's agent over USB (no Wi-Fi needed).
set -e
PORT="${1:-8765}"
command -v adb >/dev/null || { echo "adb not found. Install Android platform-tools first."; exit 1; }
adb wait-for-device
adb reverse tcp:$PORT tcp:$PORT
echo "USB link ready. In Dockly Settings > Connect phone press New code, then open the USB link on the phone (http://127.0.0.1:$PORT/pair?code=...)."
# Optional: install the app if an APK is next to this script
if [ -f "$(dirname "$0")/dockly.apk" ]; then adb install -r "$(dirname "$0")/dockly.apk"; fi
