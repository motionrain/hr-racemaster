#!/bin/bash
# Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
# Erstellt ausführbare Desktop-Starter für Linux Mint / Ubuntu (Cinnamon, XFCE, MATE, GNOME)

set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
ICON_PATH="$APP_DIR/public/hr-racemaster-icon.svg"
[ ! -f "$ICON_PATH" ] && ICON_PATH="$APP_DIR/src/app/icon.svg"

DESKTOP_DIR=""
if command -v xdg-user-dir >/dev/null 2>&1; then
    DESKTOP_DIR="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
fi
if [ -z "$DESKTOP_DIR" ] || [ ! -d "$DESKTOP_DIR" ]; then
    if [ -d "$HOME/Schreibtisch" ]; then
        DESKTOP_DIR="$HOME/Schreibtisch"
    elif [ -d "$HOME/Desktop" ]; then
        DESKTOP_DIR="$HOME/Desktop"
    else
        DESKTOP_DIR="$HOME/Desktop"
        mkdir -p "$DESKTOP_DIR"
    fi
fi

mkdir -p "$APP_DIR/desktop"

make_shortcut() {
    local filename="$1"
    local content="$2"

    # 1) Kopie im Repo-Ordner desktop/
    printf "%s\n" "$content" > "$APP_DIR/desktop/$filename"
    chmod +x "$APP_DIR/desktop/$filename"

    # 2) Direkter Starter auf dem Desktop
    printf "%s\n" "$content" > "$DESKTOP_DIR/$filename"
    chmod +x "$DESKTOP_DIR/$filename"

    # Cinnamon / GNOME / Mint: Starter als vertrauenswürdig markieren
    if command -v gio >/dev/null 2>&1; then
        gio set "$DESKTOP_DIR/$filename" metadata::trusted true 2>/dev/null || true
    fi
}

# 1. Hauptstarter: HR-RaceMaster Cockpit + Webserver
make_shortcut "HR-RaceMaster.desktop" "[Desktop Entry]
Version=1.0
Type=Application
Name=HR-RaceMaster
GenericName=Kart Event Management
Comment=HR-RaceMaster v2.6 starten (Webserver, Dual-Event & KaRaS Live-Konsole)
Exec=$APP_DIR/start-linux.sh
Path=$APP_DIR
Icon=$ICON_PATH
Terminal=true
Categories=Utility;Sports;
StartupNotify=true"

# 2. Zuschauer-TV Starter (öffnet /tv direkt im Browser)
make_shortcut "HR-RaceMaster-TV.desktop" "[Desktop Entry]
Version=1.0
Type=Application
Name=HR-RaceMaster Zuschauer-TV
GenericName=Live Timing Display
Comment=Moderne Zuschauer-Anzeige (/tv) mit Restzeit & Zoom öffnen
Exec=bash -c 'xdg-open \"http://localhost:3000/tv\" >/dev/null 2>&1 || google-chrome --kiosk \"http://localhost:3000/tv\" >/dev/null 2>&1 || firefox \"http://localhost:3000/tv\"'
Path=$APP_DIR
Icon=$ICON_PATH
Terminal=false
Categories=Utility;Sports;
StartupNotify=true"

# 3. Live-Bridge-Monitor (Terminal-Tabelle mit 4-Byte-IDs & Funk-IDs)
make_shortcut "HR-RaceMaster-LiveMonitor.desktop" "[Desktop Entry]
Version=1.0
Type=Application
Name=HR-RaceMaster Bridge-Monitor
GenericName=KaRaS Bridge Live-Tabelle
Comment=Live-Tabelle aller erfassten Karts, 4-Byte-IDs & Funk-IDs (Port 8080)
Exec=python3 -u $APP_DIR/scripts/bridge_monitor.py
Path=$APP_DIR
Icon=$ICON_PATH
Terminal=true
Categories=Utility;System;
StartupNotify=true"

# 4. Fahreranzeige / Box-Monitor Starter (öffnet /box direkt im Browser)
make_shortcut "HR-RaceMaster-BoxMonitor.desktop" "[Desktop Entry]
Version=1.0
Type=Application
Name=HR-RaceMaster Box-Monitor
GenericName=Fahreranzeige
Comment=Fahreranzeige / Box-Monitor (/box) mit Riesen-Rundenzeit & Bestzeit-Puls öffnen
Exec=bash -c 'xdg-open \"http://localhost:3000/box\" >/dev/null 2>&1 || google-chrome --kiosk \"http://localhost:3000/box\" >/dev/null 2>&1 || firefox \"http://localhost:3000/box\"'
Path=$APP_DIR
Icon=$ICON_PATH
Terminal=false
Categories=Utility;Sports;
StartupNotify=true"

echo "✅ Desktop-Starter erfolgreich erstellt in: $DESKTOP_DIR"
echo "   • HR-RaceMaster.desktop"
echo "   • HR-RaceMaster-TV.desktop"
echo "   • HR-RaceMaster-BoxMonitor.desktop"
echo "   • HR-RaceMaster-LiveMonitor.desktop"
