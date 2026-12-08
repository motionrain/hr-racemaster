// src/app/tv/page.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Trophy,
  Zap,
  Flag,
  Radio,
  Maximize2,
  Minimize2,
  Clock,
  Users,
  Timer,
  Tv,
  ChevronRight,
  Activity,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Minus,
  Plus,
} from 'lucide-react';
import type { SpectatorPayload } from '../api/spectator/route';

const TV_ZOOM_STORAGE_KEY = 'hr_racemaster_tv_zoom_v1';
const TV_DURATION_STORAGE_KEY = 'hr_racemaster_tv_direct_duration_min_v1';

interface DirectBridgeKart {
  best_lap?: number;
  last_lap?: number;
  laps?: number;
  active?: boolean;
  label?: string;
  exact_name?: string;
  transponder_id?: string;
  funk_id?: string;
  first_seen?: number;
  last_pass_seq?: number;
}

interface DirectBridgeStatus {
  race_active?: boolean;
  current_file?: string;
  start_seq?: number;
  stop_seq?: number;
  pass_seq?: number;
  last_passing?: {
    seq?: number;
    kart?: string;
    is_pb?: boolean;
    is_overall_best?: boolean;
  } | null;
  race_started_at?: number | null;
  race_stopped_at?: number | null;
  race_nr?: number | null;
  race_mode?: 'time' | 'laps';
  race_duration_min?: number | null;
  race_duration_sec?: number | null;
  target_laps?: number | null;
  remaining_sec?: number | null;
  karts?: Record<string, DirectBridgeKart>;
  transponder_map?: Record<string, string>;
  funk_map?: Record<string, string>;
}

interface DisplayRow {
  key: string;
  kartNumber: string;
  kartLabel: string;
  driverName: string;
  subLabel: string;
  laps: number;
  bestSec: number | null;
  lastSec: number | null;
  active: boolean;
  isKids: boolean;
  gridPos?: number;
  exactKartName?: string;
  transponderId?: string;
  funkId?: string;
  passSeq?: number;
  isTeam?: boolean;
  activeTeamDriver?: string;
  swapCount?: number;
  requiredSwaps?: number;
}

type SortPreference = 'auto' | 'best_lap' | 'laps';
type SourcePreference = 'auto' | 'event' | 'karas';
type TimerDisplayMode = 'remaining' | 'elapsed';

function formatLapClock(sec: number | null): string {
  if (sec === null || !isFinite(sec) || sec <= 0) return '–:––.–––';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const secStr = rem < 10 ? `0${rem.toFixed(3)}` : rem.toFixed(3);
  return `${mins}:${secStr}`;
}

function formatCountdown(ms: number, showTenthsUnder60s = true): string {
  const clamped = Math.max(0, ms);
  if (showTenthsUnder60s && clamped < 60_000) {
    const secs = clamped / 1000;
    return `00:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
  }
  const totalSec = Math.ceil(clamped / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

function formatElapsed(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

function extractKartBadge(kartName: string): { num: string; isKids: boolean } {
  const clean = (kartName || '').trim();
  const isKids = /kids/i.test(clean);
  const m = clean.match(/(\d+)/);
  if (m) {
    return { num: isKids ? `K${m[1]}` : m[1], isKids };
  }
  return { num: clean.slice(0, 4).toUpperCase() || '–', isKids };
}

function computeAutoZoom(width: number, height: number): number {
  if (width >= 1700 && height >= 950) return 100;
  if (width >= 1440 && height >= 820) return 88;
  if (width >= 1260 && height >= 700) return 78;
  if (width >= 1000 && height >= 650) return 68;
  return 58;
}

export default function SpectatorTvDisplayPage() {
  const [spectator, setSpectator] = useState<SpectatorPayload | null>(null);
  const [bridgeData, setBridgeData] = useState<DirectBridgeStatus | null>(null);
  const [bridgeOnline, setBridgeOnline] = useState<boolean>(false);

  const [sortPref, setSortPref] = useState<SortPreference>('auto');
  const [sourcePref, setSourcePref] = useState<SourcePreference>('auto');
  const [timerMode, setTimerMode] = useState<TimerDisplayMode>('remaining');
  const [onlyActive, setOnlyActive] = useState<boolean>(false);
  const [showTechIds, setShowTechIds] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [toolbarHovered, setToolbarHovered] = useState<boolean>(false);

  // Zoom-Verwaltung für Monitore mit niedriger Auflösung (50%–130% oder Auto)
  const [zoomMode, setZoomMode] = useState<'auto' | 'manual'>('auto');
  const [manualZoom, setManualZoom] = useState<number>(100);
  const [autoZoom, setAutoZoom] = useState<number>(100);

  // Lokale Fahrzeit-Einstellung für Direkt-KaRaS / Freies Fahren
  const [directDurationMin, setDirectDurationMin] = useState<number>(10);
  const [manualDurationOverride, setManualDurationOverride] = useState<boolean>(false);
  const [directExtraOffsetMs, setDirectExtraOffsetMs] = useState<number>(0);
  const [directStartMs, setDirectStartMs] = useState<number | null>(null);
  const [directStoppedAtMs, setDirectStoppedAtMs] = useState<number | null>(null);

  // 100ms Ticker für flüssige Zehntel-Anzeige in der Schlussminute (wie KaRaS)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevDirectActiveRef = useRef<boolean>(false);
  const prevDirectStartSeqRef = useRef<number | null>(null);
  const [flashingRows, setFlashingRows] = useState<
    Record<string, { kind: 'pass' | 'pb' | 'overall'; nonce: number; until: number }>
  >({});
  const prevRowSnapshotRef = useRef<
    Record<string, { laps: number; lastSec: number | null; bestSec: number | null; passSeq?: number }>
  >({});
  const flashNonceRef = useRef<number>(1);

  // Initialisierung: Zoom & Standard-Fahrzeit aus URL-Parametern (?zoom=75&min=10) oder localStorage laden
  useEffect(() => {
    const updateAuto = () => {
      setAutoZoom(computeAutoZoom(window.innerWidth, window.innerHeight));
    };
    updateAuto();
    window.addEventListener('resize', updateAuto);

    try {
      const params = new URLSearchParams(window.location.search);
      const urlZoom = params.get('zoom');
      const urlMin = params.get('min');

      if (urlZoom === 'auto') {
        setZoomMode('auto');
      } else if (urlZoom) {
        const parsedZ = parseInt(urlZoom, 10);
        if (!isNaN(parsedZ) && parsedZ >= 50 && parsedZ <= 130) {
          setZoomMode('manual');
          setManualZoom(parsedZ);
        }
      } else {
        const savedZoom = window.localStorage.getItem(TV_ZOOM_STORAGE_KEY);
        if (savedZoom === 'auto') {
          setZoomMode('auto');
        } else if (savedZoom) {
          const parsedZ = parseInt(savedZoom, 10);
          if (!isNaN(parsedZ) && parsedZ >= 50 && parsedZ <= 130) {
            setZoomMode('manual');
            setManualZoom(parsedZ);
          }
        }
      }

      if (urlMin) {
        const parsedM = parseInt(urlMin, 10);
        if (!isNaN(parsedM) && parsedM >= 1 && parsedM <= 120) {
          setDirectDurationMin(parsedM);
        }
      } else {
        const savedMin = window.localStorage.getItem(TV_DURATION_STORAGE_KEY);
        if (savedMin) {
          const parsedM = parseInt(savedMin, 10);
          if (!isNaN(parsedM) && parsedM >= 1 && parsedM <= 120) {
            setDirectDurationMin(parsedM);
          }
        }
      }
    } catch {
      // ignore
    }

    return () => window.removeEventListener('resize', updateAuto);
  }, []);

  const applyManualZoom = useCallback((val: number) => {
    const clamped = Math.max(50, Math.min(130, Math.round(val)));
    setZoomMode('manual');
    setManualZoom(clamped);
    try {
      window.localStorage.setItem(TV_ZOOM_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const enableAutoZoom = useCallback(() => {
    setZoomMode('auto');
    try {
      window.localStorage.setItem(TV_ZOOM_STORAGE_KEY, 'auto');
    } catch {
      // ignore
    }
  }, []);

  const effectiveZoom = zoomMode === 'auto' ? autoZoom : manualZoom;
  const scale = effectiveZoom / 100;

  // 100ms Ticker für präzise Restzeit & Uhr
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

  // Steuerleiste bei Inaktivität automatisch ausblenden (bleibt beim Hovern sichtbar)
  useEffect(() => {
    const scheduleHide = () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (!toolbarHovered) {
        hideTimerRef.current = setTimeout(() => {
          setControlsVisible(false);
        }, 5000);
      }
    };

    const handleMove = () => {
      setControlsVisible(true);
      scheduleHide();
    };

    handleMove();
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('touchstart', handleMove);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('touchstart', handleMove);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [toolbarHovered]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  // Tastenkürzel für schnellen Monitor-Betrieb: + / - Zoom, 0 = 100%, A = Auto, F = Vollbild
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyManualZoom(effectiveZoom + 5);
        setControlsVisible(true);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        applyManualZoom(effectiveZoom - 5);
        setControlsVisible(true);
      } else if (e.key === '0') {
        e.preventDefault();
        applyManualZoom(100);
        setControlsVisible(true);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        enableAutoZoom();
        setControlsVisible(true);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [effectiveZoom, applyManualZoom, enableAutoZoom, toggleFullscreen]);

  // Fullscreen-Status verfolgen
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Live-Polling: /api/spectator & direkte KaRaS-Bridge (Port 8080)
  useEffect(() => {
    let mounted = true;

    const poll = async () => {
      try {
        const res = await fetch('/api/spectator', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (mounted && json?.spectator) {
            setSpectator(json.spectator as SpectatorPayload);
          }
        }
      } catch {
        // ignore
      }

      try {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
        const res2 = await fetch(`http://${host}:8080/status`, { cache: 'no-store' });
        if (!res2.ok) throw new Error('offline');
        const bData = (await res2.json()) as DirectBridgeStatus;
        if (!mounted) return;
        setBridgeOnline(true);
        setBridgeData(bData);

        const activeNow = Boolean(bData.race_active);
        const seqNow = typeof bData.start_seq === 'number' ? bData.start_seq : 0;

        const isNewBridgeRace =
          prevDirectStartSeqRef.current !== null && seqNow > prevDirectStartSeqRef.current;

        if (isNewBridgeRace) {
          setManualDurationOverride(false);
          setDirectExtraOffsetMs(0);
          setDirectStoppedAtMs(null);
        }

        if (typeof bData.race_started_at === 'number' && bData.race_started_at > 0) {
          setDirectStartMs(bData.race_started_at);
        } else if (activeNow && (!prevDirectActiveRef.current || isNewBridgeRace)) {
          setDirectStartMs(Date.now());
          setDirectStoppedAtMs(null);
          setDirectExtraOffsetMs(0);
        }

        if (typeof bData.race_stopped_at === 'number' && bData.race_stopped_at > 0 && !activeNow) {
          setDirectStoppedAtMs(bData.race_stopped_at);
        } else if (!activeNow && prevDirectActiveRef.current) {
          setDirectStoppedAtMs(Date.now());
        } else if (activeNow) {
          setDirectStoppedAtMs(null);
        }

        prevDirectActiveRef.current = activeNow;
        prevDirectStartSeqRef.current = seqNow;
      } catch {
        if (mounted) setBridgeOnline(false);
      }
    };

    poll();
    const timer = setInterval(poll, 350);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  // Quelle bestimmen: aktives Event vs. Direkt-KaRaS
  const eventFresh = Boolean(
    spectator &&
      spectator.entries.length > 0 &&
      nowMs - spectator.updatedAt < 1000 * 60 * 30
  );

  const useEventSource =
    sourcePref === 'event'
      ? Boolean(spectator)
      : sourcePref === 'karas'
      ? false
      : eventFresh;

  // Fahrzeit direkt auf /tv ändern (wirkt je nach Quelle auf das Event oder Direkt-KaRaS)
  const handleSetDurationMinutes = (mins: number) => {
    const safeMin = Math.max(1, Math.min(120, Math.round(mins)));
    setManualDurationOverride(true);
    if (useEventSource && spectator) {
      fetch('/api/spectator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_duration', durationSec: safeMin * 60 }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d?.spectator) setSpectator(d.spectator);
        })
        .catch(() => {});
    } else {
      setDirectDurationMin(safeMin);
      try {
        window.localStorage.setItem(TV_DURATION_STORAGE_KEY, String(safeMin));
      } catch {
        // ignore
      }
    }
  };

  const handleAdjustRemainingSeconds = (deltaSec: number) => {
    if (useEventSource && spectator) {
      fetch('/api/spectator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'adjust_time', deltaSec }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d?.spectator) setSpectator(d.spectator);
        })
        .catch(() => {});
    } else {
      setDirectExtraOffsetMs((prev) => prev + deltaSec * 1000);
    }
  };

  // Effektiver Sortiermodus
  const effectiveSort: 'best_lap' | 'laps' =
    sortPref === 'auto'
      ? useEventSource &&
        (spectator?.sessionKind === 'final' || spectator?.eventMode === 'team')
        ? 'laps'
        : 'best_lap'
      : sortPref;

  // Zeilen aufbauen
  const rows: DisplayRow[] = useMemo(() => {
    const list: DisplayRow[] = [];
    const tpInfoByKart: Record<string, { exact: string; tpId: string; funkId: string }> = {};
    if (bridgeData?.transponder_map) {
      Object.entries(bridgeData.transponder_map).forEach(([tid, val]) => {
        const m = String(val || '').match(/^(?:Kart\s+)?(Kids\s+\d+|\d+)\s*\((.+)\)\s*$/i);
        if (m && !tpInfoByKart[m[1]]) {
          tpInfoByKart[m[1]] = { exact: m[2].trim(), tpId: tid, funkId: '' };
        }
      });
    }
    if (bridgeData?.funk_map) {
      Object.entries(bridgeData.funk_map).forEach(([fid, val]) => {
        const m = String(val || '').match(/^(?:Kart\s+)?(Kids\s+\d+|\d+)\s*\((.+)\)\s*$/i);
        if (m) {
          if (!tpInfoByKart[m[1]]) {
            tpInfoByKart[m[1]] = { exact: m[2].trim(), tpId: '', funkId: fid };
          } else if (!tpInfoByKart[m[1]].funkId) {
            tpInfoByKart[m[1]].funkId = fid;
          }
        }
      });
    }

    if (useEventSource && spectator) {
      spectator.entries.forEach((e) => {
        const bt = parseFloat(e.bestTime);
        const lt = parseFloat(e.lastTime);
        const bestSec = !isNaN(bt) && bt > 0 ? bt : null;
        const lastSec = !isNaN(lt) && lt > 0 ? lt : null;
        const isActive = Boolean(e.transponderActive || e.laps > 0 || bestSec !== null);
        if (onlyActive && !isActive) return;

        const isUnassigned = e.driverId <= 0 || !e.driverName || e.driverName.startsWith('–');
        if (isUnassigned && !isActive) return;

        const badge = extractKartBadge(e.kartName);
        const numOnly = badge.isKids ? `Kids ${badge.num.replace(/\D/g, '')}` : badge.num.replace(/\D/g, '');
        const liveBridgeKart = bridgeData?.karts?.[numOnly] || bridgeData?.karts?.[badge.num.replace(/\D/g, '')];
        const fallbackDisplayName = (
          liveBridgeKart?.exact_name ||
          liveBridgeKart?.label ||
          e.kartName
        )
          .replace(/\s*\[Nr\..*?\]\s*/g, '')
          .trim();

        list.push({
          key: `ev-${e.kartName}`,
          kartNumber: badge.num,
          kartLabel: e.kartName,
          driverName: isUnassigned ? fallbackDisplayName || e.kartName : e.driverName,
          subLabel: e.kartName,
          laps: e.laps || 0,
          bestSec,
          lastSec,
          active: isActive,
          isKids: badge.isKids,
          gridPos: e.gridPos,
          exactKartName: liveBridgeKart?.exact_name || liveBridgeKart?.label || tpInfoByKart[numOnly]?.exact,
          transponderId: liveBridgeKart?.transponder_id || tpInfoByKart[numOnly]?.tpId,
          funkId: liveBridgeKart?.funk_id || tpInfoByKart[numOnly]?.funkId,
          passSeq: liveBridgeKart?.last_pass_seq,
          isTeam: e.isTeam,
          activeTeamDriver: e.activeTeamDriver,
          swapCount: e.swapCount,
          requiredSwaps: e.requiredSwaps,
        });
      });
    } else if (bridgeData?.karts) {
      Object.entries(bridgeData.karts).forEach(([kNum, kInfo]) => {
        const bestSec =
          typeof kInfo.best_lap === 'number' && kInfo.best_lap > 0 ? kInfo.best_lap : null;
        const lastSec =
          typeof kInfo.last_lap === 'number' && kInfo.last_lap > 0 ? kInfo.last_lap : null;
        const laps = typeof kInfo.laps === 'number' ? kInfo.laps : 0;
        const isActive = Boolean(kInfo.active || laps > 0 || bestSec !== null);
        if (onlyActive && !isActive) return;

        const cleanLabel = (kInfo.exact_name || kInfo.label || `Kart ${kNum}`)
          .replace(/\s*\[Nr\..*?\]\s*/g, '')
          .trim();
        list.push({
          key: `kr-${kNum}`,
          kartNumber: /^Kids\s+/i.test(kNum) ? `K${kNum.replace(/\D/g, '')}` : kNum,
          kartLabel: /^Kids\s+/i.test(kNum) ? kNum : `Kart ${kNum}`,
          driverName: cleanLabel || (/^Kids\s+/i.test(kNum) ? kNum : `Kart ${kNum}`),
          subLabel: /^Kids\s+/i.test(kNum) ? kNum : `Kart ${kNum}`,
          laps,
          bestSec,
          lastSec,
          active: isActive,
          isKids: /kids|lr5/i.test(cleanLabel) || /^Kids\s+/i.test(kNum),
          exactKartName: kInfo.exact_name || kInfo.label || tpInfoByKart[kNum]?.exact,
          transponderId: kInfo.transponder_id || tpInfoByKart[kNum]?.tpId,
          funkId: kInfo.funk_id || tpInfoByKart[kNum]?.funkId,
          passSeq: kInfo.last_pass_seq,
        });
      });
    }

    list.sort((a, b) => {
      if (effectiveSort === 'laps') {
        if (b.laps !== a.laps) return b.laps - a.laps;
        const tA = a.bestSec ?? 999999;
        const tB = b.bestSec ?? 999999;
        if (tA !== tB) return tA - tB;
        return (a.gridPos ?? 99) - (b.gridPos ?? 99);
      }
      const tA = a.bestSec ?? 999999;
      const tB = b.bestSec ?? 999999;
      if (tA !== tB) return tA - tB;
      if (b.laps !== a.laps) return b.laps - a.laps;
      return a.driverName.localeCompare(b.driverName);
    });

    return list;
  }, [useEventSource, spectator, bridgeData, onlyActive, effectiveSort]);

  const fastestLapRow = useMemo(() => {
    let best: DisplayRow | null = null;
    for (const r of rows) {
      if (r.bestSec !== null && (best === null || r.bestSec < (best.bestSec ?? 999999))) {
        best = r;
      }
    }
    return best;
  }, [rows]);

  // Kurzes, deutliches Auf-Flashen jeder Zeile beim Überfahren der Zeitschleife
  useEffect(() => {
    const now = Date.now();
    const prevMap = prevRowSnapshotRef.current;
    const nextSnapshot: Record<
      string,
      { laps: number; lastSec: number | null; bestSec: number | null; passSeq?: number }
    > = {};

    const newlyFlashed: Record<
      string,
      { kind: 'pass' | 'pb' | 'overall'; nonce: number; until: number }
    > = {};

    const hadPriorData = Object.keys(prevMap).length > 0;
    let prevSessionBest: number | null = null;
    Object.values(prevMap).forEach((p) => {
      if (p.bestSec !== null && (prevSessionBest === null || p.bestSec < prevSessionBest)) {
        prevSessionBest = p.bestSec;
      }
    });

    rows.forEach((r) => {
      const prev = prevMap[r.key];
      nextSnapshot[r.key] = {
        laps: r.laps,
        lastSec: r.lastSec,
        bestSec: r.bestSec,
        passSeq: r.passSeq,
      };

      if (!hadPriorData) return;

      const crossed = prev
        ? r.laps > prev.laps ||
          (r.passSeq !== undefined && prev.passSeq !== undefined && r.passSeq > prev.passSeq) ||
          (r.lastSec !== null && r.lastSec !== prev.lastSec)
        : r.active && (r.laps > 0 || r.lastSec !== null);

      if (crossed) {
        flashNonceRef.current += 1;
        const beatOverall =
          prevSessionBest !== null && r.bestSec !== null && r.bestSec < prevSessionBest - 0.0005;
        const beatPersonal =
          prev !== undefined &&
          prev.bestSec !== null &&
          r.bestSec !== null &&
          r.bestSec < prev.bestSec - 0.0005;

        newlyFlashed[r.key] = {
          kind: beatOverall ? 'overall' : beatPersonal ? 'pb' : 'pass',
          nonce: flashNonceRef.current,
          until: now + 1150,
        };
      }
    });

    prevRowSnapshotRef.current = nextSnapshot;

    if (Object.keys(newlyFlashed).length > 0) {
      setFlashingRows((curr) => {
        const cleaned: Record<
          string,
          { kind: 'pass' | 'pb' | 'overall'; nonce: number; until: number }
        > = {};
        Object.entries(curr).forEach(([k, v]) => {
          if (v.until > now) cleaned[k] = v;
        });
        return { ...cleaned, ...newlyFlashed };
      });
    }
  }, [rows]);

  const leaderBestSec = rows[0]?.bestSec ?? null;
  const leaderLaps = rows[0]?.laps ?? 0;

  const isRunning = useEventSource
    ? spectator?.karasState === 'running'
    : Boolean(bridgeData?.race_active);
  const isStopped = useEventSource
    ? spectator?.karasState === 'stopped'
    : Boolean(!bridgeData?.race_active && directStoppedAtMs);

  // =========================================================================
  // VERBLEIBENDE FAHRZEIT & FORTSCHRITT BERECHNEN (mit automatischer KaRaS-Zeituebernahme)
  // =========================================================================
  const karasIsLapsMode = Boolean(
    bridgeOnline && bridgeData?.race_mode === 'laps' && bridgeData?.target_laps
  );
  const karasBridgeDurSec =
    bridgeOnline &&
    bridgeData?.race_mode !== 'laps' &&
    typeof bridgeData?.race_duration_sec === 'number' &&
    bridgeData.race_duration_sec >= 60
      ? bridgeData.race_duration_sec
      : null;

  const karasDurationActive = Boolean(karasBridgeDurSec !== null && !manualDurationOverride);

  const totalDurationMs = karasDurationActive
    ? karasBridgeDurSec! * 1000
    : useEventSource
    ? Math.max(60_000, (spectator?.durationSec || 600) * 1000)
    : Math.max(60_000, directDurationMin * 60_000);

  const activeStartMs =
    karasDurationActive && directStartMs
      ? directStartMs
      : useEventSource
      ? spectator?.startedAtMs ?? directStartMs ?? null
      : directStartMs;
  const activeStopMs =
    karasDurationActive && directStoppedAtMs
      ? directStoppedAtMs
      : useEventSource
      ? spectator?.stoppedAtMs ?? directStoppedAtMs ?? null
      : directStoppedAtMs;
  const activeOffsetMs = useEventSource ? spectator?.extraOffsetMs ?? 0 : directExtraOffsetMs;

  const elapsedMs = useMemo(() => {
    if (!activeStartMs) return 0;
    const refNow = isRunning ? nowMs : activeStopMs || nowMs;
    return Math.max(0, refNow - activeStartMs);
  }, [activeStartMs, activeStopMs, isRunning, nowMs]);

  const remainingMs = useMemo(() => {
    // Echte KaRaS-Restzeit hat in beiden Modi hoechste Prioritaet (solange kein manueller Override)
    if (
      karasDurationActive &&
      bridgeData?.race_active &&
      typeof bridgeData?.remaining_sec === 'number' &&
      bridgeData.remaining_sec >= 0
    ) {
      return Math.max(0, bridgeData.remaining_sec * 1000 + activeOffsetMs);
    }
    if (!activeStartMs) {
      return Math.max(0, totalDurationMs + activeOffsetMs);
    }
    return Math.max(0, totalDurationMs + activeOffsetMs - elapsedMs);
  }, [
    karasDurationActive,
    bridgeData?.race_active,
    bridgeData?.remaining_sec,
    activeStartMs,
    totalDurationMs,
    activeOffsetMs,
    elapsedMs,
  ]);

  const progressPct =
    totalDurationMs > 0
      ? Math.max(0, Math.min(100, (remainingMs / totalDurationMs) * 100))
      : 0;

  const isFinal30s = isRunning && remainingMs > 0 && remainingMs <= 30_000;
  const isFinal2m = isRunning && remainingMs > 30_000 && remainingMs <= 120_000;
  const isTimeOver = (isRunning && remainingMs <= 0) || isStopped;

  const countdownBoxClass = isTimeOver
    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
    : isFinal30s
    ? 'bg-rose-600/30 border-rose-400 text-rose-100 animate-pulse shadow-lg shadow-rose-500/25'
    : isFinal2m
    ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-lg shadow-amber-500/15'
    : isRunning
    ? 'bg-emerald-500/15 border-emerald-400/80 text-white shadow-lg shadow-emerald-500/15'
    : 'bg-[#161B22] border-slate-700 text-slate-200';

  const progressBarClass = isTimeOver
    ? 'bg-sky-400'
    : isFinal30s
    ? 'bg-rose-500'
    : isFinal2m
    ? 'bg-amber-400'
    : 'bg-emerald-400';

  const displayTitle = useEventSource
    ? spectator?.eventName || 'HR-RaceMaster Live'
    : 'Kartbahn Rheinfelden • Live-Timing';

  const displaySubtitle = useEventSource
    ? spectator?.sessionTitle || 'Live-Rennen'
    : 'Freies Fahren • Rangliste nach bester Runde';

  const isEvent2 = useEventSource && spectator?.slotId === 'event2';
  const activeLogoSrc = spectator?.customLogo || '/hr-racemaster-logo.png';
  const clockStr = new Date(nowMs).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const activeDurationMinutes = Math.round(totalDurationMs / 60_000);
  const compactRows = rows.length > 9;

  return (
    <div className="fixed inset-0 w-screen h-screen bg-[#070A0F] text-slate-100 overflow-hidden select-none">
      {/* =====================================================================
          SKALIERTE TV-BÜHNE (100% PASSGENAU FÜR JEDE AUFLÖSUNG PER ZOOM)
         ===================================================================== */}
      <div
        className="flex flex-col relative overflow-hidden"
        style={{
          width: `${100 / scale}vw`,
          height: `${100 / scale}vh`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Subtiler Motorsport-Lichtverlauf */}
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background: isEvent2
              ? 'radial-gradient(ellipse 80% 45% at 50% -10%, rgba(14,165,233,0.28), transparent 70%)'
              : 'radial-gradient(ellipse 80% 45% at 50% -10%, rgba(245,158,11,0.26), transparent 70%)',
          }}
        />

        {/* ===================================================================
            1. BROADCAST TOP-BAR MIT GROSSER VERBLEIBENDER FAHRZEIT
           =================================================================== */}
        <header className="relative z-10 px-5 sm:px-8 py-3.5 bg-[#0D1117]/95 border-b border-slate-800/90 backdrop-blur-md shrink-0">
          <div className="max-w-[1860px] mx-auto flex items-center justify-between gap-4">
            {/* Links: Logo + Event & Lauf */}
            <div className="flex items-center space-x-4 min-w-0 flex-1">
              <img
                src={activeLogoSrc}
                alt="Logo"
                className="h-12 sm:h-14 w-auto max-w-[210px] object-contain shrink-0"
              />
              <div className="h-11 w-px bg-slate-800 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-xs font-black uppercase tracking-wider shrink-0 ${
                      isEvent2
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {useEventSource
                      ? isEvent2
                        ? 'EVENT 2'
                        : 'EVENT 1'
                      : 'LIVE TIMING'}
                  </span>
                  <span className="text-sm font-bold text-slate-400 uppercase tracking-wider truncate">
                    {displaySubtitle}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white truncate mt-0.5">
                  {displayTitle}
                </h1>
              </div>
            </div>

            {/* Rechts: Status + GROSSE VERBLEIBENDE FAHRZEIT (immer sichtbar!) + Akt. Lauf */}
            <div className="flex items-center gap-3 shrink-0">
              {/* Status Pill */}
              <div
                className={`px-3.5 py-2.5 rounded-2xl border-2 font-black text-sm uppercase tracking-wider flex items-center gap-2 shadow-lg ${
                  isRunning
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : isStopped
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                }`}
              >
                {isRunning ? (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                    <span>LIVE</span>
                  </>
                ) : isStopped ? (
                  <>
                    <Flag className="w-4 h-4" />
                    <span>ZIEL</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4" />
                    <span>BEREIT</span>
                  </>
                )}
              </div>

              {/* HERO-ANZEIGE: VERBLEIBENDE FAHRZEIT (wie KaRaS Zeit unten rechts, aber groß & gut sichtbar!) */}
              <div
                onClick={() =>
                  setTimerMode((m) => (m === 'remaining' ? 'elapsed' : 'remaining'))
                }
                title="Klicken zum Umschalten: Verbleibende Fahrzeit / Gefahrene Zeit"
                className={`cursor-pointer px-5 py-2 rounded-2xl border-2 min-w-[215px] sm:min-w-[250px] transition-colors ${countdownBoxClass}`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-black uppercase tracking-widest opacity-90">
                  <span className="flex items-center gap-1">
                    <Timer className="w-3.5 h-3.5" />
                    {karasIsLapsMode
                      ? `RUNDENRENNEN (${bridgeData?.target_laps} RD)`
                      : timerMode === 'elapsed'
                      ? 'GEFAHRENE ZEIT'
                      : isFinal30s
                      ? 'ENDSPURT • RESTZEIT'
                      : isTimeOver
                      ? 'FAHRZEIT ABGELAUFEN'
                      : isRunning
                      ? karasDurationActive
                        ? `RESTZEIT • KARAS ${activeDurationMinutes}M`
                        : 'VERBLEIBENDE FAHRZEIT'
                      : karasDurationActive
                      ? `KARAS FAHRZEIT (${activeDurationMinutes} MIN)`
                      : `FAHRZEIT (${activeDurationMinutes} MIN)`}
                  </span>
                </div>

                <div className="font-mono font-black text-3xl sm:text-5xl tabular-nums leading-none tracking-tight mt-1 text-right">
                  {karasIsLapsMode || timerMode === 'elapsed'
                    ? formatElapsed(elapsedMs)
                    : isStopped && remainingMs <= 0
                    ? '00:00.0'
                    : formatCountdown(remainingMs, true)}
                </div>

                {/* Live-Fortschrittsbalken der verbleibenden Zeit */}
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${progressBarClass}`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Aktuelles Rennen / Lauf */}
              <div className="px-4 py-2.5 rounded-2xl bg-[#161B22] border border-slate-700/80 text-center min-w-[96px]">
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Akt. Lauf
                </div>
                <div className="font-mono font-black text-2xl sm:text-3xl text-amber-400 tabular-nums leading-tight mt-0.5">
                  {useEventSource && spectator
                    ? `${spectator.raceNumber}/${spectator.totalRaces}`
                    : bridgeData?.start_seq || 1}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ===================================================================
            2. FASTEST-LAP & TELEMETRIE-STREIFEN
           =================================================================== */}
        <div className="relative z-10 px-5 sm:px-8 py-2 bg-[#10151E]/90 border-b border-slate-800/70 shrink-0">
          <div className="max-w-[1860px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="px-3 py-1 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/50 text-fuchsia-300 font-black text-xs sm:text-sm uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-4 h-4 fill-fuchsia-400 text-fuchsia-400" />
                <span>Bestzeit Lauf</span>
              </div>
              {fastestLapRow && fastestLapRow.bestSec !== null ? (
                <div className="flex items-center gap-2.5 text-sm sm:text-lg">
                  <span className="font-mono font-black text-fuchsia-300 text-lg sm:text-2xl tabular-nums">
                    {formatLapClock(fastestLapRow.bestSec)}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="font-black text-white">{fastestLapRow.driverName}</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 font-mono text-xs font-black text-amber-400">
                    #{fastestLapRow.kartNumber}
                  </span>
                </div>
              ) : (
                <span className="text-sm text-slate-400 font-semibold">
                  Warte auf erste gezeitete Runde...
                </span>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs sm:text-sm font-bold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-amber-400" />
                <span>
                  {rows.filter((r) => r.active).length} / {rows.length} Karts aktiv
                </span>
              </span>
              <span className="text-slate-600">|</span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>
                  {effectiveSort === 'laps'
                    ? 'Wertung: Position nach Runden'
                    : 'Wertung: Schnellste Runde'}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* ===================================================================
            3. HAUPT-RANGLISTE (TV-OPTIMIERT)
           =================================================================== */}
        <main className="relative z-10 flex-1 min-h-0 px-4 sm:px-8 py-3.5 flex flex-col">
          <div className="max-w-[1860px] w-full mx-auto flex-1 min-h-0 flex flex-col">
            {rows.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center rounded-3xl border border-slate-800 bg-[#0D1117]/80 p-10 text-center">
                <Tv className="w-16 h-16 text-amber-500/80 mb-4" />
                <h2 className="text-2xl sm:text-4xl font-black text-white">
                  Bereit für den nächsten Lauf
                </h2>
                <p className="text-base sm:text-lg text-slate-400 mt-2 max-w-xl">
                  Sobald die Karts die Start-/Ziellinie überqueren oder ein Lauf in HR-RaceMaster gestartet wird, erscheinen die Live-Zeiten und die verbleibende Fahrzeit automatisch hier.
                </p>
                <div className="mt-6 flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 border border-slate-800 text-xs font-bold text-slate-400">
                  <Radio
                    className={`w-4 h-4 ${
                      bridgeOnline ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  />
                  <span>
                    KaRaS-Bridge: {bridgeOnline ? 'Verbunden (Port 8080)' : 'Warte auf Signal...'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-800/90 bg-[#0D1117]/90 overflow-hidden shadow-2xl flex-1 min-h-0 flex flex-col">
                <div className="grid grid-cols-12 gap-2 px-4 sm:px-6 py-2.5 bg-[#161B22] border-b border-slate-800 text-xs sm:text-sm font-black uppercase tracking-wider text-slate-400 shrink-0">
                  <div className="col-span-1 text-center">Pos</div>
                  <div className="col-span-1 text-center">Nr.</div>
                  <div className="col-span-4">Fahrer / Kart</div>
                  <div className="col-span-1 text-center">Rnd</div>
                  <div className="col-span-2 text-right">Bestzeit</div>
                  <div className="col-span-2 text-right">Last Lap</div>
                  <div className="col-span-1 text-right">Diff</div>
                </div>

                <div className="divide-y divide-slate-800/70 flex-1 overflow-y-auto">
                  {rows.map((row, idx) => {
                    const pos = idx + 1;
                    const isOverallFastest =
                      fastestLapRow !== null &&
                      row.key === fastestLapRow.key &&
                      row.bestSec !== null;

                    const isPersonalHot =
                      row.lastSec !== null &&
                      row.bestSec !== null &&
                      row.lastSec <= row.bestSec + 0.08;

                    let diffText = '–';
                    let gapPct = 0;
                    if (pos === 1 && (row.bestSec !== null || row.laps > 0)) {
                      diffText = '0.000';
                    } else if (effectiveSort === 'laps') {
                      const lapDiff = leaderLaps - row.laps;
                      if (lapDiff > 0) {
                        diffText = `+${lapDiff} Rd.`;
                        gapPct = Math.min(100, lapDiff * 25);
                      } else if (row.bestSec !== null && leaderBestSec !== null) {
                        const d = Math.max(0, row.bestSec - leaderBestSec);
                        diffText = `+${d.toFixed(3)}`;
                        gapPct = Math.min(100, (d / 3.0) * 100);
                      }
                    } else if (row.bestSec !== null && leaderBestSec !== null) {
                      const d = Math.max(0, row.bestSec - leaderBestSec);
                      diffText = `+${d.toFixed(3)}`;
                      gapPct = Math.min(100, (d / 3.0) * 100);
                    }

                    const posBadgeClass =
                      pos === 1
                        ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
                        : pos === 2
                        ? 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-950'
                        : pos === 3
                        ? 'bg-gradient-to-br from-orange-400 to-amber-700 text-white'
                        : 'bg-slate-800/90 text-slate-200 border border-slate-700';

                    const rowBg =
                      pos === 1
                        ? 'bg-amber-500/[0.08]'
                        : idx % 2 === 1
                        ? 'bg-white/[0.02]'
                        : '';

                    const flashState = flashingRows[row.key];
                    const isFlashing = Boolean(flashState && flashState.until > nowMs);
                    const flashRowClass = isFlashing
                      ? flashState.kind === 'overall'
                        ? 'rm-row-flash-overall'
                        : flashState.kind === 'pb'
                        ? 'rm-row-flash-pb'
                        : 'rm-row-flash-pass'
                      : '';

                    return (
                      <div
                        key={isFlashing ? `${row.key}-f${flashState.nonce}` : row.key}
                        className={`grid grid-cols-12 gap-2 items-center px-4 sm:px-6 transition-colors relative ${
                          compactRows ? 'py-2' : 'py-3 sm:py-3.5'
                        } ${rowBg} ${flashRowClass} ${!row.active ? 'opacity-50' : ''}`}
                      >
                        <div className="col-span-1 flex justify-center">
                          <span
                            className={`inline-flex items-center justify-center rounded-xl font-black tabular-nums ${
                              compactRows
                                ? 'w-9 h-9 text-base sm:text-lg'
                                : 'w-11 h-11 text-lg sm:text-2xl'
                            } ${posBadgeClass}`}
                          >
                            {pos}
                          </span>
                        </div>

                        <div className="col-span-1 flex justify-center">
                          <span
                            className={`inline-flex items-center justify-center px-2.5 py-1 rounded-xl font-mono font-black border tabular-nums ${
                              compactRows ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'
                            } ${
                              row.isKids
                                ? 'bg-sky-500/20 border-sky-400/60 text-sky-300'
                                : 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                            }`}
                          >
                            {row.kartNumber}
                          </span>
                        </div>

                        <div className="col-span-4 min-w-0 pr-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isFlashing
                                  ? 'bg-amber-300 scale-150 shadow-[0_0_12px_#fbbf24] transition-transform'
                                  : row.active
                                  ? 'bg-emerald-400'
                                  : 'bg-slate-600'
                              }`}
                            />
                            <span
                              className={`font-black tracking-tight text-white truncate ${
                                compactRows
                                  ? 'text-lg sm:text-2xl'
                                  : 'text-xl sm:text-3xl'
                              }`}
                            >
                              {row.driverName}
                            </span>
                            {isOverallFastest && (
                              <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md bg-fuchsia-500/25 border border-fuchsia-400/50 text-fuchsia-300 text-[11px] font-black uppercase shrink-0">
                                <Zap className="w-3 h-3 mr-0.5 fill-fuchsia-300" />
                                Best
                              </span>
                            )}
                          </div>
                          {(useEventSource || showTechIds) && (
                            <div className="text-xs font-semibold text-slate-400 pl-5 truncate flex flex-wrap items-center gap-2">
                              <span>
                                {row.subLabel}
                                {row.gridPos ? ` • Startplatz P${row.gridPos}` : ''}
                              </span>
                              {row.isTeam && row.activeTeamDriver && (
                                <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/45 text-sky-200 font-bold">
                                  Am Steuer: {row.activeTeamDriver}
                                </span>
                              )}
                              {row.isTeam && typeof row.swapCount === 'number' && (
                                <span
                                  className={`px-2 py-0.5 rounded font-mono font-black border ${
                                    (row.requiredSwaps ?? 0) > 0 &&
                                    row.swapCount >= (row.requiredSwaps ?? 0)
                                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                      : row.swapCount > 0
                                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                      : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                                  }`}
                                >
                                  Wechsel: {row.swapCount}
                                  {(row.requiredSwaps ?? 0) > 0
                                    ? `/${row.requiredSwaps}`
                                    : 'x'}
                                </span>
                              )}
                              {showTechIds && (
                                <>
                                  {row.exactKartName && (
                                    <span className="text-emerald-300 font-bold">
                                      • {row.exactKartName}
                                    </span>
                                  )}
                                  {row.transponderId && (
                                    <span className="font-mono text-amber-300">
                                      ID:{row.transponderId}
                                    </span>
                                  )}
                                  {row.funkId && (
                                    <span className="font-mono text-sky-300">
                                      Funk:{row.funkId}
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        <div
                          className={`col-span-1 text-center font-mono font-black tabular-nums ${
                            isFlashing ? 'text-amber-200' : 'text-slate-200'
                          } ${
                            compactRows ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'
                          }`}
                        >
                          <span className={isFlashing ? 'rm-lap-pop' : ''}>{row.laps}</span>
                        </div>

                        <div
                          className={`col-span-2 text-right font-mono font-black tabular-nums ${
                            compactRows ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'
                          } ${
                            isOverallFastest
                              ? 'text-fuchsia-300'
                              : pos === 1
                              ? 'text-amber-300'
                              : 'text-white'
                          }`}
                        >
                          {formatLapClock(row.bestSec)}
                        </div>

                        <div
                          className={`col-span-2 text-right font-mono font-bold tabular-nums ${
                            compactRows ? 'text-base sm:text-xl' : 'text-lg sm:text-2xl'
                          } ${
                            isFlashing
                              ? flashState?.kind === 'overall'
                                ? 'text-fuchsia-200 font-black'
                                : flashState?.kind === 'pb'
                                ? 'text-emerald-300 font-black'
                                : 'text-white font-black'
                              : isPersonalHot
                              ? 'text-emerald-400'
                              : 'text-slate-300'
                          }`}
                        >
                          <span className={isFlashing ? 'rm-lap-pop' : ''}>
                            {formatLapClock(row.lastSec)}
                          </span>
                        </div>

                        <div className="col-span-1 text-right">
                          <div
                            className={`font-mono font-black tabular-nums ${
                              compactRows ? 'text-sm sm:text-lg' : 'text-base sm:text-xl'
                            } ${
                              pos === 1 ? 'text-emerald-400' : 'text-amber-400/95'
                            }`}
                          >
                            {diffText}
                          </div>
                          {pos > 1 && gapPct > 0 && (
                            <div className="mt-1 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-500/75"
                                style={{ width: `${Math.max(8, gapPct)}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </main>

        {/* ===================================================================
            4. UNTERE LEISTE: NÄCHSTER LAUF + RESTZEIT-KOMPAKT + UHR
           =================================================================== */}
        <footer className="relative z-10 px-5 sm:px-8 py-2.5 bg-[#0D1117]/95 border-t border-slate-800/90 shrink-0">
          <div className="max-w-[1860px] mx-auto flex flex-wrap items-center justify-between gap-3">
            {useEventSource && spectator?.nextSession ? (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black uppercase flex items-center shrink-0">
                  <ChevronRight className="w-3.5 h-3.5 mr-0.5" />
                  Als Nächstes: {spectator.nextSession.title}
                </span>
                <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
                  {spectator.nextSession.drivers.slice(0, 8).map((d, i) => (
                    <span
                      key={`${d.driverName}-${i}`}
                      className="px-2.5 py-0.5 rounded-lg bg-[#161B22] border border-slate-700/80 text-slate-200 font-bold"
                    >
                      {d.driverName}{' '}
                      <span className="font-mono text-amber-400 font-black">
                        ({d.kartName})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-400">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>HR-RaceMaster Live-Timing • Kartbahn Rheinfelden</span>
              </div>
            )}

            <div className="flex items-center gap-3 text-xs font-mono text-slate-400 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 ${
                  bridgeOnline ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    bridgeOnline ? 'bg-emerald-400' : 'bg-slate-600'
                  }`}
                />
                {bridgeOnline ? 'KaRaS Live' : 'Offline'}
              </span>
              <span>•</span>
              <span>Zoom {effectiveZoom}%</span>
              <span>•</span>
              <span>{clockStr}</span>
            </div>
          </div>
        </footer>
      </div>

      {/* =====================================================================
          5. UNSKALIERTE SCHWEBENDE STEUERLEISTE (ZOOM + FAHRZEIT + TV-OPTIONEN)
         ===================================================================== */}
      <div
        onMouseEnter={() => {
          setToolbarHovered(true);
          setControlsVisible(true);
        }}
        onMouseLeave={() => setToolbarHovered(false)}
        className={`fixed bottom-4 right-4 left-4 sm:left-auto z-50 transition-opacity duration-300 ${
          controlsVisible || toolbarHovered
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="p-2.5 rounded-2xl bg-[#161B22]/95 border border-slate-700 shadow-2xl backdrop-blur-md text-xs space-y-2 max-w-full">
          {/* Reihe 1: Monitor-Zoom (für niedrige Auflösungen wie 1024x768 / 1280x720) & Fahrzeit */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Zoom-Block */}
            <div className="flex items-center gap-1 bg-[#0D1117] border border-slate-700/80 rounded-xl p-1">
              <button
                type="button"
                onClick={() => applyManualZoom(effectiveZoom - 5)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
                title="Verkleinern (-5%)"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <span className="px-2 font-mono font-black text-amber-400 min-w-[66px] text-center">
                {zoomMode === 'auto' ? `Auto ${effectiveZoom}%` : `${effectiveZoom}%`}
              </span>

              <button
                type="button"
                onClick={() => applyManualZoom(effectiveZoom + 5)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
                title="Vergrößern (+5%)"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <div className="h-4 w-px bg-slate-700 mx-0.5" />

              {[65, 75, 85, 100].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => applyManualZoom(z)}
                  className={`px-2 py-1 rounded-lg font-mono font-bold transition ${
                    zoomMode === 'manual' && manualZoom === z
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {z}%
                </button>
              ))}

              <button
                type="button"
                onClick={enableAutoZoom}
                className={`px-2 py-1 rounded-lg font-bold transition ${
                  zoomMode === 'auto'
                    ? 'bg-emerald-500 text-slate-950 font-black'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
                title="Zoom automatisch an Bildschirm-Auflösung anpassen"
              >
                Auto
              </button>
            </div>

            {/* Fahrzeit-Block */}
            <div className="flex items-center gap-1 bg-[#0D1117] border border-slate-700/80 rounded-xl p-1">
              <span className="px-1.5 text-[11px] font-bold text-slate-400 flex items-center">
                <Timer className="w-3.5 h-3.5 mr-1 text-emerald-400" />
                Zeit:
              </span>
              {karasBridgeDurSec !== null && (
                <button
                  type="button"
                  onClick={() => setManualDurationOverride(false)}
                  className={`px-2 py-1 rounded-lg font-mono font-black transition ${
                    karasDurationActive
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950'
                  }`}
                  title="Eingestellte Rennzeit live aus KaRaS uebernehmen"
                >
                  KaRaS {Math.round(karasBridgeDurSec / 60)}m
                </button>
              )}
              {[1, 5, 8, 10, 12, 15, 20].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleSetDurationMinutes(m)}
                  className={`px-2 py-1 rounded-lg font-mono font-bold transition ${
                    activeDurationMinutes === m
                      ? 'bg-emerald-500 text-slate-950 font-black'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {m}m
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleAdjustRemainingSeconds(-60)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                title="Restzeit -1 Minute"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleAdjustRemainingSeconds(60)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                title="Restzeit +1 Minute"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (useEventSource) {
                    fetch('/api/spectator', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'reset_timer' }),
                    }).catch(() => {});
                  } else {
                    setDirectStartMs(isRunning ? Date.now() : null);
                    setDirectStoppedAtMs(null);
                    setDirectExtraOffsetMs(0);
                  }
                }}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="Countdown neu starten"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Reihe 2: Quelle, Sortierung, IDs, Filter & Vollbild */}
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() =>
                setSourcePref((p) =>
                  p === 'auto' ? 'karas' : p === 'karas' ? 'event' : 'auto'
                )
              }
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
            >
              Quelle:{' '}
              {sourcePref === 'auto'
                ? 'Auto'
                : sourcePref === 'event'
                ? 'Event'
                : 'Direkt-KaRaS'}
            </button>

            <button
              type="button"
              onClick={() =>
                setSortPref((p) =>
                  p === 'auto' ? 'best_lap' : p === 'best_lap' ? 'laps' : 'auto'
                )
              }
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
            >
              Sort:{' '}
              {sortPref === 'auto'
                ? 'Auto'
                : sortPref === 'best_lap'
                ? 'Bestzeit'
                : 'Runden'}
            </button>

            <button
              type="button"
              onClick={() =>
                setTimerMode((m) => (m === 'remaining' ? 'elapsed' : 'remaining'))
              }
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
            >
              Uhr: {timerMode === 'remaining' ? 'Restzeit' : 'Laufzeit'}
            </button>

            <button
              type="button"
              onClick={() => setShowTechIds((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl font-bold ${
                showTechIds
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              IDs: {showTechIds ? 'AN' : 'AUS'}
            </button>

            <button
              type="button"
              onClick={() => setOnlyActive((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl font-bold ${
                onlyActive
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {onlyActive ? 'Nur aktive' : 'Alle zeigen'}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-1"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" /> Beenden
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" /> Vollbild
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
