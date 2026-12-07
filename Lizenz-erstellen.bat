@echo off
chcp 65001 >nul
title Reifenplatzer - Lizenz-Key erstellen
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js ist nicht installiert. Bitte von https://nodejs.org die LTS-Version installieren.
  pause
  exit /b 1
)
node tools\lizenz-erstellen.js
echo.
pause
