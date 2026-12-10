@echo off
chcp 65001 >nul
title TAGGO-Keygen
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  where npm >nul 2>nul
  if errorlevel 1 (
    echo  Node.js ist nicht installiert. Bitte von https://nodejs.org die LTS-Version installieren.
    pause
    exit /b 1
  )
  echo  Einmalige Einrichtung, bitte warten ...
  call npm install --no-audit --no-fund
)
start "" "node_modules\electron\dist\electron.exe" "tools\keygen"
