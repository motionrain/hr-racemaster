# 🏁 HR-RaceMaster v2.6

**Modulares Kart-Event-Management, Dual-Event-Steuerung, Live-Timing, modernes Zuschauer-TV & A4-Urkunden-Studio – entwickelt für den parallelen, rückwirkungsfreien Betrieb neben KaRaS.**

---

## Kernfunktionen

* **Dual-Event-Betrieb (Event 1 & Event 2 gleichzeitig):** Zwei vollständig isolierte Events mit eigenen Fahrerlisten, Flotten, Gruppen, Rennkarten und separaten Smartphone-Check-In-Links (`/mobile?s=1` und `/mobile?s=2`). Die KaRaS-Bahn-Zuordnung (**„Auf der Bahn“**) lässt sich per 1-Klick umschalten – das aktive Bahn-Event zeichnet im Hintergrund weiter auf, während das zweite Event vorbereitet oder gedruckt wird.
* **Manuelle Kart-Zuweisung pro Fahrer (`🔒`):** Direkt im Setup und im Live-Rennen lässt sich jedem Fahrer sein Kart manuell zuweisen (inkl. automatischem Tausch `⇄` bei Belegung, Sperr-Schutz vor Überschreiben, Erwachsenen-Karts `1–15`, Kinderkarts `Kids 1–8` und freien Zusatz-/Ersatzkarts).
* **Rückwirkungsfreie KaRaS Live-Bridge v31.5 (Lösung B):** Liest `karts.dat` direkt binär (volle 4-Byte-IDs mit sicherem Low-Byte-Fallback + 6-stellige AMB-Funk-IDs + automatische Kids/LR5-Trennung (`Kids 1–8`) + automatischer Live-Reload) und überwacht `RE*.dat` rein lesend. **Kein Eingriff in Wine, `COM1` oder die Ampel-Steuerung.**
* **Transponder- & Kart-Inspektor:** Einblendbare Spalte für exakte `karts.dat`-Kartnamen, 4-Byte-Hex-IDs und AMB-Funk-IDs sowie durchsuchbarer Live-Monitor im Browser (`IDs`) und im Terminal (`scripts/bridge_monitor.py`).
* **Moderne Zuschauer-Anzeige (`/tv`):** Hochkontrastiges Broadcast-Display mit großer **verbleibender Fahrzeit** (inkl. Zehntelsekunden-Endspurt & Fortschrittsbalken), schnellster Runde, „Als Nächstes“-Vorschau und **Monitor-Zoom (`50 % – 130 %` & `Auto`)** für Displays mit niedriger Auflösung (z. B. `?zoom=75&min=10`).
* **DIN-A4 Druck & Urkunden-Studio:** Quali-Gesamtwertungen, Rotationspläne, Finalwertungen sowie das anpassbare Sieger-Urkunden-Studio (Grand-Prix-Pokal, Rennkart-SVG oder eigenes Hintergrundmotiv mit Skalierung/Deckkraft/Position, SHA-256 Telemetrie-Hash & Verifikations-QR-Code).
* **Offline-fähig & Auto-Backup:** Automatische Sicherung im Browser und auf Festplatte (`~/.hr-racemaster-backups`) plus JSON-Export/Import und Offline-ZIP-Updater.

---

## Schnell-Installation unter Linux Mint / Ubuntu

```bash
cd /home/kart/Schreibtisch/hr-racemaster
chmod +x install-linux.sh
./install-linux.sh
```

Der Installer erledigt alles automatisch:
1. Prüft und installiert bei Bedarf `Node.js`, `npm`, `Python 3`, `curl` und `git`.
2. Installiert die Abhängigkeiten (`npm install`) und erstellt den Produktions-Build (`npm run build`).
3. Richtet den Hintergrunddienst **`hr-racemaster-bridge.service`** (`systemd`) ein, der `scripts/karas_bridge.py` v31.5 automatisch beim Systemstart auf Port `8080` startet.
4. Erstellt drei fertige, direkt ausführbare **Desktop-Starter** auf dem Schreibtisch:
   * **`HR-RaceMaster`** – Startet den Webserver (Port `3000`), öffnet das Cockpit im Browser und zeigt das Live-Bridge-Log.
   * **`HR-RaceMaster Zuschauer-TV`** – Öffnet direkt `http://localhost:3000/tv`.
   * **`HR-RaceMaster Box-Monitor`** – Öffnet die Fahreranzeige (`http://localhost:3000/box`) mit extra großer Rundenzeit und grünem Bestzeit-Puls.
   * **`HR-RaceMaster Bridge-Monitor`** – Öffnet die sekündlich aktualisierte Live-Tabelle aller erfassten Karts, 4-Byte-IDs und Funk-IDs.

*(Hinweis: Die Starter können jederzeit mit `./create-desktop-shortcuts.sh` neu erzeugt werden. Falls KaRaS in einem anderen Verzeichnis liegt, einfach `KARAS_DIR=/pfad/zu/KaRaS ./install-linux.sh` ausführen.)*

---

## Wichtige URLs im lokalen Netzwerk

| Ansicht | URL |
| :--- | :--- |
| **Rennleiter-Cockpit** | `http://localhost:3000` |
| **Zuschauer-TV (Monitor)** | `http://localhost:3000/tv` (optional `?zoom=75&min=10`, mit Crossing-Flash) |
| **Box-Monitor (Fahreranzeige)** | `http://localhost:3000/box` (Riesen-Rundenzeit, grünes START, rot blinkendes BOX, grüner Bestzeit-Puls, Zoom) |
| **Smartphone Check-In Event 1** | `http://<LAN-IP>:3000/mobile?s=1` |
| **Smartphone Check-In Event 2** | `http://<LAN-IP>:3000/mobile?s=2` |
| **KaRaS Bridge Status-API** | `http://localhost:8080/status` |

---

## Projektstruktur

```text
hr-racemaster/
├── install-linux.sh                 # Vollautomatischer Linux-Installer
├── start-linux.sh                   # Haupt-Startskript (systemd-kompatibel)
├── stop-linux.sh                    # Webserver sauber stoppen
├── create-desktop-shortcuts.sh      # Desktop-Starter (.desktop) erzeugen
├── github-publish.sh                # GitHub Commit & Push Helfer
├── desktop/                         # Vorgefertigte .desktop Starter-Dateien
├── scripts/
│   ├── karas_bridge.py              # KaRaS Live-Bridge v31.5 (Port 8080)
│   ├── karts_dat_parser.py          # Binär-Parser für karts.dat (4-Byte-IDs)
│   ├── bridge_monitor.py            # Live-Terminal-Tabelle für Port 8080
│   └── hr-racemaster-bridge.service.template
├── public/                          # Logo & Desktop-Icon
├── src/                             # Next.js 14 + TypeScript + Tailwind UI & API
└── LIZENZ.md                        # Verbindliche proprietäre Lizenzbedingungen
```

---

## Auf GitHub veröffentlichen

```bash
cd /home/kart/Schreibtisch/hr-racemaster
./github-publish.sh https://github.com/motionrain/hr-racemaster.git
```

*(Empfehlung: Das GitHub-Repository unbedingt auf **Privat** stellen, um den Quellcode vor unbefugtem Zugriff zu schützen.)*

---

## Urheberrecht & Lizenz

**Copyright © 2026 Hans Richter. Alle Rechte vorbehalten.**

Diese Software (**HR-RaceMaster**) einschließlich sämtlicher Quellcodes, Skripte, Schnittstellen, Konfigurationsdateien, Designs, Grafiken und Dokumentationen ist **streng proprietär und urheberrechtlich geschützt**. Es handelt sich ausdrücklich **nicht um Open-Source-Software**.

Ohne eine vorherige, ausdrückliche und **schriftliche Lizenzvereinbarung** des Urhebers ist jegliche Nutzung untersagt. Insbesondere sind verboten:

* das Installieren, Ausführen oder produktive Betreiben der Software (privat wie gewerblich),
* das Kopieren, Verbreiten, Veröffentlichen, Teilen oder Unterlizenzieren (auch auszugsweise),
* der Verkauf, die Vermietung oder jede Form der Weitergabe an Dritte oder Wettbewerber,
* das Bearbeiten, Umschreiben, Forken, Nachbauen oder Entfernen von Urheberrechtshinweisen,
* die Verwendung des Quellcodes oder der Dokumentation zum Training von KI-Systemen.

Allein der technische Zugang zum Repository, zu Installationsdateien oder zu einem laufenden System begründet **keinerlei Nutzungs- oder Eigentumsrechte**. Zuwiderhandlungen werden zivil- und strafrechtlich verfolgt (§§ 97, 106 UrhG).

Die vollständigen, verbindlichen Bedingungen finden sich in der Datei [`LIZENZ.md`](./LIZENZ.md).
