#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
Proprietäre Software – jede unbefugte Nutzung, Kopie oder Weitergabe ist untersagt.
Siehe LIZENZ.md für vollständige Bedingungen.

HR-RaceMaster – KaRaS Live-Bridge v31.5 (Lösung B, rückwirkungsfrei)
- Liest karts.dat direkt binär (volle 4-Byte-IDs + Funk-IDs + automatischer Live-Reload)
- Überwacht RE*.dat im reinen Lesemodus (kein Eingriff in COM1 / Wine / Ampel!)
- Liefert exakte Kartnamen, 4-Byte-ID, Funk-ID und Millisekunden-Start-/Stoppzeit für /tv
- HTTP JSON-API auf Port 8080 (/status, /reset, /manual_start, /stop)
"""

import os
import re
import sys
import glob
import time
import json
import struct
import signal
import argparse
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from karts_dat_parser import parse_karts_dat, format_id_hex, normalize_kart_number


def detect_default_karas_dir() -> str:
    env_dir = os.environ.get("KARAS_DIR")
    if env_dir:
        return env_dir
    if os.name == "nt":
        return r"C:\KaRaS"
    candidates = [
        "/home/kart/.wine32/drive_c/KaRaS",
        os.path.expanduser("~/.wine32/drive_c/KaRaS"),
        os.path.expanduser("~/.wine/drive_c/KaRaS"),
    ]
    for cand in candidates:
        if os.path.isdir(cand):
            return cand
    return candidates[0]


DEFAULT_KARAS_DIR = detect_default_karas_dir()
DEFAULT_PORT = int(os.environ.get("BRIDGE_PORT", "8080"))

BASE_TRANSPONDER_TABLE = {
    0x3D: ("Kids 5", "Sodi LR5 Premium Nr5 [Nr. 5]"),
    0x3F: ("Kids 1", "Sodi LR5 Premium Nr1 [Nr. 1]"),
    0x41: ("13", "Sodi SR4 Nr.13 [Nr. 13]"),
    0x49: ("Kids 8", "Sodi LR5 Premium Nr8 [Nr. 8]"),
    0x4C: ("Kids 1", "Sodi LR5 Premium Nr1 [Nr. 1]"),
    0x4F: ("5", "Sodi SR4 Nr.5 [Nr. 5]"),
    0x50: ("Kids 3", "Sodi LR5 Premium Nr3 [Nr. 3]"),
    0x53: ("Kids 2", "Sodi LR5 Premium Nr2 [Nr. 2]"),
    0x5D: ("Kids 6", "Sodi LR5 Premium Nr6 [Nr. 6]"),
    0x5E: ("15", "Sodi 2 Drive [Nr. 15]"),
    0x60: ("4", "Sodi SR4 Nr.10 [Nr. 4]"),
    0x61: ("1", "Sodi SR4 Nr.1 [Nr. 1]"),
    0x62: ("3", "Sodi SR4 Nr.3 [Nr. 3]"),
    0x64: ("12", "Sodi SR4 Nr.12 [Nr. 12]"),
}

TRANSPONDER_TO_KART = {}
TRANSPONDER_LABELS = {}
TRANSPONDER_FUNK_IDS = {}
TRANSPONDER_LOWBYTE_TO_KEY = {}
KARTLIST_NAME_TO_NUM = {}
LAST_DETECTED_META = {}
_LAST_KARTS_DAT_MTIME = 0.0

state_lock = threading.Lock()
stop_event = threading.Event()
waiting_for_new_start = False
seen_counter = 0

bridge_state = {
    "version": "v31.5-karts.dat",
    "race_active": False,
    "start_seq": 0,
    "stop_seq": 0,
    "pass_seq": 0,
    "last_passing": None,
    "current_file": "",
    "updated_at": 0.0,
    "race_started_at": None,
    "race_stopped_at": None,
    "start_block_head": "",
    "karts": {},
    "transponder_map": {},
    "funk_map": {},
    "last_raw_packets": [],
}


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def parse_kartlist_log(karas_dir: str):
    KARTLIST_NAME_TO_NUM.clear()
    log_candidates = [
        os.path.join(karas_dir, "Kartlist.Log"),
        os.path.join(karas_dir, "Kartlist.txt"),
        os.path.join(karas_dir, "kartlist.log"),
    ]
    records = []
    for path in log_candidates:
        if not os.path.exists(path):
            continue
        try:
            raw_text = open(path, "rb").read().decode("cp850", errors="replace")
            blocks = re.split(r"\n\s*Nr\.:\s*", raw_text)
            for idx, b in enumerate(blocks[1:], 1):
                m_nr = re.match(r"([^\s]+)\s+Name:\s*(.+?)\s+Eigt\.:", b)
                m_fid = re.search(r"Funk-ID:\s*([0-9A-Fa-f]+)", b)
                if not m_nr:
                    continue
                raw_nr = m_nr.group(1).strip()
                raw_name = m_nr.group(2).strip()
                funk_id = m_fid.group(1).strip().upper() if m_fid else ""
                norm_num = normalize_kart_number(raw_nr, raw_name, funk_id)
                if norm_num:
                    KARTLIST_NAME_TO_NUM[raw_name.lower()] = (norm_num, raw_nr, raw_name)
                    records.append((idx, raw_nr, raw_name, funk_id, norm_num))
            if records:
                break
        except Exception:
            pass
    return records


def scan_binary_for_kart_mappings(data: bytes):
    found = {}
    pattern = re.compile(rb"(?:Sodi|Black\s*\d)[^\x00\r\n]{0,35}", re.IGNORECASE)
    for m in pattern.finditer(data):
        pos = m.start()
        if pos < 32:
            continue
        name_str = m.group(0).decode("cp1252", errors="ignore").strip()
        trans_id = struct.unpack_from("<I", data, pos - 32)[0]
        if trans_id == 0 or (trans_id & 0xFF) == 0 or (trans_id & 0xFF) > 250:
            continue
        key = name_str.lower()
        if key in KARTLIST_NAME_TO_NUM:
            norm_num, raw_nr, _ = KARTLIST_NAME_TO_NUM[key]
            found[trans_id] = (norm_num, f"{name_str} [Nr. {raw_nr}]")
        else:
            norm_num = normalize_kart_number("", name_str)
            if norm_num:
                found[trans_id] = (norm_num, name_str)
    return found


def format_map_entry(k_num: str, label: str) -> str:
    prefix = k_num if str(k_num).startswith("Kids ") else f"Kart {k_num}"
    return f"{prefix} ({label})"


def load_transponder_mappings(karas_dir: str, quiet: bool = False):
    global _LAST_KARTS_DAT_MTIME

    karts_path = os.path.join(karas_dir, "karts.dat")
    if os.path.isfile(karts_path):
        try:
            _LAST_KARTS_DAT_MTIME = os.path.getmtime(karts_path)
        except OSError:
            pass

    id32_map, funk_map, _ = parse_karts_dat(karas_dir)

    new_t2k = {}
    new_lbl = {}
    new_fid = {}
    new_low = {}
    covered_low_bytes = set()

    # 1) Primärquelle: karts.dat (volle 4-Byte-IDs + Funk-IDs + Kids-Trennung)
    for id_u32, (k_num, label, fid) in id32_map.items():
        new_t2k[id_u32] = k_num
        new_lbl[id_u32] = label
        new_fid[id_u32] = fid
        lb = id_u32 & 0xFF
        covered_low_bytes.add(lb)
        if lb not in new_low or id_u32 > new_low[lb]:
            new_low[lb] = id_u32

    # 2) Fallback-Tabelle nur für IDs, die nicht in karts.dat stehen
    for t_id, (k_num, label) in BASE_TRANSPONDER_TABLE.items():
        if t_id not in new_t2k and (t_id & 0xFF) not in covered_low_bytes:
            new_t2k[t_id] = k_num
            new_lbl[t_id] = label
            new_low.setdefault(t_id & 0xFF, t_id)

    # 3) Optionale Ergänzung unbekannter IDs aus RE*.dat (überschreibt karts.dat niemals)
    if not id32_map:
        parse_kartlist_log(karas_dir)
    re_files = (
        glob.glob(os.path.join(karas_dir, "RE*.dat")) +
        glob.glob(os.path.join(karas_dir, "RE*.DAT"))
    )
    re_files.sort(key=os.path.getmtime)
    for rf in re_files[-5:]:
        try:
            raw = open(rf, "rb").read()
            for t_id, (k_num, label) in scan_binary_for_kart_mappings(raw).items():
                if t_id not in new_t2k:
                    new_t2k[t_id] = k_num
                    new_lbl[t_id] = label
                    new_low.setdefault(t_id & 0xFF, t_id)
        except Exception:
            pass

    TRANSPONDER_TO_KART.clear()
    TRANSPONDER_TO_KART.update(new_t2k)
    TRANSPONDER_LABELS.clear()
    TRANSPONDER_LABELS.update(new_lbl)
    TRANSPONDER_FUNK_IDS.clear()
    TRANSPONDER_FUNK_IDS.update(new_fid)
    TRANSPONDER_LOWBYTE_TO_KEY.clear()
    TRANSPONDER_LOWBYTE_TO_KEY.update(new_low)

    with state_lock:
        bridge_state["transponder_map"] = {
            format_id_hex(k): format_map_entry(v, TRANSPONDER_LABELS.get(k, ""))
            for k, v in sorted(TRANSPONDER_TO_KART.items(), key=lambda kv: (kv[0] & 0xFF, kv[0]))
        }
        bridge_state["funk_map"] = {
            fid: format_map_entry(k_num, label)
            for fid, (k_num, label, _id32) in sorted(funk_map.items())
        }

    if not quiet:
        print(
            f"[HR-RaceMaster Bridge v31.5-karts.dat] {len(id32_map)} Karts direkt aus karts.dat "
            f"({len(funk_map)} Funk-IDs, {len(TRANSPONDER_TO_KART)} IDs gesamt aktiv).",
            flush=True,
        )

def refresh_karts_dat_if_changed(karas_dir: str):
    global _LAST_KARTS_DAT_MTIME
    karts_path = os.path.join(karas_dir, "karts.dat")
    if not os.path.isfile(karts_path):
        return
    try:
        mt = os.path.getmtime(karts_path)
    except OSError:
        return
    if mt != _LAST_KARTS_DAT_MTIME:
        load_transponder_mappings(karas_dir, quiet=False)


def get_latest_re_file(directory: str):
    files = (
        glob.glob(os.path.join(directory, "RE*.dat")) +
        glob.glob(os.path.join(directory, "RE*.DAT"))
    )
    return max(files, key=os.path.getmtime) if files else None


def reset_heat_stats(wait_for_new_start: bool = True):
    global waiting_for_new_start, seen_counter
    with state_lock:
        bridge_state["karts"] = {}
        LAST_DETECTED_META.clear()
        bridge_state["last_raw_packets"] = []
        bridge_state["last_passing"] = None
        bridge_state["race_active"] = False
        bridge_state["race_started_at"] = None
        bridge_state["race_stopped_at"] = None
        bridge_state["updated_at"] = time.time()
        waiting_for_new_start = wait_for_new_start
        seen_counter = 0


def parse_16byte_lap_packet(packet: bytes):
    if len(packet) != 16:
        return None, 0, None, False, ""
    if packet.startswith(b"\x01\x00\x00\x00") or packet.startswith(b"\x02\x00\x00\x00"):
        return None, 0, None, False, ""

    trans_id_32 = struct.unpack_from("<I", packet, 0)[0]
    trans_id_8 = packet[0]
    crossing_num, total_cs, lap_cs = struct.unpack("<III", packet[4:16])

    if trans_id_32 == 0 or trans_id_8 == 0 or not (1 <= crossing_num <= 500) or total_cs == 0:
        return None, 0, None, False, ""

    matched_key = None
    if trans_id_32 in TRANSPONDER_TO_KART:
        matched_key = trans_id_32
    elif trans_id_8 in TRANSPONDER_TO_KART:
        matched_key = trans_id_8
    elif trans_id_8 in TRANSPONDER_LOWBYTE_TO_KEY:
        matched_key = TRANSPONDER_LOWBYTE_TO_KEY[trans_id_8]

    if matched_key is not None:
        kart_str = str(TRANSPONDER_TO_KART[matched_key])
        label = TRANSPONDER_LABELS.get(matched_key, format_id_hex(trans_id_32))
    elif 1 <= trans_id_32 <= 25:
        kart_str = str(trans_id_32)
        label = f"Direkt-ID {trans_id_32}"
    else:
        kart_str = str(trans_id_8)
        label = f"Transponder {format_id_hex(trans_id_32)}"

    lap_sec = round(lap_cs / 100.0, 3)

    if crossing_num != 1 and not (100 <= lap_cs <= 30000):
        return None, 0, None, False, ""

    tp_hex = format_id_hex(trans_id_32)
    funk_id = (
        TRANSPONDER_FUNK_IDS.get(trans_id_32)
        or (TRANSPONDER_FUNK_IDS.get(matched_key, "") if matched_key is not None else "")
    )
    LAST_DETECTED_META[kart_str] = {
        "transponder": tp_hex,
        "transponder_id": tp_hex,
        "funk_id": funk_id,
        "label": label,
        "exact_name": label,
    }

    if crossing_num == 1:
        return kart_str, 0, lap_sec, True, label

    completed_laps = crossing_num - 1
    return kart_str, completed_laps, lap_sec, False, label

def extract_lap_packets_from_chunk(chunk: bytes):
    packets = []
    if len(chunk) < 16:
        return packets
    off = 0
    while off + 16 <= len(chunk):
        parsed = parse_16byte_lap_packet(chunk[off:off + 16])
        if parsed[0] is not None:
            packets.append(parsed)
            off += 16
        else:
            off += 4
    return packets

def record_lap(kart_str: str, completed_laps: int, lap_sec: float, is_first_crossing: bool):
    global waiting_for_new_start, seen_counter
    now = time.time()
    meta = LAST_DETECTED_META.get(str(kart_str), {})

    with state_lock:
        if waiting_for_new_start:
            if is_first_crossing or completed_laps == 1:
                waiting_for_new_start = False
                bridge_state["race_active"] = True
                if not bridge_state["race_started_at"]:
                    bridge_state["race_started_at"] = int(now * 1000)
                bridge_state["race_stopped_at"] = None
            else:
                return

        if not bridge_state["race_active"]:
            bridge_state["race_active"] = True
            if not bridge_state["race_started_at"]:
                bridge_state["race_started_at"] = int(now * 1000)

        entry = bridge_state["karts"].get(kart_str)
        if entry is None:
            seen_counter += 1
            entry = {
                "kart": kart_str,
                "active": True,
                "laps": 0,
                "last_lap": None,
                "best_lap": None,
                "first_seen": seen_counter,
            }
            bridge_state["karts"][kart_str] = entry

        entry["active"] = True
        if meta:
            entry.update(meta)

        prev_best = entry["best_lap"]
        prev_overall_best = None
        for k_other in bridge_state["karts"].values():
            ob = k_other.get("best_lap")
            if isinstance(ob, (int, float)) and ob > 0:
                if prev_overall_best is None or ob < prev_overall_best:
                    prev_overall_best = ob

        is_pb = False
        is_overall_best = False
        if not is_first_crossing:
            if completed_laps >= entry["laps"]:
                entry["laps"] = completed_laps
            entry["last_lap"] = lap_sec
            if prev_best is None:
                entry["best_lap"] = lap_sec
            elif lap_sec < prev_best:
                entry["best_lap"] = lap_sec
                is_pb = True
            if prev_overall_best is not None and lap_sec < prev_overall_best:
                is_overall_best = True

        bridge_state["pass_seq"] += 1
        pass_seq = bridge_state["pass_seq"]
        entry["last_pass_seq"] = pass_seq
        entry["last_pass_ts"] = int(now * 1000)

        bridge_state["last_passing"] = {
            "seq": pass_seq,
            "ts": int(now * 1000),
            "kart": kart_str,
            "laps": entry["laps"],
            "lap_sec": lap_sec,
            "best_lap": entry["best_lap"],
            "first": is_first_crossing,
            "is_pb": is_pb,
            "is_overall_best": is_overall_best,
            "transponder_id": meta.get("transponder_id", ""),
            "funk_id": meta.get("funk_id", ""),
            "label": meta.get("label", ""),
        }

        bridge_state["updated_at"] = now
        pkts = bridge_state["last_raw_packets"]
        pkts.append({
            "seq": pass_seq,
            "ts": round(now, 2),
            "kart": kart_str,
            "laps": completed_laps,
            "lap_sec": lap_sec,
            "first": is_first_crossing,
            "is_pb": is_pb,
            "is_overall_best": is_overall_best,
            "transponder_id": meta.get("transponder_id", ""),
            "funk_id": meta.get("funk_id", ""),
            "label": meta.get("label", ""),
        })
        if len(pkts) > 40:
            del pkts[:-40]

        if is_first_crossing:
            print(
                f"📡 [START] Kart {kart_str:>2s} | {meta.get('label', '')} "
                f"(ID {meta.get('transponder_id', '-')} / Funk {meta.get('funk_id', '-')})",
                flush=True,
            )
        else:
            print(
                f"⏱️  [RUNDE {completed_laps:2d}] Kart {kart_str:>2s} -> {lap_sec:6.3f}s "
                f"(Best: {entry['best_lap']:.3f}s) | {meta.get('label', '')}",
                flush=True,
            )


def is_karas_stop_chunk(chunk: bytes) -> bool:
    clen = len(chunk)
    if clen < 64 or clen >= 4000:
        return False
    if b"##STOP" in chunk:
        return True
    # Wenn gültige Rundenpakete enthalten sind, ist es kein reines Stoppsignal
    if extract_lap_packets_from_chunk(chunk):
        return False
    if clen >= 120 and (clen % 16 != 0 or clen >= 256):
        return True
    return False


def watcher_loop(karas_dir: str):
    global waiting_for_new_start
    current_file = None
    file_pos = 0

    print(f"[HR-RaceMaster Bridge v31.5] Überwache KaRaS-Ordner: {karas_dir}", flush=True)

    while not stop_event.is_set():
        try:
            refresh_karts_dat_if_changed(karas_dir)
            latest_file = get_latest_re_file(karas_dir)

            if latest_file != current_file:
                current_file = latest_file
                if current_file and os.path.exists(current_file):
                    with open(current_file, "rb") as f:
                        raw_all = f.read()
                        for t_id, (k_num, label) in scan_binary_for_kart_mappings(raw_all).items():
                            if t_id not in TRANSPONDER_TO_KART:
                                TRANSPONDER_TO_KART[t_id] = k_num
                                TRANSPONDER_LABELS[t_id] = label
                        file_pos = f.tell()
                    with state_lock:
                        bridge_state["current_file"] = os.path.basename(current_file)
                    print(
                        f"[i] Aktive Tagesdatei: {os.path.basename(current_file)} (Start-Offset {file_pos})",
                        flush=True,
                    )
                else:
                    file_pos = 0

            if current_file and os.path.exists(current_file):
                sz = os.path.getsize(current_file)
                if sz < file_pos:
                    file_pos = 0

                if sz > file_pos:
                    with open(current_file, "rb") as f:
                        f.seek(file_pos)
                        chunk = f.read()

                    if chunk:
                        chunk_len = len(chunk)
                        now = time.time()

                        if chunk_len >= 4000:
                            load_transponder_mappings(karas_dir, quiet=True)
                            for t_id, (k_num, label) in scan_binary_for_kart_mappings(chunk).items():
                                if t_id not in TRANSPONDER_TO_KART:
                                    TRANSPONDER_TO_KART[t_id] = k_num
                                    TRANSPONDER_LABELS[t_id] = label

                            file_pos += chunk_len
                            reset_heat_stats(wait_for_new_start=False)
                            with state_lock:
                                bridge_state["race_active"] = True
                                bridge_state["start_seq"] += 1
                                bridge_state["updated_at"] = now
                                bridge_state["race_started_at"] = int(now * 1000)
                                bridge_state["race_stopped_at"] = None
                                bridge_state["start_block_head"] = chunk[:96].hex()
                            print(f"\n🟢 [!] RENNSTART ERKANNT! ({chunk_len} Bytes Startblock)", flush=True)

                        elif is_karas_stop_chunk(chunk):
                            file_pos += chunk_len
                            with state_lock:
                                if bridge_state["race_active"]:
                                    bridge_state["stop_seq"] += 1
                                bridge_state["race_active"] = False
                                bridge_state["updated_at"] = now
                                waiting_for_new_start = True
                                bridge_state["race_stopped_at"] = int(now * 1000)
                            print(f"\n🏁 [!] RENNENDE / STOPP ERKANNT! ({chunk_len} Bytes Signal)", flush=True)

                        else:
                            file_pos += chunk_len
                            lap_packets = extract_lap_packets_from_chunk(chunk)
                            for kart_str, completed_laps, lap_sec, is_first, _lbl in lap_packets:
                                record_lap(kart_str, completed_laps, lap_sec, is_first)
        except Exception as e:
            print(f"[WARN] Watcher-Fehler: {e}", flush=True)

        time.sleep(0.25)


class BridgeHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def _send_json(self, payload: dict, code: int = 200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send_json({"ok": True})

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/status", "/"):
            with state_lock:
                self._send_json(bridge_state)
        elif path == "/reset":
            reset_heat_stats(wait_for_new_start=True)
            with state_lock:
                self._send_json({
                    "ok": True,
                    "action": "reset",
                    "start_seq": bridge_state["start_seq"],
                    "stop_seq": bridge_state["stop_seq"],
                })
        elif path == "/manual_start":
            reset_heat_stats(wait_for_new_start=False)
            now = time.time()
            with state_lock:
                bridge_state["race_active"] = True
                bridge_state["start_seq"] += 1
                bridge_state["updated_at"] = now
                bridge_state["race_started_at"] = int(now * 1000)
                bridge_state["race_stopped_at"] = None
                self._send_json({
                    "ok": True,
                    "action": "manual_start",
                    "start_seq": bridge_state["start_seq"],
                    "stop_seq": bridge_state["stop_seq"],
                })
        elif path == "/stop":
            now = time.time()
            with state_lock:
                if bridge_state["race_active"]:
                    bridge_state["stop_seq"] += 1
                bridge_state["race_active"] = False
                bridge_state["updated_at"] = now
                bridge_state["race_stopped_at"] = int(now * 1000)
                self._send_json({
                    "ok": True,
                    "action": "stop",
                    "stop_seq": bridge_state["stop_seq"],
                })
        else:
            self._send_json({"error": "not found"}, code=404)

    def do_POST(self):
        self.do_GET()


def main():
    parser = argparse.ArgumentParser(
        description="HR-RaceMaster KaRaS Live-Bridge v31.5 (karts.dat + RE*.dat, ohne COM1-Eingriff)"
    )
    parser.add_argument("--dir", default=DEFAULT_KARAS_DIR, help="Pfad zum KaRaS-Ordner")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="HTTP-Port (Standard: 8080)")
    parser.add_argument("--test-karts", action="store_true", help="Nur karts.dat prüfen und beenden")
    args = parser.parse_args()

    if args.test_karts:
        id32_map, funk_map, records = parse_karts_dat(args.dir)
        print(f"Datei: {os.path.join(args.dir, 'karts.dat')}")
        print(f"Gültige Datensätze: {len(records)} | Gemappte 4-Byte-IDs: {len(id32_map)} | Funk-IDs: {len(funk_map)}")
        print("-" * 98)
        for iid in sorted(id32_map.keys(), key=lambda x: (x & 0xFF, x)):
            knum, label, fid = id32_map[iid]
            print(f"  {format_id_hex(iid):>10s} | Funk {fid} -> Kart {knum:>2s} | {label}")
        return

    load_transponder_mappings(args.dir)

    threading.Thread(target=watcher_loop, args=(args.dir,), daemon=True).start()

    server = ReusableThreadingHTTPServer(("0.0.0.0", args.port), BridgeHandler)

    def handle_sig(*_):
        stop_event.set()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGINT, handle_sig)
    signal.signal(signal.SIGTERM, handle_sig)

    print(f"[HR-RaceMaster Bridge v31.5] API läuft auf http://0.0.0.0:{args.port}/status", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
