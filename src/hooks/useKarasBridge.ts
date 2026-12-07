// src/hooks/useKarasBridge.ts
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  CatalogTransponderRecord,
  DetectedTransponderRecord,
  KarasBridgeSnapshot,
  SessionCard,
  SessionDriverEntry,
} from '../types/kart';

interface UseKarasBridgeProps {
  activeCard: SessionCard | undefined;
  trackKey: string;
  onUpdateCard: (updated: SessionCard) => void;
  onDetectedGroupKarts?: (groupName: string, kartNames: string[]) => void;
}

interface RawBridgeKart {
  best_lap?: number;
  last_lap?: number;
  laps?: number;
  active?: boolean;
  first_seen?: number;
  label?: string;
  exact_name?: string;
  transponder?: string;
  transponder_id?: string;
  funk_id?: string;
}

interface ParsedMapInfo {
  kartNum: string;
  exactKartName: string;
}

export function normalizeBridgeKartKey(kartName: string): string {
  const clean = (kartName || '').trim();
  const mKids = clean.match(/^Kids\s*0*(\d+)/i);
  if (mKids) return `Kids ${parseInt(mKids[1], 10)}`;
  return clean.replace(/\D/g, '');
}

export function formatBridgeKartName(key: string): string {
  return /^Kids\s+\d+/i.test(key) ? key : `Kart ${key}`;
}

function parseMapValue(val: string): ParsedMapInfo {
  const mKids = String(val || '').match(/^(?:Kart\s+)?(Kids\s+\d+)\s*\((.+)\)\s*$/i);
  if (mKids) {
    return { kartNum: mKids[1].replace(/\s+/g, ' '), exactKartName: mKids[2].trim() };
  }
  const m = String(val || '').match(/^Kart\s+(\d+)\s*\((.+)\)\s*$/i);
  if (m) {
    return { kartNum: m[1], exactKartName: m[2].trim() };
  }
  const mNum = String(val || '').match(/(\d+)/);
  return {
    kartNum: mNum ? mNum[1] : '',
    exactKartName: String(val || '').trim(),
  };
}

function normalizeExactLabel(raw: string): string {
  return String(raw || '').trim();
}

function buildBridgeSnapshot(
  data: Record<string, unknown>,
  online: boolean
): KarasBridgeSnapshot {
  const kartsObj =
    data.karts && typeof data.karts === 'object'
      ? (data.karts as Record<string, RawBridgeKart>)
      : {};
  const transponderMap =
    data.transponder_map && typeof data.transponder_map === 'object'
      ? (data.transponder_map as Record<string, string>)
      : {};
  const funkMap =
    data.funk_map && typeof data.funk_map === 'object'
      ? (data.funk_map as Record<string, string>)
      : {};
  const rawPackets = Array.isArray(data.last_raw_packets)
    ? (data.last_raw_packets as Record<string, unknown>[])
    : [];

  // Nach Kart-Nummer gruppierte Indizes aus karts.dat (transponder_map & funk_map)
  const tpByKart: Record<string, { id: string; exactName: string }[]> = {};
  const funkByKart: Record<string, { fid: string; exactName: string }[]> = {};
  const funkByLabel: Record<string, string> = {};

  Object.entries(funkMap).forEach(([fid, val]) => {
    const parsed = parseMapValue(val);
    if (!parsed.kartNum) return;
    if (!funkByKart[parsed.kartNum]) funkByKart[parsed.kartNum] = [];
    funkByKart[parsed.kartNum].push({ fid, exactName: parsed.exactKartName });
    if (parsed.exactKartName) {
      funkByLabel[`${parsed.kartNum}::${parsed.exactKartName.toLowerCase()}`] = fid;
    }
  });

  Object.entries(transponderMap).forEach(([tid, val]) => {
    const parsed = parseMapValue(val);
    if (!parsed.kartNum) return;
    if (!tpByKart[parsed.kartNum]) tpByKart[parsed.kartNum] = [];
    tpByKart[parsed.kartNum].push({ id: tid, exactName: parsed.exactKartName });
  });

  // Roh-Pakete rückwärts scannen, um die zuletzt exakt erfasste Transponder-ID / Label pro Kart zu finden
  const lastPacketByKart: Record<
    string,
    { label?: string; transponderId?: string; funkId?: string }
  > = {};
  for (let i = rawPackets.length - 1; i >= 0; i--) {
    const pkt = rawPackets[i];
    if (!pkt || typeof pkt !== 'object') continue;
    const kRaw = normalizeBridgeKartKey(String(pkt.kart ?? pkt.kart_num ?? ''));
    if (!kRaw || lastPacketByKart[kRaw]) continue;
    lastPacketByKart[kRaw] = {
      label: typeof pkt.label === 'string' ? pkt.label : undefined,
      transponderId:
        typeof pkt.transponder === 'string'
          ? pkt.transponder
          : typeof pkt.transponder_id === 'string'
          ? pkt.transponder_id
          : undefined,
      funkId: typeof pkt.funk_id === 'string' ? pkt.funk_id : undefined,
    };
  }

  const detectedKartNums = new Set<string>();
  const detected: DetectedTransponderRecord[] = Object.keys(kartsObj)
    .sort((a, b) => (kartsObj[a]?.first_seen ?? 999) - (kartsObj[b]?.first_seen ?? 999))
    .map((kNum) => {
      detectedKartNums.add(kNum);
      const kd = kartsObj[kNum] || {};
      const pktInfo = lastPacketByKart[kNum] || {};
      const tpList = tpByKart[kNum] || [];
      const funkList = funkByKart[kNum] || [];

      const rawLabel = normalizeExactLabel(
        kd.exact_name || kd.label || pktInfo.label || ''
      );

      // Versuche den exakten Treffer in tpList über rawLabel zu finden
      const matchedTp =
        (kd.transponder || kd.transponder_id || pktInfo.transponderId
          ? tpList.find(
              (t) =>
                t.id.toLowerCase() ===
                String(kd.transponder || kd.transponder_id || pktInfo.transponderId).toLowerCase()
            )
          : undefined) ||
        (rawLabel
          ? tpList.find(
              (t) =>
                t.exactName.toLowerCase() === rawLabel.toLowerCase() ||
                t.exactName.toLowerCase().includes(rawLabel.toLowerCase())
            )
          : undefined) ||
        tpList[0];

      const exactKartName =
        rawLabel || matchedTp?.exactName || funkList[0]?.exactName || `Kart ${kNum}`;

      const transponderId =
        kd.transponder ||
        kd.transponder_id ||
        pktInfo.transponderId ||
        matchedTp?.id ||
        (tpList.length > 0 ? tpList[0].id : '–');

      const matchedFunk =
        kd.funk_id ||
        pktInfo.funkId ||
        funkByLabel[`${kNum}::${exactKartName.toLowerCase()}`] ||
        (funkList.find((f) =>
          f.exactName.toLowerCase().includes(exactKartName.toLowerCase())
        )?.fid) ||
        funkList[0]?.fid ||
        '–';

      return {
        kartNum: kNum,
        exactKartName,
        transponderId,
        allTransponderIds: tpList.map((t) => t.id),
        funkId: matchedFunk,
        allFunkIds: funkList.map((f) => f.fid),
        laps: typeof kd.laps === 'number' ? kd.laps : 0,
        bestLap: typeof kd.best_lap === 'number' && kd.best_lap > 0 ? kd.best_lap : null,
        lastLap: typeof kd.last_lap === 'number' && kd.last_lap > 0 ? kd.last_lap : null,
        active: Boolean(kd.active || (kd.laps ?? 0) > 0 || (kd.best_lap ?? 0) > 0),
        firstSeen: kd.first_seen,
      };
    });

  // Vollständiger Katalog aus transponder_map (+ zugeordnete Funk-ID)
  const catalog: CatalogTransponderRecord[] = Object.entries(transponderMap)
    .map(([tid, val]) => {
      const parsed = parseMapValue(val);
      const fid =
        funkByLabel[`${parsed.kartNum}::${parsed.exactKartName.toLowerCase()}`] ||
        (funkByKart[parsed.kartNum]?.[0]?.fid ?? '–');
      return {
        transponderId: tid,
        funkId: fid,
        kartNum: parsed.kartNum,
        exactKartName: parsed.exactKartName,
        detectedNow: detectedKartNums.has(parsed.kartNum),
      };
    })
    .sort((a, b) => {
      if (a.detectedNow !== b.detectedNow) return a.detectedNow ? -1 : 1;
      const na = (a.kartNum.startsWith('Kids') ? 100 : 0) + (parseInt(a.kartNum.replace(/\D/g, ''), 10) || 999);
      const nb = (b.kartNum.startsWith('Kids') ? 100 : 0) + (parseInt(b.kartNum.replace(/\D/g, ''), 10) || 999);
      if (na !== nb) return na - nb;
      return a.transponderId.localeCompare(b.transponderId);
    });

  const rawMode = data.race_mode === 'laps' ? 'laps' : 'time';
  const rawDurMin =
    typeof data.race_duration_min === 'number' && data.race_duration_min >= 1
      ? Math.round(data.race_duration_min)
      : null;
  const rawDurSec =
    typeof data.race_duration_sec === 'number' && data.race_duration_sec >= 60
      ? Math.round(data.race_duration_sec)
      : rawDurMin !== null
      ? rawDurMin * 60
      : null;
  const rawTargetLaps =
    typeof data.target_laps === 'number' && data.target_laps >= 1
      ? Math.round(data.target_laps)
      : null;
  const rawRaceNr =
    typeof data.race_nr === 'number' && data.race_nr >= 1
      ? Math.round(data.race_nr)
      : null;
  const rawRemSec =
    typeof data.remaining_sec === 'number' && data.remaining_sec >= 0
      ? data.remaining_sec
      : null;

  return {
    online,
    raceActive: Boolean(data.race_active),
    currentFile: typeof data.current_file === 'string' ? data.current_file : '',
    updatedAt: typeof data.updated_at === 'number' ? data.updated_at : Date.now() / 1000,
    raceNr: rawRaceNr,
    raceMode: rawMode,
    raceDurationMin: rawDurMin,
    raceDurationSec: rawDurSec,
    targetLaps: rawTargetLaps,
    remainingSec: rawRemSec,
    detected,
    catalog,
    rawPackets,
  };
}

const EMPTY_SNAPSHOT: KarasBridgeSnapshot = {
  online: false,
  raceActive: false,
  currentFile: '',
  updatedAt: 0,
  raceNr: null,
  raceMode: 'time',
  raceDurationMin: null,
  raceDurationSec: null,
  targetLaps: null,
  remainingSec: null,
  detected: [],
  catalog: [],
  rawPackets: [],
};

export function useKarasBridge({
  activeCard,
  trackKey,
  onUpdateCard,
  onDetectedGroupKarts,
}: UseKarasBridgeProps) {
  const [bridgeOnline, setBridgeOnline] = useState<boolean>(false);
  const [autoPoll, setAutoPoll] = useState<boolean>(true);
  const [karasRemoteEnabled, setKarasRemoteEnabled] = useState<boolean>(true);
  const [karasRemoteStatus, setKarasRemoteStatus] = useState<string>('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('hr_racemaster_karas_remote_v1');
      if (saved === '0') setKarasRemoteEnabled(false);
      if (saved === '1') setKarasRemoteEnabled(true);
    } catch {
      // ignore
    }
  }, []);

  const toggleKarasRemote = useCallback((next: boolean) => {
    setKarasRemoteEnabled(next);
    try {
      window.localStorage.setItem('hr_racemaster_karas_remote_v1', next ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);
  const [bridgeSnapshot, setBridgeSnapshot] = useState<KarasBridgeSnapshot>(EMPTY_SNAPSHOT);

  const cardRef = useRef<SessionCard | undefined>(activeCard);
  const updateRef = useRef<(updated: SessionCard) => void>(onUpdateCard);
  const detectedRef = useRef<((groupName: string, kartNames: string[]) => void) | undefined>(
    onDetectedGroupKarts
  );
  const lastStopSeqRef = useRef<number | null>(null);
  const lastStartSeqRef = useRef<number | null>(null);
  const lastSyncedDurationKeyRef = useRef<string>('');
  const lastTrackCardKeyRef = useRef<string | undefined>(undefined);
  const isResettingRef = useRef<boolean>(false);

  useEffect(() => {
    cardRef.current = activeCard;
  }, [activeCard]);

  useEffect(() => {
    updateRef.current = onUpdateCard;
  }, [onUpdateCard]);

  useEffect(() => {
    detectedRef.current = onDetectedGroupKarts;
  }, [onDetectedGroupKarts]);

  useEffect(() => {
    if (!activeCard) return;
    const compositeKey = `${trackKey}::${activeCard.id}`;
    if (lastTrackCardKeyRef.current !== compositeKey) {
      lastTrackCardKeyRef.current = compositeKey;

      if (activeCard.karasState === 'waiting') {
        isResettingRef.current = true;
        const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
        fetch(`http://${host}:8080/reset`, { method: 'POST' })
          .then((r) => r.json())
          .then((data) => {
            if (typeof data?.start_seq === 'number') {
              lastStartSeqRef.current = data.start_seq;
            }
            if (typeof data?.stop_seq === 'number') {
              lastStopSeqRef.current = data.stop_seq;
            }
          })
          .catch(() => {})
          .finally(() => {
            isResettingRef.current = false;
          });
      }
    }
  }, [activeCard, trackKey]);

  useEffect(() => {
    if (!autoPoll) return;

    let isMounted = true;

    const timer = setInterval(async () => {
      if (!isMounted || isResettingRef.current) return;

      try {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
        const res = await fetch(`http://${host}:8080/status`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Bridge offline');
        const data = await res.json();
        if (!isMounted || isResettingRef.current) return;

        setBridgeOnline(true);
        const snapshot = buildBridgeSnapshot(data, true);
        setBridgeSnapshot(snapshot);

        const currentCard = cardRef.current;
        if (!currentCard) return;

        const startSeq = typeof data.start_seq === 'number' ? data.start_seq : 0;
        const stopSeq = typeof data.stop_seq === 'number' ? data.stop_seq : 0;

        const prevStartSeq = lastStartSeqRef.current ?? startSeq;
        const prevStopSeq = lastStopSeqRef.current ?? stopSeq;

        let nextState = currentCard.karasState;

        if (currentCard.karasState === 'waiting') {
          if (startSeq > prevStartSeq || data.race_active) {
            nextState = 'running';
          }
        }

        if (stopSeq > prevStopSeq && currentCard.karasState === 'running') {
          nextState = 'stopped';
        }

        lastStartSeqRef.current = startSeq;
        lastStopSeqRef.current = stopSeq;

        // Eingestellte KaRaS-Fahrzeit automatisch fuer Cockpit & /tv uebernehmen
        let nextDurationMinutes = currentCard.durationMinutes;
        const karasDurMin =
          snapshot.raceMode !== 'laps' &&
          typeof snapshot.raceDurationMin === 'number' &&
          snapshot.raceDurationMin >= 1 &&
          snapshot.raceDurationMin <= 300
            ? snapshot.raceDurationMin
            : null;

        if (karasDurMin !== null) {
          const syncKey = `${currentCard.id}::${startSeq}::${karasDurMin}`;
          const isNewRaceStart = startSeq > prevStartSeq;
          const shouldAutoSync =
            (nextState === 'running' && lastSyncedDurationKeyRef.current !== syncKey) ||
            isNewRaceStart ||
            (currentCard.durationMinutes === undefined && lastSyncedDurationKeyRef.current !== syncKey);

          if (shouldAutoSync) {
            lastSyncedDurationKeyRef.current = syncKey;
            nextDurationMinutes = karasDurMin;
          }
        }

        const durationChanged = nextDurationMinutes !== currentCard.durationMinutes;

        if (nextState !== 'running') {
          if (nextState !== currentCard.karasState || durationChanged) {
            updateRef.current({
              ...currentCard,
              karasState: nextState,
              durationMinutes: nextDurationMinutes,
            });
          }
          return;
        }

        const kartsObj: Record<string, RawBridgeKart> =
          data.karts && typeof data.karts === 'object' ? data.karts : {};

        const detectedByKartNum: Record<string, DetectedTransponderRecord> = {};
        snapshot.detected.forEach((d) => {
          detectedByKartNum[d.kartNum] = d;
        });

        const activeKartNums = Object.keys(kartsObj).sort(
          (a, b) => (kartsObj[a]?.first_seen ?? 999) - (kartsObj[b]?.first_seen ?? 999)
        );

        let hasChanges = nextState !== currentCard.karasState || durationChanged;
        const matchedKartNums = new Set<string>();

        let updatedEntries: SessionDriverEntry[] = currentCard.entries.map((entry) => {
          const kartNum = normalizeBridgeKartKey(entry.kartName);
          if (kartNum && kartsObj[kartNum]) {
            matchedKartNums.add(kartNum);
          }
          return entry;
        });

        const unmatchedActiveKartNums = activeKartNums.filter(
          (kNum) => !matchedKartNums.has(kNum)
        );

        if (unmatchedActiveKartNums.length > 0) {
          let uIdx = 0;
          updatedEntries = updatedEntries.map((entry) => {
            const currentNum = normalizeBridgeKartKey(entry.kartName);
            const alreadyActive =
              entry.manualKart ||
              matchedKartNums.has(currentNum) ||
              entry.transponderActive ||
              entry.laps > 0 ||
              parseFloat(entry.bestTime) > 0;

            if (!alreadyActive && uIdx < unmatchedActiveKartNums.length) {
              const newKartNum = unmatchedActiveKartNums[uIdx++];
              matchedKartNums.add(newKartNum);
              hasChanges = true;
              return {
                ...entry,
                kartName: formatBridgeKartName(newKartNum),
              };
            }
            return entry;
          });

          while (uIdx < unmatchedActiveKartNums.length) {
            const extraKartNum = unmatchedActiveKartNums[uIdx++];
            matchedKartNums.add(extraKartNum);
            hasChanges = true;
            const det = detectedByKartNum[extraKartNum];
            updatedEntries.push({
              driverId: (extraKartNum.startsWith('Kids') ? 950 : 900) + (parseInt(extraKartNum.replace(/\D/g, ''), 10) || 0),
              driverName: `Gastfahrer (${formatBridgeKartName(extraKartNum)})`,
              kartName: formatBridgeKartName(extraKartNum),
              exactKartName: det?.exactKartName,
              transponderId: det?.transponderId,
              funkId: det?.funkId,
              bestTime: '',
              lastTime: '',
              laps: 0,
              transponderActive: true,
            });
          }
        }

        updatedEntries = updatedEntries.map((entry) => {
          const kartNum = normalizeBridgeKartKey(entry.kartName);
          const kartData = kartsObj[kartNum];
          if (!kartData) return entry;

          const det = detectedByKartNum[kartNum];
          const newBest =
            typeof kartData.best_lap === 'number' && kartData.best_lap > 0
              ? Number(kartData.best_lap).toFixed(3)
              : entry.bestTime;
          const newLast =
            typeof kartData.last_lap === 'number' && kartData.last_lap > 0
              ? Number(kartData.last_lap).toFixed(3)
              : entry.lastTime;
          const newLaps =
            typeof kartData.laps === 'number' ? kartData.laps : entry.laps;
          const newActive = true;
          const newExact = det?.exactKartName || entry.exactKartName;
          const newTpId = det?.transponderId || entry.transponderId;
          const newFunkId = det?.funkId || entry.funkId;

          if (
            newBest !== entry.bestTime ||
            newLast !== entry.lastTime ||
            newLaps !== entry.laps ||
            newActive !== Boolean(entry.transponderActive) ||
            newExact !== entry.exactKartName ||
            newTpId !== entry.transponderId ||
            newFunkId !== entry.funkId
          ) {
            hasChanges = true;
          }

          return {
            ...entry,
            bestTime: newBest,
            lastTime: newLast,
            laps: newLaps,
            transponderActive: newActive,
            exactKartName: newExact,
            transponderId: newTpId,
            funkId: newFunkId,
          };
        });

        if (hasChanges) {
          updateRef.current({
            ...currentCard,
            karasState: nextState,
            durationMinutes: nextDurationMinutes,
            entries: updatedEntries,
          });

          if (detectedRef.current && currentCard.kind === 'quali') {
            const currentPool = updatedEntries.map((e) => e.kartName);
            detectedRef.current(currentCard.groupName, currentPool);
          }
        }
      } catch {
        if (isMounted) {
          setBridgeOnline(false);
          setBridgeSnapshot((prev) => ({ ...prev, online: false }));
        }
      }
    }, 500);

    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, [autoPoll]);

  const triggerStart = useCallback(() => {
    if (!cardRef.current) return;
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    isResettingRef.current = true;

    // 1) Optional: Echtes KaRaS per F5 + Enter fernstarten (Linux xdotool)
    if (karasRemoteEnabled) {
      fetch('/api/karas-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start' }),
      })
        .then((r) => r.json())
        .then((res) => {
          if (res?.message) setKarasRemoteStatus(res.message);
        })
        .catch(() => {});
    }

    // 2) Bridge & /box sofort auf START (gruen) setzen
    fetch(`http://${host}:8080/manual_start`, { method: 'POST' })
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.start_seq === 'number') {
          lastStartSeqRef.current = data.start_seq;
        }
      })
      .catch(() => {})
      .finally(() => {
        isResettingRef.current = false;
        if (cardRef.current) {
          updateRef.current({ ...cardRef.current, karasState: 'running' });
        }
      });
  }, [karasRemoteEnabled]);

  const triggerStop = useCallback(() => {
    if (!cardRef.current) return;
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

    // 1) Optional: Echtes KaRaS per F6 + Enter beenden (Linux xdotool)
    if (karasRemoteEnabled) {
      fetch('/api/karas-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop' }),
      })
        .then((r) => r.json())
        .then((res) => {
          if (res?.message) setKarasRemoteStatus(res.message);
        })
        .catch(() => {});
    }

    // 2) Bridge sauber auf /stop setzen -> loest sofort rotes BOX auf /box aus!
    fetch(`http://${host}:8080/stop`, { method: 'POST' })
      .then((r) => r.json())
      .then((data) => {
        if (typeof data?.stop_seq === 'number') {
          lastStopSeqRef.current = data.stop_seq;
        }
      })
      .catch(() => {});
    updateRef.current({ ...cardRef.current, karasState: 'stopped' });
  }, [karasRemoteEnabled]);

  const simulateTransponderPass = useCallback(() => {
    const currentCard = cardRef.current;
    if (!currentCard) return;

    const updatedEntries = currentCard.entries.map((entry, idx) => {
      const randomLap = (24.2 + Math.random() * 2.8).toFixed(3);
      const currentBest = parseFloat(entry.bestTime);
      const newBest =
        isNaN(currentBest) || currentBest <= 0
          ? randomLap
          : Math.min(currentBest, parseFloat(randomLap)).toFixed(3);

      return {
        ...entry,
        exactKartName: entry.exactKartName || `Sodi SR4 ${entry.kartName}`,
        transponderId: entry.transponderId || `0x636174${(0x50 + idx).toString(16)}`,
        funkId: entry.funkId || `0867${String(90 + idx).padStart(2, '0')}`,
        lastTime: randomLap,
        bestTime: newBest,
        laps: entry.laps + 1,
        transponderActive: true,
      };
    });

    updateRef.current({
      ...currentCard,
      karasState: 'running',
      entries: updatedEntries,
    });
  }, []);

  return {
    bridgeOnline,
    bridgeSnapshot,
    autoPoll,
    setAutoPoll,
    karasRemoteEnabled,
    setKarasRemoteEnabled: toggleKarasRemote,
    karasRemoteStatus,
    triggerStart,
    triggerStop,
    simulateTransponderPass,
  };
}
