#!/bin/bash
# Stoppt nur den HR-RaceMaster Webserver (lässt KaRaS & COM1 vollständig unberührt)
echo "🛑 Stoppe HR-RaceMaster Webserver (Port 3000)..."
pkill -f "next-server" 2>/dev/null || true
pkill -f "next start" 2>/dev/null || true
echo "✅ Webserver gestoppt. (KaRaS-Bridge läuft bei Bedarf als systemd-Dienst weiter.)"
