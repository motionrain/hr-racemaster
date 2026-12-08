// src/app/box/page.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
// Fahreranzeige / Box-Monitor im reinen Ampel-Modus:
// - Rennen startet (KaRaS / Ampel Gruen) -> sofort grosses gruenes START bis zur ersten gezeiteten Runde
// - Waehrend des Rennens -> riesige Rundenzeit + gruener Bestzeit-Puls + Rnd / Pos / Kart / Laufzeit / Bestzeit / Diff
// - Rennen endet oder Abbruch (KaRaS / Ampel Rot) -> sofort rot blinkendes BOX (ohne Zeitvorgabe!)
'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Radio,
  Sparkles,
  Play,
  Flag,
  Shield,
} from 'lucide-react';
import type { SpectatorPayload } from '../api/spectator/route';

const BOX_ZOOM_STORAGE_KEY = 'hr_racemaster_box_zoom_v1';
const BOX_DECIMALS_STORAGE_KEY = 'hr_racemaster_box_decimals_v1';
const BOX_KNIGHT_FX_STORAGE_KEY = 'hr_racemaster_box_knight_fx_v1';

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

type AmpelPhase = 'idle' | 'start' | 'racing' | 'box';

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

function formatElapsedClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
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
  const [knightBestLapEnabled, setKnightBestLapEnabled] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [toolbarHovered, setToolbarHovered] = useState<boolean>(false);

  // Reiner Ampel-Zustand (ohne Zeitvorgabe!)
  const [ampelPhase, setAmpelPhase] = useState<AmpelPhase>('idle');
  const [startSignalNonce, setStartSignalNonce] = useState<number>(0);
  const [raceStartedAtMs, setRaceStartedAtMs] = useState<number | null>(null);
  const [raceStoppedAtMs, setRaceStoppedAtMs] = useState<number | null>(null);
  const [manualPreview, setManualPreview] = useState<'none' | 'start' | 'box'>('none');

  // Zoom (50%–130% oder Auto)
  const [zoomMode, setZoomMode] = useState<'auto' | 'manual'>('auto');
  const [manualZoom, setManualZoom] = useState<number>(100);
  const [autoZoom, setAutoZoom] = useState<number>(100);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBridgePassSeqRef = useRef<number>(0);
  const prevKartStatsRef = useRef<
    Record<string, { laps: number; best: number | null; last: number | null }>
  >({});
  const prevSpecStatsRef = useRef<
    Record<string, { laps: number; best: number | null; last: number | null }>
  >({});
  const prevBridgeActiveRef = useRef<boolean | null>(null);
  const prevBridgeStartSeqRef = useRef<number | null>(null);
  const prevBridgeStopSeqRef = useRef<number | null>(null);
  const prevSpecStateRef = useRef<string | null>(null);
  const passingNonceRef = useRef<number>(1);
  const spectatorRef = useRef<SpectatorPayload | null>(null);

  useEffect(() => {
    spectatorRef.current = spectator;
  }, [spectator]);

  const enterStartPhase = useCallback((startedMs?: number | null) => {
    setManualPreview('none');
    setActivePassing(null);
    prevKartStatsRef.current = {};
    setRaceStartedAtMs(startedMs || Date.now());
    setRaceStoppedAtMs(null);
    setStartSignalNonce((n) => n + 1);
    setAmpelPhase('start');
  }, []);

  const enterBoxPhase = useCallback((stoppedMs?: number | null) => {
    setManualPreview('none');
    setRaceStoppedAtMs(stoppedMs || Date.now());
    setAmpelPhase('box');
  }, []);

  useEffect(() => {
    const updateAuto = () => {
      setAutoZoom(computeAutoZoom(window.innerWidth, window.innerHeight));
    };
    updateAuto();
    window.addEventListener('resize', updateAuto);

    try {
      const params = new URLSearchParams(window.location.search);
      const urlZoom = params.get('zoom');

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

      const savedDec = window.localStorage.getItem(BOX_DECIMALS_STORAGE_KEY);
      if (savedDec === '3') setDecimals(3);

      const urlKnight = params.get('knight');
      if (urlKnight === '0' || urlKnight === 'false') {
        setKnightBestLapEnabled(false);
      } else if (urlKnight === '1' || urlKnight === 'true') {
        setKnightBestLapEnabled(true);
      } else {
        const savedKnight = window.localStorage.getItem(BOX_KNIGHT_FX_STORAGE_KEY);
        if (savedKnight === '0') setKnightBestLapEnabled(false);
        if (savedKnight === '1') setKnightBestLapEnabled(true);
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

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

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

  const computeRankAndDiff = useCallback(
    (
      kartKey: string,
      kartsMap: Record<string, BridgeKart> | undefined,
      spec: SpectatorPayload | null,
      dec: 2 | 3
    ): { pos: number; diffText: string; driverName: string } => {
      const isFinalOrTeam =
        spec?.sessionKind === 'final' || spec?.eventMode === 'team';
      const driverNameMap: Record<string, string> = {};
      if (spec?.entries) {
        spec.entries.forEach((e) => {
          const display =
            e.isTeam && e.activeTeamDriver
              ? `${e.driverName} (${e.activeTeamDriver})`
              : e.driverName;
          driverNameMap[normalizeKartKey(e.kartName)] = display;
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
        if (isFinalOrTeam) {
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
        if (isFinalOrTeam && leader.laps > self.laps) {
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

  // 1) Schnelles Bridge-Polling (250ms) — direkte Ampel-Quelle (RE*.dat / KaRaS)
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
        const startSeqNow = typeof bData.start_seq === 'number' ? bData.start_seq : 0;
        const stopSeqNow = typeof bData.stop_seq === 'number' ? bData.stop_seq : 0;
        const startedAtNow =
          typeof bData.race_started_at === 'number' && bData.race_started_at > 0
            ? bData.race_started_at
            : null;
        const stoppedAtNow =
          typeof bData.race_stopped_at === 'number' && bData.race_stopped_at > 0
            ? bData.race_stopped_at
            : null;

        const prevActive = prevBridgeActiveRef.current;
        const prevStartSeq = prevBridgeStartSeqRef.current;
        const prevStopSeq = prevBridgeStopSeqRef.current;

        // Initialer Zustand beim Oeffnen von /box
        if (prevActive === null) {
          if (activeNow) {
            setRaceStartedAtMs(startedAtNow || Date.now());
            setRaceStoppedAtMs(null);
            const hasTimedLap = Object.values(bData.karts || {}).some(
              (k) => (k.laps || 0) > 0 && typeof k.last_lap === 'number' && k.last_lap > 0
            );
            setAmpelPhase(hasTimedLap ? 'racing' : 'start');
          } else if (stoppedAtNow !== null || stopSeqNow > 0) {
            setRaceStoppedAtMs(stoppedAtNow);
            setAmpelPhase('box');
          } else {
            setAmpelPhase('idle');
          }
        } else {
          // Neuer Rennstart (Ampel GRUEN) -> sofort auf gruenes START schalten!
          const isNewStart =
            (prevStartSeq !== null && startSeqNow > prevStartSeq && activeNow) ||
            (activeNow && !prevActive);

          // Rennende / Abbruch (Ampel ROT) -> sofort auf rot blinkendes BOX schalten!
          const isNewStop =
            (prevStopSeq !== null && stopSeqNow > prevStopSeq && !activeNow) ||
            (!activeNow && prevActive);

          if (isNewStart) {
            enterStartPhase(startedAtNow);
          } else if (isNewStop) {
            enterBoxPhase(stoppedAtNow);
          }
        }

        prevBridgeActiveRef.current = activeNow;
        prevBridgeStartSeqRef.current = startSeqNow;
        prevBridgeStopSeqRef.current = stopSeqNow;

        const kartsObj = bData.karts || {};
        if (Object.keys(kartsObj).length === 0) {
          prevKartStatsRef.current = {};
        }

        // Nur waehrend aktivem Rennen Durchfahrten auf die Anzeige bringen
        if (!activeNow) {
          return;
        }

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
          const lapSecVal =
            typeof lp.lap_sec === 'number' && lp.lap_sec > 0 ? lp.lap_sec : null;
          const isFirst = Boolean(lp.first) || lapSecVal === null;

          passingNonceRef.current += 1;
          setActivePassing({
            nonce: passingNonceRef.current,
            kartKey: kKey,
            kartDisplay: text,
            driverName,
            laps: lp.laps ?? kEntry?.laps ?? 0,
            pos,
            lapSec: lapSecVal,
            bestSec: bestVal,
            diffText,
            isPB: Boolean(lp.is_pb),
            isOverallBest: Boolean(lp.is_overall_best),
            isFirstCrossing: isFirst,
            isKids,
            timestampMs: Date.now(),
          });

          if (!isFirst) {
            setAmpelPhase('racing');
          }

          prevKartStatsRef.current[kKey] = {
            laps: lp.laps ?? kEntry?.laps ?? 0,
            best: bestVal,
            last: lapSecVal,
          };
          return;
        }

        let prevSessionBest: number | null = null;
        Object.values(prevKartStatsRef.current).forEach((st) => {
          if (st.best !== null && (prevSessionBest === null || st.best < prevSessionBest)) {
            prevSessionBest = st.best;
          }
        });

        let triggeredKart: {
          kKey: string;
          laps: number;
          lapSec: number | null;
          bestSec: number | null;
          isPB: boolean;
          isOverallBest: boolean;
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
              const isOverallBest =
                prevSessionBest !== null &&
                last !== null &&
                last < prevSessionBest - 0.0005;
              triggeredKart = { kKey, laps, lapSec: last, bestSec: best, isPB, isOverallBest };
            }
          } else if (laps > 0 && last !== null) {
            const isOverallBest =
              prevSessionBest !== null && last < prevSessionBest - 0.0005;
            triggeredKart = { kKey, laps, lapSec: last, bestSec: best, isPB: false, isOverallBest };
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
            isOverallBest: boolean;
          };
          const { text, isKids } = formatKartDisplay(t.kKey);
          const { pos, diffText, driverName } = computeRankAndDiff(
            t.kKey,
            kartsObj,
            spectatorRef.current,
            decimals
          );
          const isFirst = t.laps === 0 || t.lapSec === null;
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
            isOverallBest: t.isOverallBest,
            isFirstCrossing: isFirst,
            isKids,
            timestampMs: Date.now(),
          });
          if (!isFirst) {
            setAmpelPhase('racing');
          }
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
  }, [computeRankAndDiff, decimals, enterBoxPhase, enterStartPhase]);

  // 2) Spectator-API Polling (500ms) — fuer Fahrernamen/Teamnamen & Fallback wenn Bridge offline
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

        const prevState = prevSpecStateRef.current;
        prevSpecStateRef.current = spec.karasState;

        // Nur wenn die direkte KaRaS-Bridge offline ist, den Ampelzustand ueber Spectator steuern
        if (!bridgeOnline) {
          if (prevState !== null && prevState !== 'running' && spec.karasState === 'running') {
            enterStartPhase(spec.startedAtMs);
          } else if (prevState !== null && prevState !== 'stopped' && spec.karasState === 'stopped') {
            enterBoxPhase(spec.stoppedAtMs);
          }

          if (spec.karasState === 'running' && Array.isArray(spec.entries)) {
            let prevSpecSessionBest: number | null = null;
            Object.values(prevSpecStatsRef.current).forEach((st) => {
              if (st.best !== null && (prevSpecSessionBest === null || st.best < prevSpecSessionBest)) {
                prevSpecSessionBest = st.best;
              }
            });

            let latest: {
              kKey: string;
              driverName: string;
              laps: number;
              lapSec: number | null;
              bestSec: number | null;
              isPB: boolean;
              isOverallBest: boolean;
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
                const isOverallBest =
                  prevSpecSessionBest !== null &&
                  lastSec !== null &&
                  lastSec < prevSpecSessionBest - 0.0005;
                latest = {
                  kKey,
                  driverName:
                    e.isTeam && e.activeTeamDriver
                      ? `${e.driverName} (${e.activeTeamDriver})`
                      : e.driverName,
                  laps,
                  lapSec: lastSec,
                  bestSec,
                  isPB,
                  isOverallBest,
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
                isOverallBest: boolean;
              };
              const { text, isKids } = formatKartDisplay(l.kKey);
              const { pos, diffText } = computeRankAndDiff(l.kKey, undefined, spec, decimals);
              const isFirst = l.laps === 0 || l.lapSec === null;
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
                isOverallBest: l.isOverallBest,
                isFirstCrossing: isFirst,
                isKids,
                timestampMs: Date.now(),
              });
              if (!isFirst) {
                setAmpelPhase('racing');
              }
            }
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
  }, [bridgeOnline, computeRankAndDiff, decimals, enterBoxPhase, enterStartPhase]);

  const triggerTestPB = () => {
    setManualPreview('none');
    setAmpelPhase('racing');
    passingNonceRef.current += 1;
    const baseTime = 24.1 + Math.random() * 0.45;
    setActivePassing({
      nonce: passingNonceRef.current,
      kartKey: '15',
      kartDisplay: '15',
      driverName: 'Test-PB',
      laps: (activePassing?.laps ?? 6) + 1,
      pos: 2,
      lapSec: Number(baseTime.toFixed(3)),
      bestSec: Number(baseTime.toFixed(3)),
      diffText: decimals === 2 ? '+0.24' : '+0.240',
      isPB: true,
      isOverallBest: false,
      isFirstCrossing: false,
      isKids: false,
      timestampMs: Date.now(),
    });
  };

  const triggerTestOverallBest = () => {
    setManualPreview('none');
    setAmpelPhase('racing');
    passingNonceRef.current += 1;
    const baseTime = 23.2 + Math.random() * 0.45;
    setActivePassing({
      nonce: passingNonceRef.current,
      kartKey: '15',
      kartDisplay: '15',
      driverName: 'Schnellste Runde',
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

  // Effektiver Ampel-Zustand (100% wie echte Strecken-Ampel, ohne Timer-Abbruch!)
  const isBoxAlert =
    manualPreview === 'box' || (manualPreview === 'none' && ampelPhase === 'box');
  const isGreenStart =
    !isBoxAlert &&
    (manualPreview === 'start' ||
      ampelPhase === 'start' ||
      (ampelPhase === 'racing' && Boolean(activePassing?.isFirstCrossing)));

  const isOverallBestFxActive = Boolean(
    knightBestLapEnabled &&
      !isBoxAlert &&
      !isGreenStart &&
      activePassing?.isOverallBest &&
      nowMs - activePassing.timestampMs < 5500
  );
  const isPBActive = Boolean(
    !isBoxAlert &&
      !isGreenStart &&
      !isOverallBestFxActive &&
      (activePassing?.isPB || activePassing?.isOverallBest) &&
      nowMs - activePassing.timestampMs < 4800
  );
  const isFreshPass = Boolean(
    !isBoxAlert &&
      !isGreenStart &&
      activePassing &&
      nowMs - activePassing.timestampMs < 650
  );

  // Informative Laufzeit seit Rennstart (rein informativ, steuert NICHT BOX!)
  const elapsedMs = useMemo(() => {
    if (!raceStartedAtMs) return 0;
    const refEnd =
      isBoxAlert && raceStoppedAtMs
        ? raceStoppedAtMs
        : bridgeData?.race_active || ampelPhase === 'start' || ampelPhase === 'racing'
        ? nowMs
        : raceStoppedAtMs || nowMs;
    return Math.max(0, refEnd - raceStartedAtMs);
  }, [raceStartedAtMs, raceStoppedAtMs, isBoxAlert, bridgeData?.race_active, ampelPhase, nowMs]);

  return (
    <div className="fixed inset-0 w-screen h-screen bg-black text-white overflow-hidden select-none">
      <style>{`
        @keyframes rm-box-red-blink {
          0%, 42% {
            opacity: 1;
            transform: scale(1.06);
            color: #ff2a2a;
            text-shadow: 0 0 42px rgba(239, 68, 68, 1), 0 0 95px rgba(220, 38, 38, 0.9);
          }
          55%, 88% {
            opacity: 0.16;
            transform: scale(0.97);
            color: #991b1b;
            text-shadow: 0 0 8px rgba(239, 68, 68, 0.35);
          }
          100% {
            opacity: 1;
            transform: scale(1.06);
            color: #ff2a2a;
            text-shadow: 0 0 42px rgba(239, 68, 68, 1), 0 0 95px rgba(220, 38, 38, 0.9);
          }
        }
        @keyframes rm-box-start-pulse {
          0%, 100% {
            transform: scale(1);
            color: #22c55e;
            text-shadow: 0 0 36px rgba(34, 197, 94, 0.95), 0 0 80px rgba(16, 185, 129, 0.65);
          }
          50% {
            transform: scale(1.07);
            color: #86efac;
            text-shadow: 0 0 60px rgba(74, 222, 128, 1), 0 0 110px rgba(34, 197, 94, 0.9);
          }
        }
        .rm-box-red-blink {
          animation: rm-box-red-blink 0.9s ease-in-out infinite;
        }
        .rm-box-start-pulse {
          animation: rm-box-start-pulse 1.15s ease-in-out infinite;
        }
        @keyframes rm-box-overall-blink {
          0%, 49% {
            color: #22c55e;
            text-shadow: 0 0 36px rgba(34, 197, 94, 0.98), 0 0 84px rgba(16, 185, 129, 0.8), 0 4px 18px rgba(0, 0, 0, 0.95);
          }
          50%, 100% {
            color: rgb(239, 228, 70);
            text-shadow: 0 0 40px rgba(239, 228, 70, 1), 0 0 92px rgba(240, 237, 192, 0.9), 0 4px 18px rgba(0, 0, 0, 0.95);
          }
        }
        @keyframes rm-box-overall-aura {
          0%, 49% {
            background: radial-gradient(ellipse 76% 62% at 50% 50%, rgba(34, 197, 94, 0.34), transparent 72%);
          }
          50%, 100% {
            background: radial-gradient(ellipse 76% 62% at 50% 50%, rgba(192, 38, 211, 0.38), transparent 72%);
          }
        }
        .rm-box-overall-blink {
          animation: rm-box-overall-blink 0.28s linear infinite;
        }
        .rm-box-overall-aura {
          animation: rm-box-overall-aura 0.56s linear infinite;
        }
      `}</style>

      <div
        className="flex flex-col justify-between relative overflow-hidden bg-black px-6 sm:px-10 py-5 sm:py-7"
        style={{
          width: `${100 / scale}vw`,
          height: `${100 / scale}vh`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {isBoxAlert && (
          <div
            className="pointer-events-none absolute inset-0 animate-pulse"
            style={{
              background:
                'radial-gradient(ellipse 80% 60% at 50% 50%, rgba(220, 38, 38, 0.36), transparent 72%)',
            }}
          />
        )}

        {!isBoxAlert && isOverallBestFxActive && (
          <>
            <div className="pointer-events-none absolute inset-0 rm-box-overall-aura" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-[1] overflow-hidden">
              <img
                src="/ritter-schwert.svg"
                alt="Schnellste Runde Ritter"
                className="h-[95%] max-h-[98vh] w-auto object-contain opacity-68"
                style={{
                  filter:
                    'drop-shadow(0 0 28px rgba(70, 228, 239, 0.65)) drop-shadow(0 0 18px rgba(34, 197, 94, 0.45))',
                }}
              />
            </div>
          </>
        )}

        {!isBoxAlert && !isOverallBestFxActive && (isGreenStart || isPBActive) && (
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              background:
                'radial-gradient(ellipse 75% 55% at 50% 50%, rgba(34, 197, 94, 0.28), transparent 72%)',
            }}
          />
        )}

        {/* OBERE REIHE */}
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
              className={`mt-0.5 sm:mt-1 font-mono font-black tabular-nums leading-[0.9] ${
                activePassing?.pos === 1 ? 'text-amber-400' : 'text-white'
              }`}
              style={{ fontSize: 'clamp(5.2rem, min(11vw, 16vh), 10.5rem)' }}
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

        {/* MITTE: BOX (rot blinkend bei Ampel Rot) | START (gruen bei Ampel Gruen) | Rundenzeit */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center min-h-0">
          {isBoxAlert ? (
            <div
              className="font-sans font-black uppercase leading-[0.82] tracking-wider text-center rm-box-red-blink"
              style={{ fontSize: 'clamp(9.5rem, min(36vw, 48vh), 40rem)' }}
            >
              BOX
            </div>
          ) : isGreenStart ? (
            <div
              key={`start-${startSignalNonce}`}
              className="font-sans font-black uppercase leading-[0.84] tracking-wider text-center rm-box-start-pulse text-emerald-400"
              style={{ fontSize: 'clamp(8.5rem, min(30vw, 46vh), 34rem)' }}
            >
              START
            </div>
          ) : activePassing ? (
            <div
              key={activePassing.nonce}
              className={`font-sans font-black tabular-nums leading-[0.84] tracking-tight text-center ${
                isOverallBestFxActive
                  ? 'rm-box-overall-blink'
                  : isPBActive
                  ? 'rm-box-pb-pulse text-emerald-400'
                  : isFreshPass
                  ? 'rm-box-pass-flash text-white'
                  : 'text-white'
              }`}
              style={{
                fontSize:
                  decimals === 2
                    ? 'clamp(8.5rem, min(33vw, 46vh), 38rem)'
                    : 'clamp(6.8rem, min(27vw, 42vh), 32rem)',
              }}
            >
              {formatBoxLap(activePassing.lapSec, decimals)}
            </div>
          ) : (
            <div className="text-center space-y-3">
              <div
                className="font-sans font-black tabular-nums leading-[0.85] text-neutral-700"
                style={{ fontSize: 'clamp(8rem, min(29vw, 42vh), 33rem)' }}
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
                    ? 'Ampel-Modus aktiv – warte auf Rennstart in KaRaS...'
                    : 'Suche KaRaS-Bridge (Port 8080)...'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* UNTERE REIHE: Ampel-Status / Laufzeit | Bestzeit | Diff */}
        <div className="relative z-10 grid grid-cols-3 items-end text-center shrink-0">
          <div>
            <div
              className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide ${
                isBoxAlert
                  ? 'text-red-400'
                  : isGreenStart
                  ? 'text-emerald-400'
                  : 'text-neutral-300'
              }`}
            >
              {isBoxAlert ? 'Ampel' : 'Laufzeit'}
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-5xl sm:text-6xl lg:text-7xl leading-none ${
                isBoxAlert
                  ? 'text-red-500 animate-pulse'
                  : isGreenStart
                  ? 'text-emerald-400'
                  : 'text-white'
              }`}
            >
              {isBoxAlert
                ? 'STOPP'
                : raceStartedAtMs
                ? formatElapsedClock(elapsedMs)
                : '--:--'}
            </div>
          </div>

          <div>
            <div
              className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide ${
                isOverallBestFxActive
                  ? 'text-fuchsia-400'
                  : isPBActive
                  ? 'text-emerald-400'
                  : 'text-neutral-300'
              }`}
            >
              Bestzeit
            </div>
            <div
              className={`mt-1 sm:mt-2 font-mono font-black tabular-nums text-5xl sm:text-6xl lg:text-7xl leading-none ${
                isOverallBestFxActive
                  ? 'rm-box-overall-blink'
                  : isPBActive
                  ? 'rm-box-pb-sub-pulse text-emerald-400'
                  : 'text-white'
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

      {/* SCHWEBENDE STEUERLEISTE */}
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
          <span
            className={`px-2.5 py-1.5 rounded-xl font-black border flex items-center gap-1.5 ${
              bridgeOnline
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/50 text-amber-300'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Ampel-Modus {bridgeOnline ? 'Live' : 'Offline'}
          </span>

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
            onClick={() =>
              setManualPreview((p) => (p === 'start' ? 'none' : 'start'))
            }
            className={`px-2.5 py-1.5 rounded-xl border font-black flex items-center gap-1 ${
              manualPreview === 'start'
                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950'
            }`}
            title="Gruenes START sofort testen"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Test START
          </button>

          <button
            type="button"
            onClick={() =>
              setManualPreview((p) => (p === 'box' ? 'none' : 'box'))
            }
            className={`px-2.5 py-1.5 rounded-xl border font-black flex items-center gap-1 ${
              manualPreview === 'box'
                ? 'bg-red-600 border-red-400 text-white'
                : 'bg-red-500/20 border-red-500/50 text-red-300 hover:bg-red-600 hover:text-white'
            }`}
            title="Rot blinkendes BOX sofort testen"
          >
            <Flag className="w-3.5 h-3.5" />
            Test BOX
          </button>

          <button
            type="button"
            onClick={() => {
              setKnightBestLapEnabled((prev) => {
                const next = !prev;
                try {
                  window.localStorage.setItem(BOX_KNIGHT_FX_STORAGE_KEY, next ? '1' : '0');
                } catch {
                  // ignore
                }
                return next;
              });
            }}
            className={`px-2.5 py-1.5 rounded-xl border font-black flex items-center gap-1 transition ${
              knightBestLapEnabled
                ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200 hover:bg-fuchsia-500 hover:text-slate-950'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Ritter-Hintergrund & schnelles Grün/Violett-Blinken bei schnellster Runde im Lauf ein-/ausschalten"
          >
            <Shield className="w-3.5 h-3.5" />
            Ritter: {knightBestLapEnabled ? 'AN' : 'AUS'}
          </button>

          <button
            type="button"
            onClick={triggerTestOverallBest}
            className="px-2.5 py-1.5 rounded-xl bg-fuchsia-500/20 border border-fuchsia-500/55 text-fuchsia-300 hover:bg-fuchsia-500 hover:text-slate-950 font-black flex items-center gap-1"
            title="Schnellste Runde im Lauf (Ritter + Grün/Violett-Blinken) sofort testen"
          >
            <Shield className="w-3.5 h-3.5" />
            Test Bestzeit
          </button>

          <button
            type="button"
            onClick={triggerTestPB}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 font-black flex items-center gap-1"
            title="Persönliche Bestzeit (Grün) sofort testen"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Test PB
          </button>

          <button
            type="button"
            onClick={() => {
              setManualPreview('none');
              setActivePassing(null);
              setAmpelPhase('idle');
              setRaceStartedAtMs(null);
              setRaceStoppedAtMs(null);
            }}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            title="Anzeige auf Bereit zuruecksetzen"
          >
            <RotateCcw className="w-3.5 h-3.5" />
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
