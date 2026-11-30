<#
 Start Dockly automatically when you log in to Windows (hidden, no console window, no admin needed).

   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 install    # turn on
   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 remove     # turn off
   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 status     # is it on / running?
   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 stop       # stop the running agent now
   powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 start      # start it now (hidden)

 It adds a "Dockly" shortcut to your Startup folder. Log file: agent\dockly.log
#>
param([Parameter(Position = 0)][ValidateSet("install", "remove", "status", "stop", "start")][string]$Action = "status")

$root = Split-Path -Parent $PSScriptRoot
$py = Join-Path $root ".venv\Scripts\pythonw.exe"
$run = Join-Path $root "agent\run.py"
$lnk = Join-Path ([Environment]::GetFolderPath("Startup")) "Dockly.lnk"

function Get-Agent { Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine -like "*agent*run.py*" -and $_.Name -match "^pythonw?\.exe$" } }

switch ($Action) {
  "install" {
    if (-not (Test-Path $py)) { Write-Error "Python environment not found. Run dockly.bat once first (it creates .venv)."; exit 1 }
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
    $s.TargetPath = $py; $s.Arguments = "`"$run`" --no-browser --watch"; $s.WorkingDirectory = $root
    $s.WindowStyle = 7; $s.Description = "Dockly agent (phone dashboard)"; $s.Save()
    Write-Host "Auto-start ON: Dockly will start hidden when you log in."
    Write-Host "Start it right now with:  powershell -ExecutionPolicy Bypass -File scripts\autostart.ps1 start"
  }
  "remove" {
    if (Test-Path $lnk) { Remove-Item $lnk; Write-Host "Auto-start OFF." } else { Write-Host "Auto-start was not on." }
  }
  "start" {
    if (Get-Agent) { Write-Host "Dockly is already running." }
    elseif (-not (Test-Path $py)) { Write-Error "Run dockly.bat once first (creates .venv)." }
    else { Start-Process -FilePath $py -ArgumentList "`"$run`"", "--no-browser", "--watch" -WorkingDirectory $root -WindowStyle Hidden; Write-Host "Dockly started (hidden). Settings: http://127.0.0.1:8766/settings/" }
  }
  "stop" {
    $a = @(Get-Agent)
    if ($a.Count -eq 0) { Write-Host "Dockly is not running." }
    else { $a | Sort-Object { if ($_.CommandLine -like "*--watch*") { 0 } else { 1 } } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; Write-Host "Dockly stopped ($($a.Count) process)." }   # the supervisor first, so it cannot restart the agent
  }
  "status" {
    Write-Host ("Auto-start : " + $(if (Test-Path $lnk) { "ON  ($lnk)" } else { "off" }))
    $a = @(Get-Agent)
    Write-Host ("Running    : " + $(if ($a.Count) { "yes (pid " + (($a | ForEach-Object ProcessId) -join ", ") + ")" } else { "no" }))
  }
}
