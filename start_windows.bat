@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title HR-RaceMaster v2.5 Live-Konsole (Windows)

REM Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
REM Start- & Erstinstallations-Skript fuer HR-RaceMaster unter Windows 10/11
REM Fasst KaRaS, COM1 und die Ampel-Steuerung NICHT an (reiner Lesemodus).

cd /d "%~dp0"

echo ======================================================================
echo   HR-RaceMaster v2.5 - Windows Start ^& Setup
echo ======================================================================
echo   Ordner: %CD%
echo.

REM ----------------------------------------------------------------------
REM 1. Node.js & npm pruefen
REM ----------------------------------------------------------------------
where npm >nul 2>&1
if errorlevel 1 (
    echo [FEHLER] Node.js / npm wurde nicht gefunden!
    echo          Bitte installiere Node.js 20 LTS von https://nodejs.org
    echo          und starte start_windows.bat danach erneut.
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
echo [OK] Node.js gefunden: !NODE_VER!

REM ----------------------------------------------------------------------
REM 2. Python 3 pruefen (py -3 / python / python3 - ignoriert Store-Stub)
REM ----------------------------------------------------------------------
set "PYTHON_CMD="
py -3 --version >nul 2>&1
if not errorlevel 1 (
    set "PYTHON_CMD=py -3"
)
if not defined PYTHON_CMD (
    python --version >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_CMD=python"
    )
)
if not defined PYTHON_CMD (
    python3 --version >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_CMD=python3"
    )
)

if defined PYTHON_CMD (
    for /f "delims=" %%p in ('!PYTHON_CMD! --version 2^>^&1') do set "PY_VER=%%p"
    echo [OK] Python gefunden:  !PY_VER! ^(!PYTHON_CMD!^)
) else (
    echo [WARNUNG] Python 3 wurde nicht gefunden!
    echo           Die Web-App startet trotzdem, aber fuer die KaRaS Live-Bridge
    echo           bitte Python 3 von https://www.python.org installieren
    echo           ^(Haken bei "Add python.exe to PATH" setzen^).
)

REM ----------------------------------------------------------------------
REM 3. KaRaS-Verzeichnis automatisch erkennen (ueberschreibbar per KARAS_DIR)
REM ----------------------------------------------------------------------
if not defined KARAS_DIR (
    if exist "C:\KaRaS" (
        set "KARAS_DIR=C:\KaRaS"
    ) else if exist "D:\KaRaS" (
        set "KARAS_DIR=D:\KaRaS"
    ) else if exist "C:\Program Files (x86)\KaRaS" (
        set "KARAS_DIR=C:\Program Files (x86)\KaRaS"
    ) else if exist "C:\Program Files\KaRaS" (
        set "KARAS_DIR=C:\Program Files\KaRaS"
    ) else (
        set "KARAS_DIR=C:\KaRaS"
    )
)
echo [i] KaRaS-Ordner:      !KARAS_DIR!
if not exist "!KARAS_DIR!\karts.dat" (
    echo [i] Hinweis: !KARAS_DIR!\karts.dat noch nicht gefunden ^(wird geladen sobald vorhanden^).
)

REM ----------------------------------------------------------------------
REM 4. Alte HR-RaceMaster Prozesse auf Port 3000 & 8080 sauber beenden
REM ----------------------------------------------------------------------
echo.
echo [i] Pruefe belegte Ports ^(3000 / 8080^)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000,8080 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }" >nul 2>&1

REM ----------------------------------------------------------------------
REM 5. Erstinstallation: npm-Pakete & Next.js Build bei Bedarf ausfuehren
REM ----------------------------------------------------------------------
if not exist "node_modules\autoprefixer" (
    echo.
    echo [i] Installiere npm-Pakete ^(einmalig, bitte warten^)...
    call npm install
    if errorlevel 1 (
        echo [FEHLER] npm install ist fehlgeschlagen!
        pause
        exit /b 1
    )
)

if not exist ".next\BUILD_ID" (
    echo.
    echo [i] Erstelle Next.js Produktions-Build ^(einmalig, bitte kurz warten^)...
    call npm run build
    if errorlevel 1 (
        echo [FEHLER] npm run build ist fehlgeschlagen!
        pause
        exit /b 1
    )
)

REM ----------------------------------------------------------------------
REM 6. Lokale Netzwerk-IP ermitteln (fuer Tablet, Smartphone Check-In & TV)
REM ----------------------------------------------------------------------
set "LOCAL_IP=localhost"
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notlike '*Loopback*' } | Sort-Object InterfaceMetric | Select-Object -First 1 -ExpandProperty IPAddress)" 2^>nul`) do (
    if not "%%i"=="" set "LOCAL_IP=%%i"
)

REM ----------------------------------------------------------------------
REM 7. HR-RaceMaster Webserver (Port 3000) minimiert starten
REM ----------------------------------------------------------------------
echo.
echo [i] Starte HR-RaceMaster Webserver ^(Port 3000^)...
start "HR-RaceMaster Webserver (Port 3000)" /min cmd /c "npm start > racemaster_web.log 2>&1"

echo.
echo ----------------------------------------------------------------------
echo   Cockpit lokal:         http://localhost:3000
echo   Zuschauer-TV:          http://!LOCAL_IP!:3000/tv
echo   Box-Monitor ^(Fahrer^):  http://!LOCAL_IP!:3000/box
echo   Check-In Event 1:      http://!LOCAL_IP!:3000/mobile?s=1
echo   Check-In Event 2:      http://!LOCAL_IP!:3000/mobile?s=2
echo   Bridge-Status API:     http://localhost:8080/status
echo ----------------------------------------------------------------------
echo   Webserver-Log:         %CD%\racemaster_web.log
echo ----------------------------------------------------------------------
echo.

REM Kurz warten bis Next.js lauscht und Browser automatisch oeffnen
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"

REM ----------------------------------------------------------------------
REM 8. KaRaS Live-Bridge (Port 8080) im Vordergrund als Live-Konsole starten
REM ----------------------------------------------------------------------
if defined PYTHON_CMD (
    if exist "scripts\karas_bridge.py" (
        echo [OK] Starte KaRaS Live-Bridge ^(Port 8080^) - Live-Ausgabe:
        echo      ^(Fenster offen lassen; Strg+C beendet die Bridge^)
        echo.
        !PYTHON_CMD! -u scripts\karas_bridge.py --dir "!KARAS_DIR!"
        echo.
        echo [!] KaRaS-Bridge wurde beendet.
        pause
    ) else (
        echo [WARNUNG] scripts\karas_bridge.py wurde nicht gefunden.
        pause
    )
) else (
    echo [i] Webserver laeuft im Hintergrund auf Port 3000.
    echo     Zum Beenden des Webservers einfach das minimierte Fenster schliessen.
    pause
)

endlocal