@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command ^
 "$ErrorActionPreference='Stop';" ^
 "function Test-DeadLaneServer { try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4173/' -TimeoutSec 2; return $r.Content.Contains('<title>DEADLANE') } catch { return $false } };" ^
 "if(Test-DeadLaneServer){ exit 0 };" ^
 "$node=(Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source;" ^
 "if(!$node){ $node=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' };" ^
 "if(!(Test-Path -LiteralPath $node)){ throw 'Install Node.js to start DeadLane.' };" ^
 "$server=Start-Process -FilePath $node -ArgumentList 'server.mjs' -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -PassThru;" ^
 "for($n=0;$n -lt 20;$n++){ Start-Sleep -Milliseconds 200; if(Test-DeadLaneServer){ exit 0 }; if($server.HasExited){break} };" ^
 "throw 'DeadLane could not start. Check port 4173.'"
if errorlevel 1 (
  pause
  exit /b 1
)
if /i "%~1"=="server" exit /b 0
if /i "%~1"=="music" (
  start "" "http://127.0.0.1:4173/__qa/atmosphere.html?view=desert&soundtrack=classic"
) else (
  start "" "http://127.0.0.1:4173/"
)
