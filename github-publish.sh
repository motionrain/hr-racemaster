#!/bin/bash
# Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
# Hilfsskript zum sauberen Initialisieren, Committen & Pushen auf GitHub

set -e
cd "$(dirname "$0")"

REPO_URL="${1:-https://github.com/motionrain/hr-racemaster.git}"
COMMIT_MSG="${2:-Release v2.6.0: Team-Rennen mit Fahrerwechsel, Einfach/Profi-Modus, Live-Umbenennen, KaRaS Live-Leiste, Box-Monitor mit START/BOX-Signalen, TV Crossing-Flash}"

echo "========================================================"
echo "  🚀 HR-RaceMaster GitHub-Publish"
echo "========================================================"
echo "  Ziel-Repository: $REPO_URL"
echo ""

if [ ! -d ".git" ]; then
    git init -b main
    git remote add origin "$REPO_URL"
    echo "✅ Neues Git-Repository initialisiert (Branch: main)."
else
    if ! git remote get-url origin >/dev/null 2>&1; then
        git remote add origin "$REPO_URL"
    fi
fi

git add .
git status --short
echo ""
read -r -p "Jetzt committen und nach origin/main pushen? [j/N]: " CONFIRM
if [[ "$CONFIRM" =~ ^[jJyY]$ ]]; then
    git commit -m "$COMMIT_MSG" || echo "ℹ  Keine neuen Änderungen zum Committen."
    git push -u origin main
    echo "✅ Erfolgreich auf GitHub veröffentlicht!"
else
    echo "Abgebrochen (Änderungen bleiben gestaged)."
fi
