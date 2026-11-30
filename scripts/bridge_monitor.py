#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
HR-RaceMaster – Live-Monitor für die KaRaS-Bridge (Port 8080)
Zeigt jede Sekunde alle erfassten Karts, Zeiten, 4-Byte-IDs, Funk-IDs & exakte karts.dat-Namen.
"""

import sys
import time
import json
import urllib.request

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080/status"


def main():
    try:
        while True:
            try:
                with urllib.request.urlopen(URL, timeout=2) as resp:
                    d = json.loads(resp.read().decode("utf-8"))
                print("\033[H\033[J", end="")
                print("=" * 98)
                print("  📡 HR-RaceMaster Live-Bridge-Monitor (Abbruch: Strg+C)")
                print("=" * 98)
                status = "🟢 LÄUFT" if d.get("race_active") else "⏳ WARTET / STOPP"
                print(
                    f"  Status: {status}  |  Datei: {d.get('current_file') or '-'}  |  "
                    f"Starts: {d.get('start_seq', 0)}  |  Stopps: {d.get('stop_seq', 0)}  |  "
                    f"karts.dat IDs: {len(d.get('transponder_map') or {})}"
                )
                print("-" * 98)
                print(f"  {'Kart':>6s} | {'Rnd':>3s} | {'Bestzeit':>9s} | {'Last Lap':>9s} | {'4-Byte ID':>10s} | {'Funk-ID':>7s} | Exakter KaRaS-Name")
                print("-" * 98)

                karts = d.get("karts") or {}
                if not karts:
                    print("  (Noch keine Karts im aktuellen Lauf erfasst – warte auf Überfahrten in KaRaS...)")
                else:
                    def sort_key(kv):
                        v = kv[1]
                        b = v.get("best_lap")
                        return (b if isinstance(b, (int, float)) and b > 0 else 999999, -(v.get("laps") or 0))

                    for k, v in sorted(karts.items(), key=sort_key):
                        best = f"{v['best_lap']:.3f}s" if isinstance(v.get("best_lap"), (int, float)) else "-"
                        last = f"{v['last_lap']:.3f}s" if isinstance(v.get("last_lap"), (int, float)) else "-"
                        tid = str(v.get("transponder_id") or v.get("transponder") or "-")
                        fid = str(v.get("funk_id") or "-")
                        name = str(v.get("exact_name") or v.get("label") or "-")
                        print(f"  {str(k):>6s} | {str(v.get('laps', 0)):>3s} | {best:>9s} | {last:>9s} | {tid:>10s} | {fid:>7s} | {name}")
                print("-" * 98)
                print(f"  Uhrzeit: {time.strftime('%H:%M:%S')}  •  API: {URL}")
            except Exception as e:
                print("\033[H\033[J", end="")
                print(f"⚠  KaRaS-Bridge ({URL}) momentan nicht erreichbar: {e}")
                print("   Prüfe: sudo systemctl status hr-racemaster-bridge.service")
            time.sleep(1.0)
    except KeyboardInterrupt:
        print("\nBeendet.")


if __name__ == "__main__":
    main()
