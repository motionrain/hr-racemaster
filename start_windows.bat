@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title HR-RaceMaster v2.6 Live-Konsole (Windows)

REM Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
REM Start- & Erstinstallations-Skript fuer HR-RaceMaster v2.6 unter Windows 10/11
REM Fasst KaRaS, COM1 und die Ampel-Steuerung NICHT an (reiner Lesemodus).

cd /d "%~dp0"

echo ======================================================================
echo   HR-RaceMaster v2.6 - Windows Start ^& Setup
echo ======================================================================
echo   Ordner: %CD%
echo.

where npm >nul 2>&1
if errorlevel 1 (
    echo [FEHLER] Node.js / npm wurde nicht gefunden!
    echo          Bitte installiere Node.js 20 LTS von https://nodejs.org
    pause
    exit /b 1
)

for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
echo [OK] Node.js gefunden: !NODE_VER!

set "PYTHON_CMD="
py -3 --version >nul 2>&1
if not errorlevel 1 set "PYTHON_CMD=py -3"
if not defined PYTHON_CMD (
    python --version >nul 2>&1
    if not errorlevel 1 set "PYTHON_CMD=python"
)
if not defined PYTHON_CMD (
    python3 --version >nul 2>&1
    if not errorlevel 1 set "PYTHON_CMD=python3"
)

if defined PYTHON_CMD (
    for /f "delims=" %%p in ('!PYTHON_CMD! --version 2^>^&1') do set "PY_VER=%%p"
    echo [OK] Python gefunden:  !PY_VER! ^(!PYTHON_CMD!^)
) else (
    echo [WARNUNG] Python 3 nicht gefunden - Web-App startet ohne KaRaS-Bridge.
)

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

echo.
echo [i] Pruefe belegte Ports ^(3000 / 8080^)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000,8080 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }" >nul 2>&1

if not exist "node_modules\autoprefixer" (
    echo [i] Installiere npm-Pakete ^(einmalig^)...
    call npm install
    if errorlevel 1 (
        echo [FEHLER] npm install ist fehlgeschlagen!
        pause
        exit /b 1
    )
)

if not exist ".next\BUILD_ID" (
    echo [i] Erstelle Next.js Produktions-Build ^(einmalig^)...
    call npm run build
    if errorlevel 1 (
        echo [FEHLER] npm run build ist fehlgeschlagen!
        pause
        exit /b 1
    )
)

set "LOCAL_IP=localhost"
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notlike '*Loopback*' } | Sort-Object InterfaceMetric | Select-Object -First 1 -ExpandProperty IPAddress)" 2^>nul`) do (
    if not "%%i"=="" set "LOCAL_IP=%%i"
)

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
echo.

timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"

if defined PYTHON_CMD (
    if exist "scripts\karas_bridge.py" (
        echo [OK] Starte KaRaS Live-Bridge ^(Port 8080^) - Live-Ausgabe:
        !PYTHON_CMD! -u scripts\karas_bridge.py --dir "!KARAS_DIR!"
        pause
    ) else (
        echo [WARNUNG] scripts\karas_bridge.py nicht gefunden.
        pause
    )
) else (
    pause
)

endlocal
