<p align="center">
  <img src="./public/hr-racemaster-logo.svg" alt="HR-RaceMaster – Kart Timing System" width="600" />
</p>

<h1 align="center">🏁 HR-RaceMaster v2.9.3</h1>

<p align="center">
  <strong>Professionelles Kart-Event-Management, Dual-Event-Steuerung, rückwirkungsfreies KaRaS Live-Timing, Broadcast-Zuschauer-TV, Fahrer-Box-Monitor &amp; DIN-A4 Urkunden-Studio</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-2.9.3-f59e0b?style=for-the-badge" alt="Version 2.9.3" />
  <img src="https://img.shields.io/badge/KaRaS_Bridge-v31.6-10b981?style=for-the-badge" alt="KaRaS Bridge v31.6" />
  <img src="https://img.shields.io/badge/Stack-Next.js_14_%E2%80%A2_TypeScript_%E2%80%A2_Python_3-0ea5e9?style=for-the-badge" alt="Next.js 14 TypeScript Python 3" />
  <img src="https://img.shields.io/badge/OS-Linux_Mint_%E2%80%A2_Windows-6366f1?style=for-the-badge" alt="Linux Mint & Windows" />
  <img src="https://img.shields.io/badge/Lizenz-Propriet%C3%A4r-ef4444?style=for-the-badge" alt="Proprietäre Lizenz" />
</p>

---

## Inhaltsverzeichnis

1. [Überblick & Systemarchitektur](#überblick--systemarchitektur)
2. [Alle Funktionen im Überblick](#alle-funktionen-im-überblick)
   - [Dual-Event-Betrieb & Kompakter Header](#1-dual-event-betrieb--kompakter-header)
   - [Rennmodi: GP, KartRolling & Team-Rennen](#2-rennmodi-gp-kartrolling--team-rennen)
   - [Kart-First-Zuweisung & Flotten-Management](#3-kart-first-zuweisung--flotten-management)
   - [Flexible Gruppen- & Final-Steuerung](#4-flexible-gruppen---final-steuerung)
   - [KaRaS Live-Bridge v31.6 & Fernsteuerung (F5/F6)](#5-karas-live-bridge-v316--fernsteuerung-f5f6)
   - [Zuschauer-TV (`/tv`)](#6-zuschauer-tv-tv)
   - [Box-Monitor / Fahreranzeige (`/box`) & Ritter-Effekt](#7-box-monitor--fahreranzeige-box--ritter-effekt)
   - [DIN-A4 Druck & Sieger-Urkunden-Studio](#8-din-a4-druck--sieger-urkunden-studio)
   - [Offline-Backup, Auto-Save & Update-Manager](#9-offline-backup-auto-save--update-manager)
3. [Der 5-Schritte-Workflow an der Bahn](#der-5-schritte-workflow-an-der-bahn)
4. [Installation & Start (Linux Mint & Windows)](#installation--start-linux-mint--windows)
5. [URLs, Tastenkürzel & API-Endpunkte](#urls-tastenkürzel--api-endpunkte)
6. [Fehlerbehebung (Troubleshooting)](#fehlerbehebung-troubleshooting)
7. [Projektstruktur](#projektstruktur)
8. [Auf GitHub veröffentlichen](#auf-github-veröffentlichen)
9. [Urheberrecht & Lizenz](#urheberrecht--lizenz)

---

## Überblick & Systemarchitektur

**HR-RaceMaster** erweitert bestehende **KaRaS**-Kartbahn-Installationen um eine moderne, lokal gehostete Rennleitungs-, Zuschauer-, Fahrer- und Druck-Plattform – **100 % offline, ohne Cloud-Zwang und ohne laufende Abokosten**.

Das System arbeitet nach dem **rückwirkungsfreien Bridge-Prinzip (Lösung B)**: Die Python-Bridge liest `karts.dat` und `RE*.dat` ausschließlich im Lesemodus aus. **Es erfolgt keinerlei Eingriff in `COM1`, den AMB-Decoder, Wine-Treiber oder die physische USB-Relais-Ampelsteuerung.**

```text
┌─────────────────────────┐     COM1 / LPT1      ┌──────────────────────────────┐
│  AMB-Decoder & Ampel    │ ◄──────────────────► │  KaRaS (Wine / Windows)      │
└─────────────────────────┘                      │  schreibt karts.dat & RE*.dat│
                                                 └──────────────┬───────────────┘
                                                                │ nur lesend (250 ms)
                                                                ▼
┌─────────────────────────┐   HTTP :8080/status  ┌──────────────────────────────┐
│  KaRaS-Fernstart        │ ◄─── (F5/F6/0x3B5) ──┤  karas_bridge.py v31.6       │
│  /api/karas-control     │                      │  (Fahrzeit, 0x2a08, Runden)  │
└─────────────────────────┘                      └──────────────┬───────────────┘
                                                                │
                                                                ▼
                                                 ┌──────────────────────────────┐
                                                 │  HR-RaceMaster (Next.js :3000)│
                                                 └──────┬───────┬───────┬───────┘
                                                        │       │       │
                          ┌─────────────────────────────┘       │       └────────────────────────┐
                          ▼                                     ▼                                ▼
            ┌───────────────────────────┐         ┌───────────────────────────┐    ┌──────────────────────────┐
            │  Rennleiter-Cockpit (/)   │         │  Zuschauer-TV (/tv)       │    │  Box-Monitor (/box)      │
            │  + Check-In (/mobile)     │         │  Broadcast & Restzeit     │    │  Ampel-Modus & Ritter-FX │
            └───────────────────────────┘         └───────────────────────────┘    └──────────────────────────┘
```

---

## Alle Funktionen im Überblick

### 1. Dual-Event-Betrieb & Kompakter Header

* **Zwei unabhängige Events parallel (`Event 1` & `Event 2`):** Vollständig getrennte Fahrerlisten, Kart-Flotten, Gruppen, Läufe und separate Smartphone-Check-In-Links (`/mobile?s=1` und `/mobile?s=2`).
* **1-Klick Bahn-Zuordnung (`Bahn` / `Aktivieren`):** Bestimmt, welches Event aktuell live mit KaRaS verbunden ist. Das aktive Bahn-Event zeichnet auch im Hintergrund weiter auf, während das zweite Event vorbereitet oder gedruckt wird.
* **Einfach- & Profi-Modus:** Im **Einfach-Modus** blendet das Cockpit geführte Kurzhilfen ein und hält die Oberfläche besonders schlank; im **Profi-Modus** stehen alle Detailwerkzeuge (Dual-Event, Kart-Pools, Test-Impulse, Transponder-Details) direkt bereit.
* **Aufgeräumter 2-Zeilen-Header:** Bündiges `1680px`-Framing mit klar gruppierter Werkzeugleiste (**Modus:** `Einfach | Profi`, **Monitore:** `TV | Box | IDs | QR`, **System:** `Backup | Update | Hilfe | Hell/Dunkel`) sowie 5-Schritte-Navigation direkt neben dem Event-Umschalter.

### 2. Rennmodi: GP, KartRolling & Team-Rennen

| Rennmodus | Beschreibung | Wertung |
| :--- | :--- | :--- |
| **🏆 GP Rennen** | Optionales Warm-up, 1 bis 5 Qualifyings und anschließende Finalläufe (langsamste Finalgruppe startet zuerst, Gruppe A fährt um den Gesamtsieg). | Quali: schnellste Runde · Finale: Rundenanzahl / Position |
| **🔄 KartRolling (Kart-Rotation)** | Jeder Fahrer fährt reihum jedes feste Kart seiner Gruppe – maximale Fairness bei unterschiedlichen Karts. | Gesamtzeit über alle Läufe → Final-Einteilung |
| **🤝 Team-Rennen (Langstrecke)** | Teams mit mehreren Fahrern, definierbarem Startfahrer, konfigurierbarer Rennzeit und Pflicht-Fahrerwechseln. | Rundenanzahl inkl. Live-Fahrerwechsel (`+ Wechsel`) im Hauptlauf **und** im Finale, Status-Ampel (Rot/Gelb/Grün) & Wechsel-Protokoll |

### 3. Kart-First-Zuweisung & Flotten-Management

* **Flexible Flotte:** Erwachsenen-Karts (`Kart 1–15`, inkl. 2-Drive), Kinderkarts (`Kids 1–8`, einzeln oder als Kombi zuschaltbar) sowie beliebige freie Zusatz-/Ersatzkarts. Deaktivierte Karts werden überall sofort bereinigt.
* **Feste Kart-Nummern (Kart → Fahrer):** Die oben aktivierten Karts stehen links als feste, unveränderliche Zeilen in Flotten-Reihenfolge – beim Zuweisen, Tauschen oder Entfernen eines Fahrers springt keine Kart-Nummer mehr um.
* **Einzelne Gruppen-Kart-Auswahl:** Im Gruppen-Pool lassen sich Karts einzeln ab- und anwählen (bis auf `0`, inklusive *„Alle abwählen“* und *„1..N wählen“*), ohne dass andere Karts blockweise verschoben werden.
* **Manuell als Standard + 1-Klick Automatik:** Standardmäßig bleiben Kart-Slots frei (`– Fahrer wählen –`) für gezielte manuelle Zuweisung; daneben stehen jederzeit **`Auto-Zuweisen`**, **`Fahrer auslosen`** und **`Leeren`** bereit (bewegen ausschließlich die Fahrer, niemals die Kart-Nummern).
* **Live-Zuweisung & direktes Umbenennen:** Fahrer können jederzeit mitten im Rennen einem Kart zugewiesen oder getauscht werden – **gefahrene Runden, Bestzeiten und Transponder-Daten bleiben dabei fest am Kart**. Unzugewiesene Karts, die live über die Zeitschleife fahren, erscheinen automatisch im Zuweisungs-Banner über der Tabelle. Jeder Fahrername lässt sich per Klick/Stift-Icon in Namensliste, Setup, Matrix, Live-Rennen und Finale sofort umbenennen (inkl. sauberer ID-Nachführung beim Löschen).

### 4. Flexible Gruppen- & Final-Steuerung

* **Vertikale Renn-Übersicht (`RunOverviewSidebar`):** Zeigt links neben der Live- und Final-Tabelle auf einen Blick den Gesamtfortschritt (*Gefahren / Läuft / Noch offen*), Filter (*Alle / Offen / Fertig*) und alle Warm-ups, Qualifyings, KartRolling-/Team-Läufe und Finalläufe.
* **Manuelles Verschieben im Setup:** Bei mehreren Gruppen lässt sich jeder Fahrer per 1-Klick (`→ Gr. B` / `→ Gr. A` bzw. Gruppen-Dropdown) in eine Wunschgruppe verschieben – und per **`Gruppen ausgleichen`** wieder fair verteilen.
* **Qualifying-Gesamtauswertung direkt sichtbar:** Sobald die Qualifyings abgeschlossen sind, zeigt der Tab **Finale** oben automatisch die kombinierte **Qualifying-Gesamtauswertung aller Gruppen (`#1` bis `#N`)** mit Bestzeit, Gesamtzeit, Startplatz-Zuteilung und 1-Klick-Button **`Quali-Gesamtwertung drucken (A4)`**.
* **Gerechte Final-Aufteilung (Standard) + Umschalter:** Finalläufe werden standardmäßig gerecht geteilt (z. B. 10 Fahrer bei max. 7 Karts = **`5 / 5`** statt `7 / 3`, 11 Fahrer = **`6 / 5`**). Per 1-Klick lässt sich bei Bedarf jederzeit auf **`Top-Finale voll`** umschalten.
* **Startaufstellung nach Pole & Final-Manager:** Vor Rennstart stehen Finalisten sauber nach **`Pole P1, P2, P3 …`** sortiert. Über die Spalte **`Gruppe / DNS`** und das Menü **`+ Fahrer / Nachzügler hinzufügen…`** lassen sich Fahrer zwischen Finalgruppen verschieben (`⇄ Gr. A/B`), Ausfälle (DNS) sauber entfernen (Startplätze rücken nach) oder Nachzügler spontan auf ein freies Kart setzen. Ein laufendes Finale bleibt auch bei einem Tab-Wechsel stabil mit KaRaS und `/tv` verbunden.

### 5. KaRaS Live-Bridge v31.6 & Fernsteuerung (F5/F6)

* **Direkter Binär-Parser (`karts_dat_parser.py`):** Liest alle 4-Byte-Transponder-IDs (mit Low-Byte-Fallback), 6-stellige AMB-Funk-IDs, exakte Kartnamen sowie `Kids 1–8` / `LR5`-Zuordnungen direkt aus `karts.dat` (mit automatischem Live-Reload bei Änderungen).
* **Präzise Rennstart-, Rennende- & Fahrzeit-Erkennung (`karas_bridge.py` v31.6):**
  * Liest direkt aus dem `TRAK`-Dateikopf und Rennblock der laufenden `RE*.dat` die eingestellte **KaRaS-Fahrzeit (`+0x0C`)**, den **Rennmodus (`+0x18`: Zeitrennen vs. Rundenrennen)**, die **Rennnummer (`+0x04`)** sowie das echte **Aktiv-Flag (`+0x2A08`)**.
  * Erkennt jedes Rennende zuverlässig innerhalb von 250 ms – sowohl bei regulärem Zeitablauf als auch bei manuellem Abbruch (*Rennen beenden*), selbst wenn KaRaS den Block an Ort und Stelle (in-place) überschreibt.
  * Synchronisiert die in KaRaS eingestellte Fahrzeit automatisch ins RaceMaster-Cockpit und auf `/tv` (ohne manuelles Nachstellen).
* **KaRaS-Fernstart & -Stopp aus dem Cockpit (`/api/karas-control`):** Über den Schalter **`KaRaS F5/F6: AN / AUS`** lösen die Buttons **`Starten`** und **`Stopp`** im RaceMaster (auch vom Tablet) direkt das Rennen in KaRaS aus:
  * **Linux Mint (Wine):** Aktiviert KaRaS via `xdotool`, öffnet bei Bedarf das Starterfenster (`F12`), sendet `F5`/`F6` und bestätigt den Dialog *„F-Taste“* automatisch.
  * **Windows:** Sendet direkt die interne Win32-Fernstarter-Nachricht `0x03B5` (`1` = Start, `2` = Stopp) an das KaRaS-Hauptfenster – **komplett ohne Bestätigungs-Popup**.
* **Sichere Wiederholung:** Beendete Läufe lassen sich jederzeit über **`Bereit`** oder **`Neu starten`** (mit Sicherheitsabfrage bei vorhandenen Runden) sauber zurücksetzen.

### 6. Zuschauer-TV (`/tv`)

* **Broadcast-Design:** Hochkontrastige Live-Rangliste mit großem Countdown der **verbleibenden Fahrzeit** (automatisch aus KaRaS übernommen, inkl. Zehntelsekunden-Endspurt in den letzten 30 Sekunden & Fortschrittsbalken), Rundenrennen-Anzeige, schnellster Laufrunde und „Als Nächstes“-Vorschau.
* **Live-Crossing-Flash:** Kurzes Aufblitzen bei jeder Zieldurchfahrt (Gelb = Durchfahrt, Grün = persönliche Bestzeit, Violett = neue Laufbestzeit).
* **Team-Anzeige:** Zeigt im Team-Modus den aktuell fahrenden Piloten sowie den Wechsel-Fortschritt (`Wechsel X/Y`) live an.
* **Monitor-Zoom:** Stufenlose Skalierung (`50 % – 130 %`, Presets `65 % / 75 % / 85 % / 100 %` & **`Auto`**) für beliebige TV- und Beamer-Auflösungen.

### 7. Box-Monitor / Fahreranzeige (`/box`) & Ritter-Effekt

* **Reiner Ampel-Modus (ohne Zeitvorgabe):** Synchronisiert sich exakt wie die echte Strecken-Ampel direkt über KaRaS:
  * **Rennstart (Ampel Grün):** Zeigt sofort und durchgehend ein großes grünes **`START`**, bis das erste Kart seine erste gezeitete Runde fährt.
  * **Laufendes Rennen:** Riesengroße Rundenzeit in der Mitte, vergrößerte **Position (`Pos`)** oben, dazu `Rnd`, `Kart` (+ optional Fahrer-/Teamname), `Laufzeit`, `Bestzeit` und `Diff`. Kein Timer bricht die Anzeige vorzeitig ab.
  * **Rennende / Abbruch (Ampel Rot):** Schaltet im selben Moment auf ein unübersehbares, rot blinkendes **`BOX`** um und bleibt bis zum nächsten Start aktiv.
* **Motivations-Effekt für die schnellste Laufrunde („Ritter-Effekt“, v2.9.3):**
  * Fährt ein Pilot die **schnellste Runde im aktuellen Lauf**, blinkt die große Rundenzeit (und Bestzeit unten) schnell im Wechsel **Grün/Violett** (**ohne Skalierung**, damit die Zahl beim Vorbeifahren gestochen scharf bleibt), während die Vektorgrafik `public/ritter-schwert.svg` als leuchtendes Hintergrundmotiv erscheint.
  * Direkt in der schwebenden Steuerleiste per **`Ritter: AN / AUS`** (oder URL `?knight=0` / `?knight=1`) jederzeit ein- und ausschaltbar und über **`Test Bestzeit`**, **`Test PB`**, **`Test START`** und **`Test BOX`** sofort testbar.

### 8. DIN-A4 Druck & Sieger-Urkunden-Studio

In Tab **5 (A4 Druck & Urkunde)** stehen 6 druckoptimierte Layouts (inkl. PDF-Export via Browser-Druckdialog) bereit:

1. **Quali-Gesamtwertung** (Gruppen-Matrix, Gesamtliste oder kombiniert)
2. **Rotationsplan (Boxengasse)** (kompakte Kart-Übersicht pro Gruppe & Lauf)
3. **Aktueller Lauf** (Einzelergebnis des gewählten Qualifyings / Team-Laufs)
4. **Finale Einzelgruppe** (inkl. Startplatz, Runden, Bestzeit sowie Team-Fahrern & Wechseln)
5. **Finale Gesamtwertung** (alle Finalgruppen kombiniert als offizielles Endergebnis)
6. **Vollbild DIN-A4 Sieger-Urkunde (Urkunden-Studio):**
   * **100 % Final-basiert:** Sobald Finalläufe existieren, richten sich Dropdown-Reihenfolge, Vorauswahl (**Platz #1 = Finalsieger**), Platzierung, Final-Gruppe, Final-Bestzeit, Runden und Team-Fahrer strikt nach dem offiziellen Final-Endergebnis.
   * **Frei gestaltbar:** Wahl zwischen Pokal-Kranz, Rennkart-SVG, Minimal-Stil oder eigenem Hintergrundbild (Skalierung, Deckkraft und X/Y-Position stufenlos einstellbar), 3 Farbschemata (`Gold`, `Motorsport-Rot`, `Carbon`), eigenes Event-Logo, **SHA-256 Telemetrie-Hash** und scannbarer **Verifikations-QR-Code**.

### 9. Offline-Backup, Auto-Save & Update-Manager

* **Doppelte Datensicherheit:** Automatisches Speichern im Browser (`localStorage`) sowie auf der lokalen Festplatte (`~/.hr-racemaster-backups`) über `/api/backup`.
* **JSON-Export & -Import:** Komplette Sicherung beider Events (inkl. Teams, Zeiten, Zuweisungen und Logo) auf Knopfdruck.
* **Integrierter Update-Dialog:** Prüft optional GitHub-Releases oder spielt Offline-ZIP-Patches direkt ein (`/api/update`).

---

## Der 5-Schritte-Workflow an der Bahn

1. **Setup & Karts (Tab 1):** Rennmodus wählen (`GP`, `KartRolling`, `Team`), aktive Karts anklicken, Fahrer/Teams eintragen (oder per Smartphone-QR einchecken lassen) und jedem festen Kart seinen Fahrer zuweisen (manuell oder per `Auto-Zuweisen` / `Auslosen`). Auf **`Starten & Live`** klicken.
2. **Gruppen & Plan (Tab 2):** Gesamtübersicht aller Gruppen, Läufe und Kart-Rotationen prüfen oder bei Bedarf als Boxengassen-Plan ausdrucken.
3. **Live-Rennen (Tab 3):** Rennen über **`Starten`** (oder direkt in KaRaS) auslösen. Live-Zeiten fließen automatisch ein; Fahrer-Zuweisungen, Umbenennungen oder Team-Wechsel (`+ Wechsel`) sind jederzeit live möglich.
4. **Finale (Tab 4):** Oben die **Qualifying-Gesamtauswertung** prüfen (optional drucken), ggf. Aufteilung (`Gerecht` vs. `Top-Finale voll`), Gruppenwechsel (`⇄ Gr. A/B`), DNS oder Nachzügler anpassen und die Finalläufe starten (langsamste Gruppe zuerst, Gruppe A zum Abschluss).
5. **A4 Druck & Urkunde (Tab 5):** Offizielle Ergebnislisten drucken und im **Urkunden-Studio** die Sieger-Urkunden (automatisch nach Final-Endergebnis sortiert) ausgeben.

---

## Installation & Start (Linux Mint & Windows)

### Linux Mint / Ubuntu (Produktions-PC an der Bahn)

```bash
cd /home/kart/Schreibtisch/hr-racemaster
chmod +x install-linux.sh
./install-linux.sh
```

**Optional (empfohlen für KaRaS-Fernstart per F5/F6 aus dem Cockpit):**

```bash
sudo apt update && sudo apt install -y xdotool
```

Der Installer erledigt automatisch:
1. Prüfung/Installation von `Node.js`, `npm`, `Python 3`, `curl` und `git`.
2. Abhängigkeiten (`npm install`) und Produktions-Build (`npm run build`).
3. Einrichtung des Hintergrunddienstes **`hr-racemaster-bridge.service`** (`systemd`), der `scripts/karas_bridge.py` v31.6 beim Hochfahren auf Port `8080` startet.
4. Anlage von vier fertigen **Desktop-Startern** (jederzeit erneuerbar via `./create-desktop-shortcuts.sh`):
   * **`HR-RaceMaster`** – Startet Webserver (Port `3000`), öffnet das Cockpit und zeigt das Bridge-Log.
   * **`HR-RaceMaster Zuschauer-TV`** – Öffnet direkt `http://localhost:3000/tv`.
   * **`HR-RaceMaster Box-Monitor`** – Öffnet direkt `http://localhost:3000/box`.
   * **`HR-RaceMaster Bridge-Monitor`** – Live-Terminal-Tabelle aller Transponder-IDs und Funk-IDs (`scripts/bridge_monitor.py`).

*(Abweichender KaRaS-Pfad: `KARAS_DIR=/pfad/zu/KaRaS ./install-linux.sh`)*

**Nützliche Wartungsbefehle unter Linux:**

```bash
# Nach einem Patch-Update neu bauen & Webserver neu starten
cd /home/kart/Schreibtisch/hr-racemaster
npm run build
pkill -9 -f "next-server" 2>/dev/null || true
pkill -9 -f "next start" 2>/dev/null || true
nohup npm start > /tmp/racemaster_web.log 2>&1 &

# KaRaS Bridge-Dienst neu starten & Status prüfen
sudo systemctl restart hr-racemaster-bridge.service
sudo systemctl status hr-racemaster-bridge.service --no-pager

# Bridge-Live-Log verfolgen
journalctl -u hr-racemaster-bridge.service -f
```

---

### Windows (Layout-, Test- & Ersatz-PC)

Voraussetzungen: **Node.js (LTS)** und **Python 3** (mit Option *„Add to PATH“* bzw. `py`-Launcher).

1. Projektordner entpacken (Standard-KaRaS-Pfad: `C:\KaRaS`, optional über Umgebungsvariable `KARAS_DIR` anpassbar).
2. **`start_windows.bat`** per Doppelklick starten:
   * Installiert beim ersten Start automatisch `npm`-Pakete und erstellt den Produktions-Build.
   * Startet die KaRaS Live-Bridge v31.6 (Port `8080`) und den Next.js-Webserver (Port `3000`).
   * Öffnet das Cockpit im Browser; der KaRaS-Fernstart funktioniert unter Windows automatisch popup-frei über Win32 `PostMessage`.
3. **Nach einem Patch-Update unter Windows:** Einmal den Ordner `.next` im Projektverzeichnis löschen und `start_windows.bat` erneut starten.

---

## URLs, Tastenkürzel & API-Endpunkte

### Web-Ansichten im lokalen Netzwerk

| Ansicht | URL | Optionale Parameter |
| :--- | :--- | :--- |
| **Rennleiter-Cockpit** | `http://localhost:3000` | — |
| **Zuschauer-TV (Monitor)** | `http://localhost:3000/tv` | `?zoom=75`, `?zoom=auto`, `?min=10` |
| **Box-Monitor (Fahreranzeige)** | `http://localhost:3000/box` | `?zoom=85`, `?zoom=auto`, `?knight=1` / `?knight=0` |
| **Smartphone Check-In Event 1** | `http://<LAN-IP>:3000/mobile?s=1` | — |
| **Smartphone Check-In Event 2** | `http://<LAN-IP>:3000/mobile?s=2` | — |

### Tastenkürzel auf `/tv` und `/box`

| Taste | Aktion |
| :--- | :--- |
| **`+`** / **`-`** | Monitor-Zoom in 5 %-Schritten vergrößern / verkleinern |
| **`0`** | Zoom auf `100 %` zurücksetzen |
| **`A`** | Automatische Skalierung (`Auto`) aktivieren |
| **`F`** | Vollbild ein- / ausschalten |

### Lokale HTTP- & Bridge-Endpunkte

| Endpunkt | Port | Funktion |
| :--- | :---: | :--- |
| `GET /status` | `8080` | Live-JSON der Bridge (`race_active`, `race_duration_min`, `remaining_sec`, `karts`, `last_passing`, `transponder_map`, `funk_map`) |
| `POST /manual_start` · `/stop` · `/reset` | `8080` | Bridge-Status direkt steuern (ohne Eingriff in KaRaS-Hardware) |
| `GET / POST /api/karas-control` | `3000` | Status & Fernauslösung von KaRaS (`start`, `stop`, `open_starter`) |
| `GET / POST /api/spectator` | `3000` | Synchronisation zwischen Cockpit, `/tv` und `/box` |
| `GET / POST /api/event` | `3000` | Live-Sync der Fahrerlisten für Smartphone Check-In (`/mobile`) |
| `GET / POST /api/backup` | `3000` | Lokales Festplatten-Backup (`~/.hr-racemaster-backups`) |
| `GET / POST /api/update` | `3000` | GitHub-Update-Prüfung & Offline-ZIP-Installation |

---

## Fehlerbehebung (Troubleshooting)

* **KaRaS empfängt unter Linux (Wine) plötzlich keine Transponder mehr:**
  Wine sauber beenden, Cache/Temp leeren, USB-Seriell-Port prüfen und `karas.exe` aus dem Programmordner neu starten (alternativ per 1-Klick-Desktop-Tool **`KaRaS Transponder-Fix`**):
  ```bash
  WINEPREFIX=/home/kart/.wine32 wineserver -k
  rm -rf ~/.cache/wine/* /home/kart/.wine32/drive_c/users/*/Temp/* /tmp/karas_com1
  ls -la /dev/ttyUSB* /home/kart/.wine32/dosdevices/com1
  cd /home/kart/.wine32/drive_c/KaRaS && WINEPREFIX=/home/kart/.wine32 WINEARCH=win32 wine karas.exe
  ```
* **KaRaS-Fernstart (`F5`/`F6`) reagiert unter Linux nicht:**
  Prüfen, ob `xdotool` installiert ist (`which xdotool`), ob `karas.exe` sichtbar auf demselben X11-Display (`:0`) läuft und ob im Cockpit **`KaRaS F5/F6: AN`** aktiviert ist.
* **Änderungen nach einem Patch sind im Browser noch nicht sichtbar:**
  Unter Windows den Ordner `.next` löschen und `start_windows.bat` neu starten; unter Linux `npm run build` ausführen und den `next`-Prozess neu starten. Im Browser einmal mit `Strg + F5` neu laden.
* **Test der `karts.dat`-Zuordnung ohne laufendes Rennen:**
  ```bash
  python3 scripts/karas_bridge.py --test-karts
  ```

---

## Projektstruktur

```text
hr-racemaster/
├── README.md                                 # Vollständige System-Dokumentation
├── LIZENZ.md                                 # Verbindliche proprietäre Lizenzbedingungen
├── package.json                              # Next.js 14 / React 18 / Tailwind / Lucide
├── install-linux.sh                          # Vollautomatischer Linux-Installer
├── start-linux.sh                            # Linux-Startskript (systemd-kompatibel)
├── stop-linux.sh                             # Webserver sauber stoppen
├── start_windows.bat                         # Windows-Startskript (Build + Bridge + Webserver)
├── create-desktop-shortcuts.sh               # Linux Desktop-Starter erzeugen
├── github-publish.sh                         # GitHub Commit & Push Helfer
├── desktop/                                  # .desktop Starter-Vorlagen
├── scripts/
│   ├── karas_bridge.py                       # KaRaS Live-Bridge v31.6 (Port 8080)
│   ├── karts_dat_parser.py                   # Binär-Parser für karts.dat (4-Byte- & Funk-IDs)
│   ├── bridge_monitor.py                     # Live-Terminal-Tabelle für Port 8080
│   └── hr-racemaster-bridge.service.template # systemd-Vorlage für Autostart
├── public/
│   ├── hr-racemaster-logo.svg / .png         # Haupt-Logo (Banner, Cockpit, TV, Urkunden)
│   ├── ritter-schwert.svg                    # Ritter-Hintergrundgrafik für Bestzeit (/box)
│   ├── Racekart_.svg                         # Rennkart-Wasserzeichen für Urkunden-Studio
│   └── hr-racemaster-icon.* / favicon.ico    # App- & Desktop-Icons
└── src/
    ├── types/kart.ts                         # Zentrale TypeScript-Datenmodelle
    ├── lib/raceLogic.ts                      # Gruppen-, Rotations-, Quali- & Final-Logik
    ├── hooks/useKarasBridge.ts               # Live-Bridge-Hook, Zeit-Sync & Fernstart
    ├── components/
    │   ├── Header.tsx                        # Kompakter 2-Zeilen-Header & Dual-Event-Bar
    │   ├── StepSetup.tsx                     # Schritt 1: Modi, Flotte, Fahrer & Feste Karts
    │   ├── StepRotationBoard.tsx             # Schritt 2: Gruppen- & Rotations-Matrix
    │   ├── StepLiveCards.tsx                 # Schritt 3: Live-Rennen & Kart→Fahrer-Zuweisung
    │   ├── StepFinals.tsx                    # Schritt 4: Quali-Auswertung & Final-Manager
    │   ├── StepPrintA4.tsx                   # Schritt 5: DIN-A4 Druck & Urkunden-Studio
    │   ├── RunOverviewSidebar.tsx            # Vertikale Renn-Übersicht mit Fortschritt
    │   ├── KarasLiveStrip.tsx                # Live-Transponder-Statusleiste
    │   ├── TransponderInspectorModal.tsx     # Durchsuchbarer karts.dat- & Live-Inspektor
    │   ├── QrCodeModal.tsx                   # Smartphone Check-In QR-Code Generator
    │   ├── BackupModal.tsx                   # Auto-Backup & JSON Export/Import
    │   └── HelpUpdateModal.tsx               # Hilfe, Logo-Upload & Offline-ZIP-Updater
    └── app/
        ├── page.tsx                          # Haupt-Cockpit (Dual-Event State & Sync)
        ├── tv/page.tsx                       # Zuschauer-TV (Broadcast-Display)
        ├── box/page.tsx                      # Box-Monitor (Ampel-Modus & Ritter-Effekt)
        ├── mobile/page.tsx                   # Smartphone Check-In für Fahrer
        └── api/
            ├── karas-control/route.ts        # KaRaS-Fernstart (Linux xdotool / Win32 0x03B5)
            ├── spectator/route.ts            # Live-Sync-API für /tv und /box
            ├── event/route.ts                # Fahrer-Sync-API für /mobile
            ├── backup/route.ts               # Lokales Festplatten-Backup
            └── update/route.ts               # Update-Check & Offline-ZIP-Updater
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
