#!/bin/bash
# Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
# Proprietäre Software – siehe LIZENZ.md.
#
# HR-RaceMaster v2.6 – Vollautomatischer Linux-Installer (Linux Mint / Ubuntu / Debian)
# - Installiert bei Bedarf Node.js, npm, Python 3, curl & git
# - Baut die Next.js Produktions-App (npm install && npm run build)
# - Richtet den rückwirkungsfreien systemd-Dienst hr-racemaster-bridge.service ein
#   (Lösung B: liest karts.dat + RE*.dat, fasst KaRaS / Wine / COM1 NICHT an!)
# - Erstellt ausführbare Desktop-Starter für Hauptprogramm, Zuschauer-TV & Bridge-Monitor

set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
CURRENT_USER="${SUDO_USER:-$USER}"
USER_HOME="$(eval echo "~$CURRENT_USER")"

echo "=================================================================="
echo "  🏁 HR-RaceMaster v2.6 – Linux-Installation (Kartbahn-Edition)"
echo "=================================================================="
echo "  Installationsordner: $APP_DIR"
echo "  Benutzer:            $CURRENT_USER"
echo ""

cd "$APP_DIR"

# 1. System-Abhängigkeiten prüfen & bei Bedarf installieren
MISSING_PKGS=""
command -v python3 >/dev/null 2>&1 || MISSING_PKGS="$MISSING_PKGS python3"
command -v curl >/dev/null 2>&1 || MISSING_PKGS="$MISSING_PKGS curl"
command -v git >/dev/null 2>&1 || MISSING_PKGS="$MISSING_PKGS git"

NEED_NODE=0
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    NEED_NODE=1
else
    NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
    if [ "${NODE_MAJOR:-0}" -lt 18 ]; then
        echo "⚠  Gefundene Node.js-Version ($(node -v)) ist älter als v18."
        NEED_NODE=1
    fi
fi

if [ -n "$MISSING_PKGS" ] || [ "$NEED_NODE" = "1" ]; then
    echo "📦 Installiere fehlende Systempakete..."
    sudo apt-get update
    if [ -n "$MISSING_PKGS" ]; then
        sudo apt-get install -y $MISSING_PKGS
    fi
    if [ "$NEED_NODE" = "1" ]; then
        echo "📦 Installiere Node.js 20 LTS..."
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - || true
        sudo apt-get install -y nodejs || sudo apt-get install -y nodejs npm
    fi
fi

echo "✅ Node.js: $(node -v) | npm: $(npm -v) | Python: $(python3 --version)"

# 2. Ausführungsrechte für alle Skripte setzen
chmod +x "$APP_DIR/install-linux.sh" \
         "$APP_DIR/start-linux.sh" \
         "$APP_DIR/stop-linux.sh" \
         "$APP_DIR/create-desktop-shortcuts.sh" \
         "$APP_DIR/github-publish.sh" \
         "$APP_DIR/scripts/karas_bridge.py" \
         "$APP_DIR/scripts/karts_dat_parser.py" \
         "$APP_DIR/scripts/bridge_monitor.py"

# 3. KaRaS-Ordner automatisch erkennen (überschreibbar via KARAS_DIR=...)
DETECTED_KARAS="${KARAS_DIR:-}"
if [ -z "$DETECTED_KARAS" ]; then
    for cand in \
        "$USER_HOME/.wine32/drive_c/KaRaS" \
        "/home/kart/.wine32/drive_c/KaRaS" \
        "$USER_HOME/.wine/drive_c/KaRaS"
    do
        if [ -d "$cand" ]; then
            DETECTED_KARAS="$cand"
            break
        fi
    done
fi
[ -z "$DETECTED_KARAS" ] && DETECTED_KARAS="$USER_HOME/.wine32/drive_c/KaRaS"

echo "📂 KaRaS-Ordner: $DETECTED_KARAS"
if [ -f "$DETECTED_KARAS/karts.dat" ]; then
    echo "🔍 Prüfe karts.dat (reiner Lesetest)..."
    python3 "$APP_DIR/scripts/karts_dat_parser.py" "$DETECTED_KARAS" | head -n 6 || true
else
    echo "ℹ  Hinweis: $DETECTED_KARAS/karts.dat wurde noch nicht gefunden (wird automatisch geladen, sobald vorhanden)."
fi

# 4. Node-Pakete installieren & Produktions-Build erstellen
echo ""
echo "📦 Installiere npm-Pakete..."
npm install

echo ""
echo "🔨 Erstelle Next.js Produktions-Build (bitte kurz warten)..."
npm run build

# 5. systemd-Hintergrunddienst für die KaRaS Live-Bridge einrichten (Lösung B – 100% ohne COM1-Eingriff)
echo ""
echo "⚙️  Richte systemd-Dienst hr-racemaster-bridge.service ein..."
SERVICE_FILE="/etc/systemd/system/hr-racemaster-bridge.service"
TMP_SERVICE="/tmp/hr-racemaster-bridge.service.$$"

sed -e "s|__USER__|$CURRENT_USER|g" \
    -e "s|__APP_DIR__|$APP_DIR|g" \
    -e "s|__KARAS_DIR__|$DETECTED_KARAS|g" \
    "$APP_DIR/scripts/hr-racemaster-bridge.service.template" > "$TMP_SERVICE"

sudo cp "$TMP_SERVICE" "$SERVICE_FILE"
rm -f "$TMP_SERVICE"

sudo systemctl daemon-reload
sudo systemctl enable hr-racemaster-bridge.service
sudo systemctl restart hr-racemaster-bridge.service
sleep 1

if systemctl is-active --quiet hr-racemaster-bridge.service; then
    echo "✅ Bridge-Dienst läuft (Port 8080, aktiv bei jedem Systemstart)."
else
    echo "⚠  Bridge-Dienst konnte nicht sofort gestartet werden – prüfe: journalctl -u hr-racemaster-bridge.service -n 20"
fi

# 6. Desktop-Starter erstellen
echo ""
"$APP_DIR/create-desktop-shortcuts.sh"

LOCAL_IP="$(hostname -I | awk '{print $1}')"
echo ""
echo "=================================================================="
echo "  ✅ INSTALLATION ABGESCHLOSSEN!"
echo "=================================================================="
echo "  🖥️  Start per Doppelklick auf dem Desktop: HR-RaceMaster"
echo "  📺 Zuschauer-Monitor (TV):                http://${LOCAL_IP:-localhost}:3000/tv"
echo "  🏎️  Box-Monitor (Fahreranzeige):          http://${LOCAL_IP:-localhost}:3000/box"
echo "  📱 Smartphone Check-In (Event 1):         http://${LOCAL_IP:-localhost}:3000/mobile?s=1"
echo "  📱 Smartphone Check-In (Event 2):         http://${LOCAL_IP:-localhost}:3000/mobile?s=2"
echo "  📡 Bridge-API (Port 8080):                http://localhost:8080/status"
echo "=================================================================="
