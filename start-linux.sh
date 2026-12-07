#!/bin/bash
# Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

if [ ! -t 1 ]; then
    if command -v gnome-terminal >/dev/null 2>&1; then
        exec gnome-terminal --title="HR-RaceMaster Live-Konsole" -- "$0"
    elif command -v x-terminal-emulator >/dev/null 2>&1; then
        exec x-terminal-emulator -e "$0"
    fi
fi

cd "$(dirname "$0")"

echo "========================================================"
echo "  🏁 HR-RaceMaster v2.7 Live-Konsole (Linux Mint)"
echo "========================================================"

pkill -9 -f "next-server" 2>/dev/null || true
pkill -9 -f "next start" 2>/dev/null || true
sleep 0.5

if ! command -v npm &> /dev/null; then
    echo "⚠  npm nicht gefunden – starte zuerst ./install-linux.sh"
    read -r -p "Enter zum Beenden..."
    exit 1
fi

if [ ! -d "node_modules" ] || [ ! -d "node_modules/autoprefixer" ]; then
    npm install
fi

if [ ! -f ".next/BUILD_ID" ]; then
    echo "🔨 Erstelle Produktions-Build (bitte kurz warten)..."
    npm run build
fi

if systemctl is-active --quiet hr-racemaster-bridge.service 2>/dev/null; then
    echo "✅ KaRaS Live-Bridge v31.5 läuft über systemd (hr-racemaster-bridge.service)."
    USE_JOURNAL=1
else
    pkill -f "karas_bridge.py" 2>/dev/null || true
    sleep 0.3
    echo "⚡ Starte KaRaS Live-Bridge v31.5 (Port 8080)..."
    nohup python3 -u scripts/karas_bridge.py > /tmp/karas_bridge.log 2>&1 &
    USE_JOURNAL=0
fi

echo "🌐 Starte HR-RaceMaster Webserver (Port 3000)..."
nohup npm start > /tmp/racemaster_web.log 2>&1 &

LOCAL_IP=$(hostname -I | awk '{print $1}')
echo "--------------------------------------------------------"
echo "✅ Lokal am PC:          http://localhost:3000"
echo "📺 Zuschauer-Monitor:    http://${LOCAL_IP:-localhost}:3000/tv"
echo "🏎️  Box-Monitor (Fahrer): http://${LOCAL_IP:-localhost}:3000/box"
echo "📱 Check-In Event 1:     http://${LOCAL_IP:-localhost}:3000/mobile?s=1"
echo "📱 Check-In Event 2:     http://${LOCAL_IP:-localhost}:3000/mobile?s=2"
echo "📡 Bridge-Status:        http://localhost:8080/status"
echo "--------------------------------------------------------"
echo "📡 LIVE-TRANSPONDER-KONSOLE (Strg+C beendet nur diese Ansicht):"
echo ""

(sleep 3 && xdg-open "http://localhost:3000" >/dev/null 2>&1 || true) &
sleep 1
if [ "$USE_JOURNAL" = "1" ]; then
    journalctl -u hr-racemaster-bridge.service -n 20 -f
else
    tail -f /tmp/karas_bridge.log
fi
