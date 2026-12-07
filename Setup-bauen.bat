@echo off
title Reifenplatzer - Setup bauen
cd /d "%~dp0"
echo.
echo  ===== Reifenplatzer: Setup.exe bauen =====
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js ist nicht installiert.
  echo  Bitte von https://nodejs.org die LTS-Version installieren,
  echo  danach diese Datei erneut doppelklicken.
  start "" https://nodejs.org
  pause
  exit /b 1
)
echo  [1/2] Pakete laden ^(beim ersten Mal einige Minuten^) ...
call npm install --no-audit --no-fund
if errorlevel 1 goto fehler
echo.
echo  [2/2] Setup.exe wird gebaut ...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run dist
if errorlevel 1 goto fehler
echo.
echo  Fertig! Die Setup.exe liegt im Ordner "dist".
explorer "%~dp0dist"
pause
exit /b 0

:fehler
echo.
echo  Es ist ein Fehler aufgetreten. Bitte die Meldungen oben abfotografieren.
echo  Tipp: Steht dort etwas von "symbolic link", diese Datei mit Rechtsklick
echo  "Als Administrator ausfuehren" starten.
pause
exit /b 1
