#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
Proprietäre Software – jede unbefugte Nutzung, Kopie oder Weitergabe ist untersagt.
Siehe LIZENZ.md für vollständige Bedingungen.

HR-RaceMaster – Binär-Parser für KaRaS karts.dat (Lösung B, 4-Byte-ID-sicher + Kids-Trennung)
- Erwachsenen-Karts (SR4 / Black / 2-Drive): "1" .. "15"
- Kinderkarts (LR5 / Kids / Junior):         "Kids 1" .. "Kids 8"
"""

import os
import re
import struct


def is_kids_kart(raw_name: str) -> bool:
    upper = (raw_name or "").upper()
    return ("LR5" in upper) or ("KIDS" in upper) or ("KIND" in upper) or ("JUNIOR" in upper)


def normalize_kart_number(raw_nr: str, raw_name: str, funk_id: str = "") -> str:
    fid = (funk_id or "").strip().upper()
    if fid == "0F49E0":
        return "6"

    kids = is_kids_kart(raw_name)
    upper_name = (raw_name or "").upper()
    if "2 DRIVE" in upper_name or "2DRIVE" in upper_name:
        return "15"

    num = None
    if raw_nr:
        clean_nr = re.sub(r"[^0-9]", "", raw_nr.strip())
        if clean_nr:
            parsed = int(clean_nr)
            if parsed == 33:
                num = 3
            elif 1 <= parsed <= 25:
                num = parsed

    if num is None:
        m_name = re.search(r"(?:Nr\.?|Black|Kids)\s*0*(\d+)", raw_name or "", re.IGNORECASE)
        if m_name:
            parsed = int(m_name.group(1))
            if parsed == 33:
                num = 3
            elif 1 <= parsed <= 25:
                num = parsed

    if num is None:
        return ""

    return f"Kids {num}" if kids else str(num)


def parse_karts_dat(karas_dir: str):
    """
    Parst karts.dat binär (TRAK-Header 0x54 + feste 219-Byte-Datensätze).
    Rückgabe: (id32_map, funk_map, records)
      - id32_map: {int id_u32: (kart_num, label, funk_id)}
      - funk_map: {str funk_id: (kart_num, label, id_u32)}
      - records:  Liste aller gelesenen Datensätze zur Diagnose
    """
    karts_path = os.path.join(karas_dir, "karts.dat")
    id32_map = {}
    funk_map = {}
    records = []

    if not os.path.isfile(karts_path):
        return id32_map, funk_map, records

    try:
        with open(karts_path, "rb") as f:
            data = f.read()
    except OSError:
        return id32_map, funk_map, records

    if len(data) < 0x54 or data[:4] != b"TRAK":
        return id32_map, funk_map, records

    header_count = struct.unpack_from("<I", data, 0x20)[0]
    payload_size = struct.unpack_from("<I", data, 0x44)[0]
    rec_size = payload_size + 4 if 150 <= payload_size <= 400 else 219

    max_possible = (len(data) - 0x54) // rec_size
    rec_count = header_count if 0 < header_count <= max_possible else max_possible

    id_scores = {}
    funk_scores = {}

    for idx in range(rec_count):
        pos = 0x54 + idx * rec_size
        rec = data[pos:pos + rec_size]

        id_u32 = struct.unpack_from("<I", rec, 0)[0]
        if id_u32 == 0:
            continue

        funk_id = rec[4:35].split(b"\x00")[0].decode("ascii", errors="ignore").strip().upper()
        if not re.fullmatch(r"[0-9A-F]{6}", funk_id):
            continue

        laps_abs = struct.unpack_from("<I", rec, 39)[0] if len(rec) >= 43 else 0
        raw_nr = rec[59:63].split(b"\x00")[0].decode("cp1252", errors="replace").strip()
        raw_name = rec[63:127].split(b"\x00")[0].decode("cp1252", errors="replace").strip()
        active_flag = struct.unpack_from("<I", rec, 175)[0] if len(rec) >= 179 else 1
        is_active = (active_flag == 1)

        kart_num = normalize_kart_number(raw_nr, raw_name, funk_id)
        is_placeholder = (
            (("JOHN DOE" in raw_name.upper()) or (raw_name.strip("xX ") == ""))
            and funk_id != "0F49E0"
        )
        label = f"{raw_name} [Nr. {raw_nr or kart_num}]" if raw_name else f"Kart {kart_num or raw_nr}"

        records.append({
            "idx": idx,
            "id_u32": id_u32,
            "id_byte": id_u32 & 0xFF,
            "funk_id": funk_id,
            "raw_nr": raw_nr,
            "raw_name": raw_name,
            "kart_num": kart_num,
            "label": label,
            "active": is_active,
            "laps_abs": laps_abs,
        })

        if not kart_num or is_placeholder:
            continue

        score = (1 if is_active else 0, idx)

        if id_u32 not in id_scores or score > id_scores[id_u32]:
            id_scores[id_u32] = score
            id32_map[id_u32] = (kart_num, label, funk_id)

        if funk_id not in funk_scores or score > funk_scores[funk_id]:
            funk_scores[funk_id] = score
            funk_map[funk_id] = (kart_num, label, id_u32)

    return id32_map, funk_map, records


def format_id_hex(id_u32: int) -> str:
    return f"0x{id_u32:02x}" if id_u32 <= 0xFF else f"0x{id_u32:08x}"


if __name__ == "__main__":
    import sys
    default_dir = os.environ.get("KARAS_DIR") or os.path.expanduser("~/.wine32/drive_c/KaRaS")
    target_dir = sys.argv[1] if len(sys.argv) > 1 else default_dir
    id32_map, funk_map, records = parse_karts_dat(target_dir)
    print(f"Datei: {os.path.join(target_dir, 'karts.dat')}")
    print(f"Gültige Datensätze: {len(records)} | Gemappte 4-Byte-IDs: {len(id32_map)} | Funk-IDs: {len(funk_map)}")
    print("-" * 98)
    for iid in sorted(id32_map.keys(), key=lambda x: (x & 0xFF, x)):
        knum, label, fid = id32_map[iid]
        disp = knum if knum.startswith("Kids ") else f"Kart {knum:>2s}"
        print(f"  {format_id_hex(iid):>10s} | Funk {fid} -> {disp:<8s} | {label}")
