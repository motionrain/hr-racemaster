// src/app/box/page.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Timer,
  Minus,
  Plus,
  RotateCcw,
  Radio,
  Zap,
  Sparkles,
} from 'lucide-react';
import type { SpectatorPayload } from '../api/spectator/route';

const BOX_ZOOM_STORAGE_KEY = 'hr_racemaster_box_zoom_v1';
const BOX_DURATION_STORAGE_KEY = 'hr_racemaster_box_duration_min_v1';
const BOX_DECIMALS_STORAGE_KEY = 'hr_racemaster_box_decimals_v1';

interface BridgeLastPassing {
  seq: number;
  ts: number;
  kart: string;
  laps: number;
  lap_sec: number;
  best_lap: number | null;
  first?: boolean;
  is_pb?: boolean;
  is_overall_best?: boolean;
  transponder_id?: string;
  funk_id?: string;
  label?: string;
}

interface BridgeKart {
  best_lap?: number | null;
  last_lap?: number | null;
  laps?: number;
  active?: boolean;
  label?: string;
  exact_name?: string;
  last_pass_seq?: number;
  last_pass_ts?: number;
}

interface BridgeStatus {
  race_active?: boolean;
  start_seq?: number;
  stop_seq?: number;
  pass_seq?: number;
  race_started_at?: number | null;
  race_stopped_at?: number | null;
  race_duration_sec?: number | null;
  remaining_sec?: number | null;
  last_passing?: BridgeLastPassing | null;
  karts?: Record<string, BridgeKart>;
}

interface ActiveBoxPassing {
  nonce: number;
  kartKey: string;
  kartDisplay: string;
  driverName: string;
  laps: number;
  pos: number;
  lapSec: number | null;
  bestSec: number | null;
  diffText: string;
  isPB: boolean;
  isOverallBest: boolean;
  isFirstCrossing: boolean;
  isKids: boolean;
  timestampMs: number;
}

function formatBoxLap(sec: number | null, decimals: 2 | 3): string {
  if (sec === null || !isFinite(sec) || sec <= 0) {
    return decimals === 2 ? '--.--' : '--.---';
  }
  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const rem = sec - mins * 60;
    const remStr = rem < 10 ? `0${rem.toFixed(decimals)}` : rem.toFixed(decimals);
    return `${mins}:${remStr}`;
  }
  return sec.toFixed(decimals);
}

function formatBoxRemaining(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const hundredths = Math.floor((clamped % 1000) / 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function normalizeKartKey(raw: string): string {
  const clean = (raw || '').trim();
  const mKids = clean.match(/^Kids\s*0*(\d+)/i);
  if (mKids) return `Kids ${parseInt(mKids[1], 10)}`;
  const digits = clean.replace(/\D/g, '');
  return digits || clean;
}

function formatKartDisplay(kartKey: string): { text: string; isKids: boolean } {
  const mKids = kartKey.match(/^Kids\s*0*(\d+)/i);
  if (mKids) return { text: `K${mKids[1]}`, isKids: true };
  return { text: kartKey.replace(/^Kart\s*/i, '') || '-', isKids: false };
}

function computeAutoZoom(width: number, height: number): number {
  if (width >= 1600 && height >= 900) return 100;
  if (width >= 1280 && height >= 720) return 90;
  if (width >= 1024 && height >= 600) return 80;
  return 70;
}

export default function DriverBoxMonitorPage() {
  const [spectator, setSpectator] = useState<SpectatorPayload | null>(null);
  const [bridgeData, setBridgeData] = useState<BridgeStatus | null>(null);
  const [bridgeOnline, setBridgeOnline] = useState<boolean>(false);

  const [activePassing, setActivePassing] = useState<ActiveBoxPassing | null>(null);
  const [decimals, setDecimals] = useState<2 | 3>(2);
  const [showDriverName, setShowDriverName] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [toolbarHovered, setToolbarHovered] = useState<boolean>(false);

  // Zoom (50%–130% oder Auto)
  const [zoomMode, setZoomMode] = useState<'auto' | 'manual'>('auto');
  const [manualZoom, setManualZoom] = useState<number>(100);
  const [autoZoom, setAutoZoom] = useState<number>(100);

  // Restzeit für Direkt-KaRaS
  const [directDurationMin, setDirectDurationMin] = useState<number>(10);
  const [directExtraOffsetMs, setDirectExtraOffsetMs] = useState<number>(0);
  const [directStartMs, setDirectStartMs] = useState<number | null>(null);
  const [directStoppedAtMs, setDirectStoppedAtMs] = useState<number | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBridgePassSeqRef = useRef<number>(0);
  const prevKartStatsRef = useRef<
    Record<string, { laps: number; best: number | null; last: number | null }>
  >({});
  const prevSpecStatsRef = useRef<
    Record<string, { laps: number; best: number | null; last: number | null }>
  >({});
  const prevDirectActiveRef = useRef<boolean>(false);
  const prevDirectStartSeqRef = useRef<number | null>(null);
  const passingNonceRef = useRef<number>(1);
  const spectatorRef = useRef<SpectatorPayload | null>(null);

  useEffect(() => {
    spectatorRef.current = spectator;
  }, [spectator]);

  // Initialisierung (Zoom, Minuten, Dezimalstellen aus URL oder localStorage)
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
        const z = parseInt(urlZoom, 10);
        if (!isNaN(z) && z >= 50 && z <= 130) {
          setZoomMode('manual');
          setManualZoom(z);
        }
      } else {
        const savedZ = window.localStorage.getItem(BOX_ZOOM_STORAGE_KEY);
        if (savedZ === 'auto') {
          setZoomMode('auto');
        } else if (savedZ) {
          const z = parseInt(savedZ, 10);
          if (!isNaN(z) && z >= 50 && z <= 130) {
            setZoomMode('manual');
            setManualZoom(z);
          }
        }
      }

      if (urlMin) {
        const m = parseInt(urlMin, 10);
        if (!isNaN(m) && m >= 1 && m <= 120) setDirectDurationMin(m);
      } else {
        const savedM = window.localStorage.getItem(BOX_DURATION_STORAGE_KEY);
        if (savedM) {
          const m = parseInt(savedM, 10);
          if (!isNaN(m) && m >= 1 && m <= 120) setDirectDurationMin(m);
        }
      }

      const savedDec = window.localStorage.getItem(BOX_DECIMALS_STORAGE_KEY);
      if (savedDec === '3') setDecimals(3);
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
      window.localStorage.setItem(BOX_ZOOM_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const enableAutoZoom = useCallback(() => {
    setZoomMode('auto');
    try {
      window.localStorage.setItem(BOX_ZOOM_STORAGE_KEY, 'auto');
    } catch {
      // ignore
    }
  }, []);

  const effectiveZoom = zoomMode === 'auto' ? autoZoom : manualZoom;
  const scale = effectiveZoom / 100;

  // Schneller 50ms-Ticker für flüssige Hundertstel-Restzeit (wie KaRaS 4:49.55)
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 50);
    return () => clearInterval(t);
  }, []);

  // Steuerleiste bei Mausruhe automatisch ausblenden
  useEffect(() => {
    const scheduleHide = () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (!toolbarHovered) {
        hideTimerRef.current = setTimeout(() => setControlsVisible(false), 4500);
      }
    };
    const onMove = () => {
      setControlsVisible(true);
      scheduleHide();
    };
    onMove();
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchstart', onMove);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchstart', onMove);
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

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Tastenkürzel (+ / - Zoom, 0 = 100%, A = Auto, F = Vollbild)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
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

  // Position & Diff eines Karts aus der aktuellen Rangliste berechnen
  const computeRankAndDiff = useCallback(
    (
      kartKey: string,
      kartsMap: Record<string, BridgeKart> | undefined,
      spec: SpectatorPayload | null,
      dec: 2 | 3
    ): { pos: number; diffText: string; driverName: string } => {
      const isFinal = spec?.sessionKind === 'final';
      const driverNameMap: Record<string, string> = {};
      if (spec?.entries) {
        spec.entries.forEach((e) => {
          driverNameMap[normalizeKartKey(e.kartName)] = e.driverName;
        });
      }

      const items: { key: string; laps: number; best: number | null }[] = [];

      if (kartsMap && Object.keys(kartsMap).length > 0) {
        Object.entries(kartsMap).forEach(([k, v]) => {
          items.push({
            key: k,
            laps: typeof v.laps === 'number' ? v.laps : 0,
            best: typeof v.best_lap === 'number' && v.best_lap > 0 ? v.best_lap : null,
          });
        });
      } else if (spec?.entries) {
        spec.entries.forEach((e) => {
          const bt = parseFloat(e.bestTime);
          items.push({
            key: normalizeKartKey(e.kartName),
            laps: e.laps || 0,
            best: !isNaN(bt) && bt > 0 ? bt : null,
          });
        });
      }

      items.sort((a, b) => {
        if (isFinal) {
          if (b.laps !== a.laps) return b.laps - a.laps;
          return (a.best ?? 999999) - (b.best ?? 999999);
        }
        const tA = a.best ?? 999999;
        const tB = b.best ?? 999999;
        if (tA !== tB) return tA - tB;
        return b.laps - a.laps;
      });

      const idx = items.findIndex((i) => i.key === kartKey);
      const pos = idx >= 0 ? idx + 1 : 1;
      const leader = items[0];
      const self = idx >= 0 ? items[idx] : null;

      let diffText = dec === 2 ? '0.00' : '0.000';
      if (pos > 1 && leader && self) {
        if (isFinal && leader.laps > self.laps) {
          diffText = `+${leader.laps - self.laps} Rd`;
        } else if (leader.best !== null && self.best !== null) {
          const d = Math.max(0, self.best - leader.best);
          diffText = `+${d.toFixed(dec)}`;
        } else {
          diffText = '--';
        }
      }

      const driverName = driverNameMap[kartKey] || '';
      return { pos, diffText, driverName };
    },
    []
  );

  // 1) Schnelles Bridge-Polling (250ms = sofortige Reaktion an der Zeitschleife!)
  useEffect(() => {
    let mounted = true;

    const pollBridge = async () => {
      try {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
        const res = await fetch(`http://${host}:8080/status`, { cache: 'no-store' });
        if (!res.ok) throw new Error('offline');
        const bData = (await res.json()) as BridgeStatus;
        if (!mounted) return;

        setBridgeOnline(true);
        setBridgeData(bData);

        const activeNow = Boolean(bData.race_active);
        const seqNow = typeof bData.start_seq === 'number' ? bData.start_seq : 0;

        if (typeof bData.race_started_at === 'number' && bData.race_started_at > 0) {
          setDirectStartMs(bData.race_started_at);
        } else if (
          activeNow &&
          (!prevDirectActiveRef.current ||
            (prevDirectStartSeqRef.current !== null && seqNow > prevDirectStartSeqRef.current))
        ) {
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

        const kartsObj = bData.karts || {};

        // Bei komplett leerem Karts-Objekt nach Rennstart Reset der Vergleichstabelle
        if (Object.keys(kartsObj).length === 0) {
          prevKartStatsRef.current = {};
        }

        // A) Direkte Auswertung über Bridge v31.5 last_passing (exakt & sofort)
        const lp = bData.last_passing;
        if (lp && typeof lp.seq === 'number' && lp.seq > lastBridgePassSeqRef.current) {
          lastBridgePassSeqRef.current = lp.seq;
          const kKey = String(lp.kart);
          const { text, isKids } = formatKartDisplay(kKey);
          const { pos, diffText, driverName } = computeRankAndDiff(
            kKey,
            kartsObj,
            spectatorRef.current,
            decimals
          );
          const kEntry = kartsObj[kKey];
          const bestVal =
            typeof lp.best_lap === 'number' && lp.best_lap > 0
              ? lp.best_lap
              : typeof kEntry?.best_lap === 'number'
              ? kEntry.best_lap
              : null;

          passingNonceRef.current += 1;
          setActivePassing({
            nonce: passingNonceRef.current,
            kartKey: kKey,
            kartDisplay: text,
            driverName,
            laps: lp.laps ?? kEntry?.laps ?? 0,
            pos,
            lapSec: typeof lp.lap_sec === 'number' && lp.lap_sec > 0 ? lp.lap_sec : null,
            bestSec: bestVal,
            diffText,
            isPB: Boolean(lp.is_pb),
            isOverallBest: Boolean(lp.is_overall_best),
            isFirstCrossing: Boolean(lp.first),
            isKids,
            timestampMs: Date.now(),
          });

          // Auch prevKartStatsRef synchron halten
          prevKartStatsRef.current[kKey] = {
            laps: lp.laps ?? kEntry?.laps ?? 0,
            best: bestVal,
            last: typeof lp.lap_sec === 'number' ? lp.lap_sec : null,
          };
          return;
        }

        // B) Fallback für ältere Bridge-Versionen (ohne last_passing): Delta-Erkennung über laps/last_lap
        let triggeredKart: {
          kKey: string;
          laps: number;
          lapSec: number | null;
          bestSec: number | null;
          isPB: boolean;
        } | null = null;

        Object.entries(kartsObj).forEach(([kKey, kv]) => {
          const laps = typeof kv.laps === 'number' ? kv.laps : 0;
          const last = typeof kv.last_lap === 'number' && kv.last_lap > 0 ? kv.last_lap : null;
          const best = typeof kv.best_lap === 'number' && kv.best_lap > 0 ? kv.best_lap : null;
          const prev = prevKartStatsRef.current[kKey];

          if (prev) {
            const crossed = laps > prev.laps || (last !== null && last !== prev.last);
            if (crossed) {
              const isPB =
                prev.best !== null && best !== null && best < prev.best - 0.0005;
              triggeredKart = { kKey, laps, lapSec: last, bestSec: best, isPB };
            }
          } else if (laps > 0 || last !== null) {
            triggeredKart = { kKey, laps, lapSec: last, bestSec: best, isPB: false };
          }
          prevKartStatsRef.current[kKey] = { laps, best, last };
        });

        if (triggeredKart) {
          const t = triggeredKart as {
            kKey: string;
            laps: number;
            lapSec: number | null;
            bestSec: number | null;
            isPB: boolean;
          };
          const { text, isKids } = formatKartDisplay(t.kKey);
          const { pos, diffText, driverName } = computeRankAndDiff(
            t.kKey,
            kartsObj,
            spectatorRef.current,
            decimals
          );
          passingNonceRef.current += 1;
          setActivePassing({
            nonce: passingNonceRef.current,
            kartKey: t.kKey,
            kartDisplay: text,
            driverName,
            laps: t.laps,
            pos,
            lapSec: t.lapSec,
            bestSec: t.bestSec,
            diffText,
            isPB: t.isPB,
            isOverallBest: false,
            isFirstCrossing: t.laps === 0,
            isKids,
            timestampMs: Date.now(),
          });
        }
      } catch {
        if (mounted) setBridgeOnline(false);
      }
    };

    pollBridge();
    const timer = setInterval(pollBridge, 250);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [computeRankAndDiff, decimals]);

  // 2) Spectator-API Polling (500ms: liefert Event-Fahrernamen, Restzeit & Test-Impulse aus dem Cockpit)
  useEffect(() => {
    let mounted = true;

    const pollSpec = async () => {
      try {
        const res = await fetch('/api/spectator', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (!mounted || !json?.spectator) return;
        const spec = json.spectator as SpectatorPayload;
        setSpectator(spec);

        // Falls Bridge gerade kein last_passing gesendet hat (z. B. beim Test-Impuls im Cockpit), über Spectator triggern
        if (!bridgeOnline && Array.isArray(spec.entries)) {
          let latest: {
            kKey: string;
            driverName: string;
            laps: number;
            lapSec: number | null;
            bestSec: number | null;
            isPB: boolean;
          } | null = null;

          spec.entries.forEach((e) => {
            const kKey = normalizeKartKey(e.kartName);
            const laps = e.laps || 0;
            const last = parseFloat(e.lastTime);
            const best = parseFloat(e.bestTime);
            const lastSec = !isNaN(last) && last > 0 ? last : null;
            const bestSec = !isNaN(best) && best > 0 ? best : null;
            const prev = prevSpecStatsRef.current[kKey];

            if (prev && (laps > prev.laps || (lastSec !== null && lastSec !== prev.last))) {
              const isPB =
                prev.best !== null && bestSec !== null && bestSec < prev.best - 0.0005;
              latest = {
                kKey,
                driverName: e.driverName,
                laps,
                lapSec: lastSec,
                bestSec,
                isPB,
              };
            }
            prevSpecStatsRef.current[kKey] = { laps, best: bestSec, last: lastSec };
          });

          if (latest) {
            const l = latest as {
              kKey: string;
              driverName: string;
              laps: number;
              lapSec: number | null;
              bestSec: number | null;
              isPB: boolean;
            };
            const { text, isKids } = formatKartDisplay(l.kKey);
            const { pos, diffText } = computeRankAndDiff(l.kKey, undefined, spec, decimals);
            passingNonceRef.current += 1;
            setActivePassing({
              nonce: passingNonceRef.current,
              kartKey: l.kKey,
              kartDisplay: text,
              driverName: l.driverName,
              laps: l.laps,
              pos,
              lapSec: l.lapSec,
              bestSec: l.bestSec,
              diffText,
              isPB: l.isPB,
              isOverallBest: false,
              isFirstCrossing: l.laps === 0,
              isKids,
              timestampMs: Date.now(),
            });
          }
        }
      } catch {
        // ignore
      }
    };

    pollSpec();
    const timer = setInterval(pollSpec, 500);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [bridgeOnline, computeRankAndDiff, decimals]);

  // Restzeit berechnen (synchron zu /tv und KaRaS)
  const eventFresh = Boolean(
    spectator &&
      spectator.entries.length > 0 &&
      nowMs - spectator.updatedAt < 1000 * 60 * 30
  );

  const isRunning = eventFresh
    ? spectator?.karasState === 'running'
    : Boolean(bridgeData?.race_active);

  const totalDurationMs = eventFresh
    ? Math.max(60_000, (spectator?.durationSec || 600) * 1000)
    : Math.max(
        60_000,
        ((bridgeData?.race_duration_sec && bridgeData.race_duration_sec >= 60
          ? bridgeData.race_duration_sec
          : directDurationMin * 60) as number) * 1000
      );

  const activeStartMs = eventFresh ? spectator?.startedAtMs ?? null : directStartMs;
  const activeStopMs = eventFresh ? spectator?.stoppedAtMs ?? null : directStoppedAtMs;
  const activeOffsetMs = eventFresh ? spectator?.extraOffsetMs ?? 0 : directExtraOffsetMs;

  const remainingMs = useMemo(() => {
    if (!eventFresh && typeof bridgeData?.remaining_sec === 'number' && bridgeData.remaining_sec >= 0) {
      return Math.max(0, bridgeData.remaining_sec * 1000 + activeOffsetMs);
    }
    if (!activeStartMs) {
      return Math.max(0, totalDurationMs + activeOffsetMs);
    }
    const refNow = isRunning ? nowMs : activeStopMs || nowMs;
    const elapsed = Math.max(0, refNow - activeStartMs);
    return Math.max(0, totalDurationMs + activeOffsetMs - elapsed);
  }, [
    eventFresh,
    bridgeData?.remaining_sec,
    activeStartMs,
    activeStopMs,
    isRunning,
    nowMs,
    totalDurationMs,
    activeOffsetMs,
  ]);

  const handleSetDurationMinutes = (mins: number) => {
    const safeMin = Math.max(1, Math.min(120, Math.round(mins)));
    if (eventFresh && spectator) {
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
        window.localStorage.setItem(BOX_DURATION_STORAGE_KEY, String(safeMin));
      } catch {
        // ignore
      }
    }
  };

  const handleAdjustSeconds = (deltaSec: number) => {
    if (eventFresh && spectator) {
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

  // Demo-Vorschau für grünes Aufblinken & Pulsieren einer neuen Bestzeit
  const triggerTestPB = () => {
    passingNonceRef.current += 1;
    const baseTime = 23.6 + Math.random() * 0.55;
    setActivePassing({
      nonce: passingNonceRef.current,
      kartKey: '15',
      kartDisplay: '15',
      driverName: 'Test-Durchfahrt',
      laps: (activePassing?.laps ?? 6) + 1,
      pos: 1,
      lapSec: Number(baseTime.toFixed(3)),
      bestSec: Number(baseTime.toFixed(3)),
      diffText: decimals === 2 ? '0.00' : '0.000',
      isPB: true,
      isOverallBest: true,
      isFirstCrossing: false,
      isKids: false,
      timestampMs: Date.now(),
    });
  };

  const isPBActive = Boolean(
    activePassing?.isPB && nowMs - activePassing.timestampMs < 4800
  );
  const isFreshPass = Boolean(
    activePassing && nowMs - activePassing.timestampMs < 650
  );

  const isFinal30s = isRunning && remainingMs > 0 && remainingMs <= 30_000;
  const isFinal2m = isRunning && remainingMs > 30_000 && remainingMs <= 120_000;
  const activeDurationMinutes = Math.round(totalDurationMs / 60_000);

  return (
    <div className="fixed inset-0 w-screen h-screen bg-black text-white overflow-hidden select-none">
      {/* Skalierte Vollbild-Bühne für jeden Boxen-Monitor */}
      <div
        className="flex flex-col justify-between relative overflow-hidden bg-black px-6 sm:px-10 py-5 sm:py-7"
        style={{
          width: `${100 / scale}vw`,
          height: `${100 / scale}vh`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Grünes Hintergrund-Leuchten bei neuer persönlicher Bestzeit */}
        {isPBActive && (
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              background:
                'radial-gradient(ellipse 75% 55% at 50% 50%, rgba(34, 197, 94, 0.24), transparent 72%)',
            }}
          />
        )}

        {/* ===================================================================
            OBERE REIHE: Rnd  |  Pos  |  Kart  (wie KaRaS Fahreranzeige)
           =================================================================== */}
        <div className="relative z-10 grid grid-cols-3 items-start text-center shrink-0">
          <div>
            <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-neutral-300">
              Rnd
            </div>
            <div className="mt-1 sm:mt-2 font-mono font-black tabular-nums text-6xl sm:text-7xl lg:text-8xl leading-none text-white">
              {activePassing ? activePassing.laps : '-'}
            </div>
          </div>

          <div>
            <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-neutral-300">
              Pos
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-6xl sm:text-7xl lg:text-8xl leading-none ${
                activePassing?.pos === 1 ? 'text-amber-400' : 'text-white'
              }`}
            >
              {activePassing ? activePassing.pos : '-'}
            </div>
          </div>

          <div>
            <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-neutral-300">
              Kart
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-6xl sm:text-7xl lg:text-8xl leading-none ${
                activePassing?.isKids ? 'text-sky-400' : 'text-white'
              }`}
            >
              {activePassing ? activePassing.kartDisplay : '-'}
            </div>
            {showDriverName && activePassing?.driverName && (
              <div className="mt-1 text-base sm:text-2xl font-bold text-amber-400 truncate max-w-full px-2">
                {activePassing.driverName}
              </div>
            )}
          </div>
        </div>

        {/* ===================================================================
            MITTE: EXTRA GROSSE RUNDENZEIT (GRÖSSER ALS KARAS!)
                   Bei neuer persönlicher Bestzeit: blinkt grün & pulsiert größer!
           =================================================================== */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center min-h-0">
          {isPBActive && (
            <div className="mb-2 sm:mb-3 px-5 py-1.5 rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-emerald-300 text-sm sm:text-2xl font-black uppercase tracking-[0.2em] flex items-center gap-2 animate-pulse">
              <Zap className="w-5 h-5 sm:w-7 sm:h-7 fill-emerald-400 text-emerald-400" />
              <span>
                {activePassing?.isOverallBest
                  ? 'NEUE BESTZEIT LAUF!'
                  : 'NEUE PERSÖNLICHE BESTZEIT!'}
              </span>
            </div>
          )}

          {activePassing ? (
            <div
              key={activePassing.nonce}
              className={`font-sans font-black tabular-nums leading-[0.84] tracking-tight text-center transition-colors ${
                isPBActive
                  ? 'rm-box-pb-pulse text-emerald-400'
                  : isFreshPass
                  ? 'rm-box-pass-flash text-white'
                  : 'text-white'
              }`}
              style={{
                fontSize:
                  decimals === 2
                    ? 'clamp(7.5rem, 29vw, 33rem)'
                    : 'clamp(6.2rem, 24vw, 27rem)',
              }}
            >
              {activePassing.isFirstCrossing
                ? 'START'
                : formatBoxLap(activePassing.lapSec, decimals)}
            </div>
          ) : (
            <div className="text-center space-y-3">
              <div
                className="font-sans font-black tabular-nums leading-[0.85] text-neutral-700"
                style={{ fontSize: 'clamp(7rem, 25vw, 28rem)' }}
              >
                {decimals === 2 ? '00.00' : '00.000'}
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-sm sm:text-lg font-bold text-neutral-400">
                <Radio
                  className={`w-4 h-4 ${
                    bridgeOnline ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <span>
                  {bridgeOnline
                    ? 'Bereit – warte auf nächste Überfahrt an der Zeitschleife...'
                    : 'Suche KaRaS-Bridge (Port 8080)...'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* ===================================================================
            UNTERE REIHE: Restzeit  |  Bestzeit  |  Diff  (wie KaRaS)
           =================================================================== */}
        <div className="relative z-10 grid grid-cols-3 items-end text-center shrink-0">
          <div>
            <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-neutral-300">
              Restzeit
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-5xl sm:text-6xl lg:text-7xl leading-none ${
                isFinal30s
                  ? 'text-rose-500 animate-pulse'
                  : isFinal2m
                  ? 'text-amber-400'
                  : 'text-white'
              }`}
            >
              {formatBoxRemaining(remainingMs)}
            </div>
          </div>

          <div>
            <div
              className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide ${
                isPBActive ? 'text-emerald-400' : 'text-neutral-300'
              }`}
            >
              Bestzeit
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-5xl sm:text-6xl lg:text-7xl leading-none ${
                isPBActive ? 'rm-box-pb-sub-pulse text-emerald-400' : 'text-white'
              }`}
            >
              {activePassing ? formatBoxLap(activePassing.bestSec, decimals) : '--.--'}
            </div>
          </div>

          <div>
            <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-neutral-300">
              Diff
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-5xl sm:text-6xl lg:text-7xl leading-none ${
                activePassing?.pos === 1 ? 'text-emerald-400' : 'text-white'
              }`}
            >
              {activePassing ? activePassing.diffText : '--'}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          SCHWEBENDE STEUERLEISTE (UNSKALIERT, BLENDET BEI MAUSRUHE KOMPLETT AUS)
         ===================================================================== */}
      <div
        onMouseEnter={() => {
          setToolbarHovered(true);
          setControlsVisible(true);
        }}
        onMouseLeave={() => setToolbarHovered(false)}
        className={`fixed bottom-3 right-3 left-3 sm:left-auto z-50 transition-opacity duration-300 ${
          controlsVisible || toolbarHovered
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="p-2 rounded-2xl bg-[#161B22]/95 border border-slate-700 shadow-2xl backdrop-blur-md text-xs flex flex-wrap items-center gap-2">
          {/* Zoom-Steuerung */}
          <div className="flex items-center gap-1 bg-[#0D1117] border border-slate-700/80 rounded-xl p-1">
            <button
              type="button"
              onClick={() => applyManualZoom(effectiveZoom - 5)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
              title="Zoom -5%"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono font-black text-amber-400 min-w-[62px] text-center">
              {zoomMode === 'auto' ? `Auto ${effectiveZoom}%` : `${effectiveZoom}%`}
            </span>
            <button
              type="button"
              onClick={() => applyManualZoom(effectiveZoom + 5)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
              title="Zoom +5%"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {[70, 85, 100].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => applyManualZoom(z)}
                className={`px-2 py-1 rounded-lg font-mono font-bold ${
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
              className={`px-2 py-1 rounded-lg font-bold ${
                zoomMode === 'auto'
                  ? 'bg-emerald-500 text-slate-950 font-black'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Auto
            </button>
          </div>

          {/* Restzeit-Steuerung */}
          <div className="flex items-center gap-1 bg-[#0D1117] border border-slate-700/80 rounded-xl p-1">
            <Timer className="w-3.5 h-3.5 ml-1 text-emerald-400" />
            {[8, 10, 12, 15].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSetDurationMinutes(m)}
                className={`px-2 py-1 rounded-lg font-mono font-bold ${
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
              onClick={() => handleAdjustSeconds(-60)}
              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              title="Restzeit -1 Min"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleAdjustSeconds(60)}
              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              title="Restzeit +1 Min"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (eventFresh) {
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
              title="Timer zurücksetzen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Optionen */}
          <button
            type="button"
            onClick={() => {
              const next: 2 | 3 = decimals === 2 ? 3 : 2;
              setDecimals(next);
              try {
                window.localStorage.setItem(BOX_DECIMALS_STORAGE_KEY, String(next));
              } catch {
                // ignore
              }
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono font-bold"
            title="Nachkommastellen umschalten"
          >
            {decimals === 2 ? '0.00' : '0.000'}
          </button>

          <button
            type="button"
            onClick={() => setShowDriverName((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl font-bold ${
              showDriverName
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            Name: {showDriverName ? 'AN' : 'AUS'}
          </button>

          <button
            type="button"
            onClick={triggerTestPB}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 font-black flex items-center gap-1"
            title="Grünes Bestzeit-Pulsieren sofort testen"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Test PB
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
  );
}
