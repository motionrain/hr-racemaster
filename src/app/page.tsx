// src/app/page.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Driver,
  EventMode,
  EventSlotId,
  EventWorkspaceState,
  FinalSplitMode,
  FleetType,
  KartAssignmentMode,
  KartItem,
  MainTab,
  PrintViewMode,
  RaceTeam,
  SessionCard,
  TeamSwapLogEntry,
  UiExperienceMode,
} from '../types/kart';
import {
  INITIAL_COMBINED_FLEET,
  DEFAULT_TEAMS,
  teamsToDrivers,
  ensureCompleteFleet,
  applyFleetPreset,
  buildBalancedGroups,
  getQualiTurnCount,
  generateQualiSessionCards,
  applyGroupKartPoolToCards,
  calculateOverallQualiStandings,
  buildFinalCardsFromStandings,
} from '../lib/raceLogic';
import { useKarasBridge } from '../hooks/useKarasBridge';
import Header, { HeaderEventSummary } from '../components/Header';
import StepSetup from '../components/StepSetup';
import StepRotationBoard from '../components/StepRotationBoard';
import StepLiveCards from '../components/StepLiveCards';
import StepFinals from '../components/StepFinals';
import StepPrintA4 from '../components/StepPrintA4';
import QrCodeModal from '../components/QrCodeModal';
import HelpUpdateModal from '../components/HelpUpdateModal';
import BackupModal, { RaceBackupData } from '../components/BackupModal';
import TransponderInspectorModal from '../components/TransponderInspectorModal';

const AUTOSAVE_STORAGE_KEY_V2 = 'hr_racemaster_autosave_v2';
const AUTOSAVE_STORAGE_KEY_V1 = 'hr_racemaster_autosave_v1';
const LOGO_STORAGE_KEY = 'hr_racemaster_custom_logo_v2';
const UI_MODE_STORAGE_KEY = 'hr_racemaster_ui_mode_v1';
const SHOW_KARAS_NAMES_STORAGE_KEY = 'hr_racemaster_show_karas_names_v1';

const DEFAULT_DRIVERS_EVENT1 = [
  'Testfahrer Hans 1',
  'Testfahrer Hans 2',
  'Testfahrer Hans 3',
  'Testfahrer Hans 4',
  'Testfahrer Hans 5',
  'Testfahrer Hans 6',
  'Testfahrer Hans 7',
  'Testfahrer Hans 8',
  'Testfahrer Hans 9',
  'Testfahrer Hans 10',
].join('\n');

function createDefaultWorkspace(slot: EventSlotId): EventWorkspaceState {
  return {
    eventName: slot === 'event1' ? 'HR-RaceMaster Event' : 'Gruppe 2 / Parallel-Event',
    eventMode: 'rolling',
    hasWarmup: false,
    gpQualiCount: 2,
    teamDurationMin: 30,
    requiredSwaps: 2,
    teams: DEFAULT_TEAMS.map((t) => ({
      ...t,
      drivers: [...t.drivers],
      swapHistory: [],
    })),
    maxTrackKarts: 6,
    fleetType: 'adult',
    karts: INITIAL_COMBINED_FLEET.map((k) => ({ ...k })),
    rawDriversText: slot === 'event1' ? DEFAULT_DRIVERS_EVENT1 : '',
    customGroupKarts: {},
    manualDriverKarts: {},
    manualDriverGroups: {},
    kartAssignmentMode: 'manual',
    finalSplitMode: 'balanced',
    sessionCards: [],
    activeCardIndex: 0,
    finalCards: [],
    activeFinalIndex: 0,
    activeTab: 'setup',
    printMode: 'quali_total',
  };
}

function parseDrivers(rawText: string): Driver[] {
  return rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((name, idx) => ({ id: idx + 1, name }));
}

function getSlotSummary(slotId: EventSlotId, ws: EventWorkspaceState): HeaderEventSummary {
  const driversCount = ws.eventMode === 'team' ? (ws.teams || []).length : parseDrivers(ws.rawDriversText).length;
  const activeKartsCount = ws.karts.filter((k) => k.active).length;
  const targetCard =
    ws.activeTab === 'finals'
      ? ws.finalCards[ws.activeFinalIndex]
      : ws.sessionCards[ws.activeCardIndex];

  return {
    slotId,
    eventName: ws.eventName || (slotId === 'event1' ? 'Event 1' : 'Event 2'),
    driversCount,
    activeKartsCount,
    currentSessionTitle: targetCard?.title || 'Setup',
    karasState: targetCard?.karasState || 'waiting',
  };
}

export default function HRRaceMasterPage() {
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [uiMode, setUiMode] = useState<UiExperienceMode>('easy');
  const [showKarasNames, setShowKarasNames] = useState<boolean>(true);
  const [qrModalOpen, setQrModalOpen] = useState<boolean>(false);
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false);
  const [backupModalOpen, setBackupModalOpen] = useState<boolean>(false);
  const [transponderModalOpen, setTransponderModalOpen] = useState<boolean>(false);
  const [autoCheckUpdate, setAutoCheckUpdate] = useState<boolean>(false);
  const [customLogo, setCustomLogo] = useState<string>('');
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>('');

  // Dual-Event-Verwaltung: 2 vollständig getrennte Events + unabhängige Bahn-Zuordnung
  const [events, setEvents] = useState<Record<EventSlotId, EventWorkspaceState>>(() => ({
    event1: createDefaultWorkspace('event1'),
    event2: createDefaultWorkspace('event2'),
  }));
  const [activeSlot, setActiveSlot] = useState<EventSlotId>('event1');
  const [event2Enabled, setEvent2Enabled] = useState<boolean>(false);
  const [trackSlot, setTrackSlot] = useState<EventSlotId>('event1');

  const [mobileUrls, setMobileUrls] = useState<Record<EventSlotId, string>>({
    event1: 'http://localhost:3000/mobile?s=1',
    event2: 'http://localhost:3000/mobile?s=2',
  });
  const [mainUrl, setMainUrl] = useState<string>('http://localhost:3000');

  const lastServerUpdatedAt = useRef<Record<EventSlotId, number>>({ event1: 0, event2: 0 });
  const isTypingLocally = useRef<Record<EventSlotId, boolean>>({ event1: false, event2: false });
  const isHydratedRef = useRef<boolean>(false);

  const current = events[activeSlot];
  const trackedEvent = events[trackSlot];

  const updateSlot = useCallback(
    (slot: EventSlotId, updater: (prev: EventWorkspaceState) => EventWorkspaceState) => {
      setEvents((prev) => ({
        ...prev,
        [slot]: updater(prev[slot]),
      }));
    },
    []
  );

  const updateCurrent = useCallback(
    (updater: (prev: EventWorkspaceState) => EventWorkspaceState) => {
      updateSlot(activeSlot, updater);
    },
    [activeSlot, updateSlot]
  );

  const handleSetUiMode = useCallback((mode: UiExperienceMode) => {
    setUiMode(mode);
    try {
      window.localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleShowKarasNames = useCallback(() => {
    setShowKarasNames((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SHOW_KARAS_NAMES_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleChangeCustomLogo = useCallback((dataUrl: string) => {
    setCustomLogo(dataUrl);
    try {
      if (dataUrl) {
        window.localStorage.setItem(LOGO_STORAGE_KEY, dataUrl);
      } else {
        window.localStorage.removeItem(LOGO_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_logo', customLogo: dataUrl }),
    }).catch(() => {});
  }, []);

  const syncDriversToServer = useCallback((slot: EventSlotId, rawText: string, evName: string) => {
    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'set_drivers',
        slot,
        drivers: lines,
        eventName: evName,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.updatedAt) lastServerUpdatedAt.current[slot] = data.updatedAt;
      })
      .catch(() => {});
  }, []);

  const applyRestoredBackup = useCallback(
    (b: RaceBackupData) => {
      if (typeof b.customLogo === 'string' && b.customLogo) {
        setCustomLogo(b.customLogo);
      }

      // v2.0 Dual-Event-Backup komplett wiederherstellen
      if (b.dualEvents?.event1 && b.dualEvents?.event2) {
        const e1: EventWorkspaceState = {
          ...createDefaultWorkspace('event1'),
          ...b.dualEvents.event1,
          karts: ensureCompleteFleet(b.dualEvents.event1.karts),
          manualDriverKarts: b.dualEvents.event1.manualDriverKarts || {},
          manualDriverGroups: b.dualEvents.event1.manualDriverGroups || {},
          kartAssignmentMode: b.dualEvents.event1.kartAssignmentMode || 'manual',
          finalSplitMode: b.dualEvents.event1.finalSplitMode || 'balanced',
          teams:
            Array.isArray(b.dualEvents.event1.teams) && b.dualEvents.event1.teams.length > 0
              ? b.dualEvents.event1.teams
              : DEFAULT_TEAMS.map((t) => ({ ...t, drivers: [...t.drivers], swapHistory: [] })),
          requiredSwaps:
            typeof b.dualEvents.event1.requiredSwaps === 'number'
              ? b.dualEvents.event1.requiredSwaps
              : 2,
          teamDurationMin:
            typeof b.dualEvents.event1.teamDurationMin === 'number'
              ? b.dualEvents.event1.teamDurationMin
              : 30,
        };
        const e2: EventWorkspaceState = {
          ...createDefaultWorkspace('event2'),
          ...b.dualEvents.event2,
          karts: ensureCompleteFleet(b.dualEvents.event2.karts),
          manualDriverKarts: b.dualEvents.event2.manualDriverKarts || {},
          manualDriverGroups: b.dualEvents.event2.manualDriverGroups || {},
          kartAssignmentMode: b.dualEvents.event2.kartAssignmentMode || 'manual',
          finalSplitMode: b.dualEvents.event2.finalSplitMode || 'balanced',
          teams:
            Array.isArray(b.dualEvents.event2.teams) && b.dualEvents.event2.teams.length > 0
              ? b.dualEvents.event2.teams
              : DEFAULT_TEAMS.map((t) => ({ ...t, drivers: [...t.drivers], swapHistory: [] })),
          requiredSwaps:
            typeof b.dualEvents.event2.requiredSwaps === 'number'
              ? b.dualEvents.event2.requiredSwaps
              : 2,
          teamDurationMin:
            typeof b.dualEvents.event2.teamDurationMin === 'number'
              ? b.dualEvents.event2.teamDurationMin
              : 30,
        };
        setEvents({ event1: e1, event2: e2 });
        setActiveSlot(b.dualEvents.activeSlot || 'event1');
        setEvent2Enabled(Boolean(b.dualEvents.event2Enabled));
        setTrackSlot(b.dualEvents.trackSlot || 'event1');
        syncDriversToServer('event1', e1.rawDriversText, e1.eventName);
        if (e2.rawDriversText.trim()) {
          syncDriversToServer('event2', e2.rawDriversText, e2.eventName);
        }
        return;
      }

      // Abwärtskompatibel: Altes v1.6/v1.7 Einzel-Backup sauber in den aktiven Slot laden
      updateCurrent((prev) => ({
        ...prev,
        eventName: b.eventName || prev.eventName,
        eventMode: b.eventMode || prev.eventMode,
        hasWarmup: typeof b.hasWarmup === 'boolean' ? b.hasWarmup : prev.hasWarmup,
        gpQualiCount: typeof b.gpQualiCount === 'number' ? b.gpQualiCount : prev.gpQualiCount,
        maxTrackKarts: typeof b.maxTrackKarts === 'number' ? b.maxTrackKarts : prev.maxTrackKarts,
        fleetType: b.fleetType || prev.fleetType,
        karts: Array.isArray(b.karts) && b.karts.length > 0 ? ensureCompleteFleet(b.karts) : prev.karts,
        rawDriversText: typeof b.rawDriversText === 'string' ? b.rawDriversText : prev.rawDriversText,
        customGroupKarts: b.customGroupKarts && typeof b.customGroupKarts === 'object' ? b.customGroupKarts : prev.customGroupKarts,
        manualDriverKarts: b.manualDriverKarts && typeof b.manualDriverKarts === 'object' ? b.manualDriverKarts : {},
        sessionCards: Array.isArray(b.sessionCards) ? b.sessionCards : prev.sessionCards,
        activeCardIndex: typeof b.activeCardIndex === 'number' ? b.activeCardIndex : 0,
        finalCards: Array.isArray(b.finalCards) ? b.finalCards : [],
        activeFinalIndex: typeof b.activeFinalIndex === 'number' ? b.activeFinalIndex : 0,
      }));
      if (typeof b.rawDriversText === 'string') {
        syncDriversToServer(activeSlot, b.rawDriversText, b.eventName || current.eventName);
      }
    },
    [activeSlot, current.eventName, syncDriversToServer, updateCurrent]
  );

  // Initiales Laden aus localStorage (v2 -> v1 Fallback) oder Server-Autosave
  useEffect(() => {
    let restored = false;
    try {
      const savedLogo = window.localStorage.getItem(LOGO_STORAGE_KEY);
      if (savedLogo) setCustomLogo(savedLogo);

      const savedUiMode = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
      if (savedUiMode === 'easy' || savedUiMode === 'pro') {
        setUiMode(savedUiMode);
      }

      const savedKarasNames = window.localStorage.getItem(SHOW_KARAS_NAMES_STORAGE_KEY);
      if (savedKarasNames === '0') setShowKarasNames(false);
      if (savedKarasNames === '1') setShowKarasNames(true);

      const localV2 = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY_V2);
      if (localV2) {
        const parsed = JSON.parse(localV2) as RaceBackupData;
        if (parsed?.dualEvents?.event1) {
          applyRestoredBackup(parsed);
          restored = true;
        }
      } else {
        const localV1 = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY_V1);
        if (localV1) {
          const parsed = JSON.parse(localV1) as RaceBackupData;
          if (parsed && Array.isArray(parsed.sessionCards) && parsed.sessionCards.length > 0) {
            applyRestoredBackup(parsed);
            restored = true;
          }
        }
      }
    } catch {
      // ignore
    }

    if (!restored) {
      fetch('/api/backup', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          if (d?.autosave && (d.autosave.dualEvents || Array.isArray(d.autosave.sessionCards))) {
            applyRestoredBackup(d.autosave as RaceBackupData);
          }
        })
        .catch(() => {})
        .finally(() => {
          isHydratedRef.current = true;
        });
    } else {
      isHydratedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Backup-Payload enthält sowohl den aktuellen Slot (v1-kompatibel) als auch beide Events (v2.0)
  const currentBackupPayload: RaceBackupData = useMemo(
    () => ({
      version: '2.0.0',
      eventName: current.eventName,
      customLogo,
      eventMode: current.eventMode,
      hasWarmup: current.hasWarmup,
      gpQualiCount: current.gpQualiCount,
      maxTrackKarts: current.maxTrackKarts,
      fleetType: current.fleetType,
      karts: current.karts,
      rawDriversText: current.rawDriversText,
      customGroupKarts: current.customGroupKarts,
      manualDriverKarts: current.manualDriverKarts,
      sessionCards: current.sessionCards,
      activeCardIndex: current.activeCardIndex,
      finalCards: current.finalCards,
      activeFinalIndex: current.activeFinalIndex,
      dualEvents: {
        event1: events.event1,
        event2: events.event2,
        activeSlot,
        event2Enabled,
        trackSlot,
      },
    }),
    [current, customLogo, events, activeSlot, event2Enabled, trackSlot]
  );

  // Auto-Save beider Events
  useEffect(() => {
    if (!isHydratedRef.current) return;
    if (events.event1.sessionCards.length === 0 && events.event2.sessionCards.length === 0) return;

    const timeStr = new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    try {
      window.localStorage.setItem(
        AUTOSAVE_STORAGE_KEY_V2,
        JSON.stringify(currentBackupPayload)
      );
      setLastAutoSaveTime(timeStr);
    } catch {
      // ignore
    }

    const timer = setTimeout(() => {
      fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'autosave',
          backup: currentBackupPayload,
        }),
      }).catch(() => {});
    }, 1200);

    return () => clearTimeout(timer);
  }, [currentBackupPayload, events.event1.sessionCards.length, events.event2.sessionCards.length]);

  // Smartphone Check-In Live-Sync für BEIDE Event-Slots
  useEffect(() => {
    const pollBothSlots = async () => {
      try {
        const res = await fetch('/api/event?slot=event1', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data.lanIp) {
          setMobileUrls({
            event1: `http://${data.lanIp}:3000/mobile?s=1`,
            event2: `http://${data.lanIp}:3000/mobile?s=2`,
          });
        }
        if (data.mainUrl) setMainUrl(data.mainUrl);
        if (typeof data.customLogo === 'string' && data.customLogo && !customLogo) {
          setCustomLogo(data.customLogo);
        }

        (['event1', 'event2'] as EventSlotId[]).forEach((sId) => {
          const sData = data.slots?.[sId];
          if (!sData || isTypingLocally.current[sId]) return;
          if (
            typeof sData.updatedAt === 'number' &&
            sData.updatedAt > lastServerUpdatedAt.current[sId] &&
            Array.isArray(sData.drivers)
          ) {
            if (lastServerUpdatedAt.current[sId] > 0) {
              const joined = sData.drivers.join('\n');
              updateSlot(sId, (prev) => ({
                ...prev,
                rawDriversText: joined,
                eventName: sData.eventName || prev.eventName,
              }));
              if (sId === 'event2' && sData.drivers.length > 0) {
                setEvent2Enabled(true);
              }
            }
            lastServerUpdatedAt.current[sId] = sData.updatedAt;
          }
        });
      } catch {
        // ignore
      }
    };

    pollBothSlots();
    const interval = setInterval(pollBothSlots, 1500);
    return () => clearInterval(interval);
  }, [customLogo, updateSlot]);

  // Abgeleitete Werte für den AKTUELL ANGEZEIGTEN Slot
  const activeKarts = useMemo(() => current.karts.filter((k) => k.active), [current.karts]);
  const currentTeams = useMemo(
    () => (Array.isArray(current.teams) ? current.teams : DEFAULT_TEAMS),
    [current.teams]
  );
  const drivers = useMemo(
    () =>
      current.eventMode === 'team'
        ? teamsToDrivers(currentTeams)
        : parseDrivers(current.rawDriversText),
    [current.eventMode, currentTeams, current.rawDriversText]
  );

  const kartAssignmentMode: KartAssignmentMode = current.kartAssignmentMode ?? 'manual';
  const finalSplitMode: FinalSplitMode = current.finalSplitMode ?? 'balanced';
  const manualDriverGroups = useMemo(
    () => current.manualDriverGroups || {},
    [current.manualDriverGroups]
  );

  const groups = useMemo(
    () =>
      buildBalancedGroups(
        drivers,
        current.maxTrackKarts,
        activeKarts,
        current.customGroupKarts,
        current.manualDriverKarts,
        kartAssignmentMode,
        manualDriverGroups
      ),
    [
      drivers,
      current.maxTrackKarts,
      activeKarts,
      current.customGroupKarts,
      current.manualDriverKarts,
      kartAssignmentMode,
      manualDriverGroups,
    ]
  );

  const qualiTurns = useMemo(
    () => getQualiTurnCount(current.eventMode, current.gpQualiCount, groups),
    [current.eventMode, current.gpQualiCount, groups]
  );

  // Karten für den aktiven Slot synchron halten (inkl. sicherem activeCardIndex-Clamping)
  useEffect(() => {
    if (groups.length > 0 && activeKarts.length > 0) {
      updateCurrent((prev) => {
        const nextCards = generateQualiSessionCards(
          groups,
          activeKarts,
          prev.eventMode,
          prev.hasWarmup,
          qualiTurns,
          prev.sessionCards,
          prev.manualDriverKarts,
          prev.teams || DEFAULT_TEAMS,
          prev.requiredSwaps ?? 2,
          prev.teamDurationMin ?? 30,
          prev.kartAssignmentMode ?? 'manual'
        );
        const safeIdx =
          nextCards.length > 0
            ? Math.min(Math.max(0, prev.activeCardIndex), nextCards.length - 1)
            : 0;
        return {
          ...prev,
          sessionCards: nextCards,
          activeCardIndex: safeIdx,
        };
      });
    } else if (drivers.length === 0 && current.sessionCards.length > 0) {
      updateCurrent((prev) => ({ ...prev, sessionCards: [], finalCards: [], activeCardIndex: 0 }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeSlot,
    groups,
    activeKarts,
    current.eventMode,
    current.hasWarmup,
    qualiTurns,
    current.manualDriverKarts,
    kartAssignmentMode,
    current.teams,
    current.requiredSwaps,
    current.teamDurationMin,
  ]);

  const standings = useMemo(
    () =>
      calculateOverallQualiStandings(
        groups,
        current.sessionCards,
        qualiTurns,
        current.eventMode,
        current.maxTrackKarts,
        activeKarts.length,
        finalSplitMode
      ),
    [
      groups,
      current.sessionCards,
      qualiTurns,
      current.eventMode,
      current.maxTrackKarts,
      activeKarts.length,
      finalSplitMode,
    ]
  );

  useEffect(() => {
    if (
      (current.activeTab === 'finals' || current.activeTab === 'print') &&
      standings.length > 0 &&
      current.finalCards.length === 0
    ) {
      const generatedFinals = buildFinalCardsFromStandings(
        standings,
        current.maxTrackKarts,
        activeKarts,
        [],
        groups,
        current.manualDriverKarts,
        current.eventMode,
        currentTeams,
        current.requiredSwaps ?? 2,
        finalSplitMode
      );
      updateCurrent((prev) => ({
        ...prev,
        finalCards: generatedFinals,
        activeFinalIndex: 0,
      }));
    }
  }, [
    current.activeTab,
    standings,
    current.maxTrackKarts,
    activeKarts,
    current.finalCards.length,
    groups,
    current.manualDriverKarts,
    current.eventMode,
    currentTeams,
    current.requiredSwaps,
    finalSplitMode,
    updateCurrent,
  ]);

  // Handler für aktuellen Slot
  const handleLocalDriversChange = (newText: string) => {
    const slot = activeSlot;
    isTypingLocally.current[slot] = true;
    updateSlot(slot, (prev) => ({ ...prev, rawDriversText: newText }));
    syncDriversToServer(slot, newText, events[slot].eventName);
    setTimeout(() => {
      isTypingLocally.current[slot] = false;
    }, 600);
  };

  const handleLocalEventNameChange = (newName: string) => {
    const slot = activeSlot;
    updateSlot(slot, (prev) => ({ ...prev, eventName: newName }));
    fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_event_name', slot, eventName: newName }),
    }).catch(() => {});
  };

  // Hilfsfunktion: Bereinigt deaktivierte Karts sofort aus manuellen Zuweisungen & Gruppen-Pools (Bug #2 Fix)
  const pruneInactiveKarts = (
    nextKarts: KartItem[],
    manualMap: Record<number, string>,
    groupPools: Record<string, string[]>
  ) => {
    const activeSet = new Set(nextKarts.filter((k) => k.active).map((k) => k.name));
    const cleanedManual: Record<number, string> = {};
    Object.entries(manualMap).forEach(([k, v]) => {
      if (activeSet.has(v)) cleanedManual[Number(k)] = v;
    });
    const cleanedPools: Record<string, string[]> = {};
    Object.entries(groupPools).forEach(([gName, arr]) => {
      const filtered = arr.filter((kn) => activeSet.has(kn));
      if (filtered.length > 0) cleanedPools[gName] = filtered;
    });
    return { cleanedManual, cleanedPools };
  };

  // Fahrer an Zeilenindex sauber loeschen OHNE ID-Versatz bei manualDriverKarts (Bug #5 Fix)
  const handleRemoveDriverAtIndex = useCallback(
    (idxToRemove: number) => {
      const slot = activeSlot;
      const ws = events[slot];
      const currentLines = ws.rawDriversText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (idxToRemove < 0 || idxToRemove >= currentLines.length) return;

      const nextLines = currentLines.filter((_, i) => i !== idxToRemove);
      const nextRaw = nextLines.join('\n');
      const removedId = idxToRemove + 1;

      isTypingLocally.current[slot] = true;
      updateSlot(slot, (prev) => {
        const remappedManual: Record<number, string> = {};
        Object.entries(prev.manualDriverKarts || {}).forEach(([rawId, kartName]) => {
          const numId = Number(rawId);
          if (numId < removedId) {
            remappedManual[numId] = kartName;
          } else if (numId > removedId) {
            remappedManual[numId - 1] = kartName;
          }
        });
        const remappedGroups: Record<number, number> = {};
        Object.entries(prev.manualDriverGroups || {}).forEach(([rawId, grpIdx]) => {
          const numId = Number(rawId);
          if (numId < removedId) {
            remappedGroups[numId] = grpIdx;
          } else if (numId > removedId) {
            remappedGroups[numId - 1] = grpIdx;
          }
        });
        return {
          ...prev,
          rawDriversText: nextRaw,
          manualDriverKarts: remappedManual,
          manualDriverGroups: remappedGroups,
        };
      });
      syncDriversToServer(slot, nextRaw, ws.eventName);
      setTimeout(() => {
        isTypingLocally.current[slot] = false;
      }, 600);
    },
    [activeSlot, events, syncDriversToServer, updateSlot]
  );

  const handleFleetChange = (type: FleetType) => {
    updateCurrent((prev) => {
      const nextKarts = applyFleetPreset(prev.karts, type);
      const { cleanedManual } = pruneInactiveKarts(nextKarts, prev.manualDriverKarts, {});
      return {
        ...prev,
        fleetType: type,
        karts: nextKarts,
        customGroupKarts: {},
        manualDriverKarts: cleanedManual,
      };
    });
  };

  const handleToggleJuniorFleetAddon = () => {
    updateCurrent((prev) => {
      const base = ensureCompleteFleet(prev.karts);
      const anyJuniorActive = base.some(
        (k) => (k.category === 'junior' || k.name.startsWith('Kids')) && k.active
      );
      const nextKarts = base.map((k) => {
        const isJunior = k.category === 'junior' || k.name.startsWith('Kids');
        return isJunior ? { ...k, active: !anyJuniorActive } : k;
      });
      const { cleanedManual, cleanedPools } = pruneInactiveKarts(
        nextKarts,
        prev.manualDriverKarts,
        prev.customGroupKarts
      );
      return {
        ...prev,
        fleetType: 'combined',
        karts: nextKarts,
        manualDriverKarts: cleanedManual,
        customGroupKarts: cleanedPools,
      };
    });
  };

  const handleToggleKart = (id: number) => {
    updateCurrent((prev) => {
      const nextKarts = prev.karts.map((k) =>
        k.id === id ? { ...k, active: !k.active } : k
      );
      const { cleanedManual, cleanedPools } = pruneInactiveKarts(
        nextKarts,
        prev.manualDriverKarts,
        prev.customGroupKarts
      );
      return {
        ...prev,
        karts: nextKarts,
        manualDriverKarts: cleanedManual,
        customGroupKarts: cleanedPools,
      };
    });
  };

  const handleSetKartAssignmentMode = useCallback(
    (mode: KartAssignmentMode) => {
      updateCurrent((prev) => ({
        ...prev,
        kartAssignmentMode: mode,
      }));
    },
    [updateCurrent]
  );

  // KART -> FAHRER ZUWEISEN in Schritt 1 & Matrix: Kart-Nummer bleibt STABIL an ihrem Platz! (Bug #1 Fix)
  const handleAssignDriverToKartSlot = useCallback(
    (groupName: string, kartName: string, driverId: number | null) => {
      const grp = groups.find((g) => g.name === groupName);
      if (!grp || !kartName) return;
      const groupDriverIds = new Set(grp.drivers.map((d) => d.id));

      updateCurrent((prev) => {
        const nextManual: Record<number, string> = { ...prev.manualDriverKarts };

        // Falls Modus bisher auf 'auto' stand, zuerst aktuelle Slot-Belegung dieser Gruppe einfrieren,
        // damit sich beim manuellen Tausch kein anderer Fahrer unerwartet verschiebt
        if ((prev.kartAssignmentMode ?? 'manual') === 'auto' && grp.kartSlots) {
          grp.kartSlots.forEach((slot) => {
            if (slot.driverId !== null && !nextManual[slot.driverId]) {
              nextManual[slot.driverId] = slot.kartName;
            }
          });
        }

        // Bisherigen Fahrer in diesem Ziel-Kart suchen (nur innerhalb dieser Gruppe)
        let prevDriverInTargetKart: number | null = null;
        for (const d of grp.drivers) {
          if (nextManual[d.id] === kartName) {
            prevDriverInTargetKart = d.id;
            break;
          }
        }

        if (driverId === null) {
          // Kart-Slot leeren (Fahrer rausnehmen, Kart bleibt fest an seinem Platz!)
          if (prevDriverInTargetKart !== null) {
            delete nextManual[prevDriverInTargetKart];
          }
          return {
            ...prev,
            kartAssignmentMode: 'manual',
            manualDriverKarts: nextManual,
          };
        }

        if (!groupDriverIds.has(driverId)) {
          nextManual[driverId] = kartName;
          return {
            ...prev,
            manualDriverKarts: nextManual,
          };
        }

        const prevKartOfChosenDriver = nextManual[driverId];
        nextManual[driverId] = kartName;

        // Falls ein anderer Fahrer vorher in diesem Kart sass -> sauber auf das alte Kart tauschen oder freigeben
        if (prevDriverInTargetKart !== null && prevDriverInTargetKart !== driverId) {
          if (prevKartOfChosenDriver && prevKartOfChosenDriver !== kartName) {
            nextManual[prevDriverInTargetKart] = prevKartOfChosenDriver;
          } else {
            delete nextManual[prevDriverInTargetKart];
          }
        }

        return {
          ...prev,
          manualDriverKarts: nextManual,
        };
      });
    },
    [groups, updateCurrent]
  );

  // 1-Klick Automatische Zuweisung (Fahrer 1..N der Reihe nach auf die FESTEN Karts der Gruppe)
  const handleAutoAssignGroup = useCallback(
    (groupName: string) => {
      const grp = groups.find((g) => g.name === groupName);
      if (!grp) return;
      updateCurrent((prev) => {
        const nextManual: Record<number, string> = { ...prev.manualDriverKarts };
        grp.drivers.forEach((d, idx) => {
          const kn = grp.assignedKarts[idx];
          if (kn) nextManual[d.id] = kn;
        });
        return {
          ...prev,
          manualDriverKarts: nextManual,
        };
      });
    },
    [groups, updateCurrent]
  );

  // Fahrer zufaellig auf die FESTEN Karts der Gruppe auslosen (Kart-Nummern bleiben stabil!)
  const handleShuffleGroupDrivers = useCallback(
    (groupName: string) => {
      const grp = groups.find((g) => g.name === groupName);
      if (!grp) return;
      const shuffledDrivers = [...grp.drivers].sort(() => Math.random() - 0.5);
      updateCurrent((prev) => {
        const nextManual: Record<number, string> = { ...prev.manualDriverKarts };
        shuffledDrivers.forEach((d, idx) => {
          const kn = grp.assignedKarts[idx];
          if (kn) nextManual[d.id] = kn;
        });
        return {
          ...prev,
          manualDriverKarts: nextManual,
        };
      });
    },
    [groups, updateCurrent]
  );

  // Alle Fahrer-Zuweisungen dieser Gruppe leeren (Karts bleiben fest stehen, Fahrer auf "-- waehlen --")
  const handleClearGroupAssignments = useCallback(
    (groupName: string) => {
      const grp = groups.find((g) => g.name === groupName);
      if (!grp) return;
      updateCurrent((prev) => {
        const nextManual: Record<number, string> = { ...prev.manualDriverKarts };
        grp.drivers.forEach((d) => {
          delete nextManual[d.id];
        });
        return {
          ...prev,
          kartAssignmentMode: 'manual',
          manualDriverKarts: nextManual,
        };
      });
    },
    [groups, updateCurrent]
  );

  const handleAddCustomKart = useCallback(
    (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return;
      updateCurrent((prev) => {
        const existing = prev.karts.find(
          (k) => k.name.toLowerCase() === clean.toLowerCase()
        );
        if (existing) {
          return {
            ...prev,
            karts: prev.karts.map((k) =>
              k.id === existing.id ? { ...k, active: true } : k
            ),
          };
        }
        const nextId =
          prev.karts.reduce((max, k) => Math.max(max, k.id), 200) + 1;
        return {
          ...prev,
          karts: [
            ...prev.karts,
            { id: nextId, name: clean, active: true, category: 'custom' },
          ],
        };
      });
    },
    [updateCurrent]
  );

  const handleRemoveCustomKart = useCallback(
    (id: number) => {
      updateCurrent((prev) => ({
        ...prev,
        karts: prev.karts.filter((k) => k.id !== id),
      }));
    },
    [updateCurrent]
  );

  // Manuelle Kart-Zuweisung direkt an einen einzelnen Fahrer (inkl. sauberem Tausch in derselben Gruppe)
  const handleAssignDriverKart = useCallback(
    (groupName: string, driverId: number, newKartName: string) => {
      const grp = groups.find((g) => g.name === groupName);
      updateCurrent((prev) => {
        const nextManual: Record<number, string> = { ...prev.manualDriverKarts };
        const prevKartOfDriver =
          grp && grp.drivers.findIndex((d) => d.id === driverId) >= 0
            ? grp.assignedKarts[grp.drivers.findIndex((d) => d.id === driverId)]
            : nextManual[driverId];

        if (grp) {
          const otherIdx = grp.assignedKarts.findIndex(
            (kn, idx) => kn === newKartName && grp.drivers[idx]?.id !== driverId
          );
          if (otherIdx >= 0 && prevKartOfDriver) {
            const otherDriver = grp.drivers[otherIdx];
            if (otherDriver) {
              nextManual[otherDriver.id] = prevKartOfDriver;
            }
          }
        }
        nextManual[driverId] = newKartName;

        // Sofort auch in wartende Session-Karten (Warmup & 1. Lauf bzw. alle GP-Läufe) spiegeln
        const updatedCards = prev.sessionCards.map((card) => {
          if (card.groupName !== groupName || card.karasState !== 'waiting') return card;
          if (prev.eventMode === 'rolling' && card.kind === 'quali' && card.turnIndex > 0) {
            return card;
          }
          const targetEntry = card.entries.find((e) => e.driverId === driverId);
          const otherEntry = card.entries.find(
            (e) => e.kartName === newKartName && e.driverId !== driverId
          );
          return {
            ...card,
            entries: card.entries.map((e) => {
              if (e.driverId === driverId) {
                return { ...e, kartName: newKartName, manualKart: true };
              }
              if (otherEntry && e.driverId === otherEntry.driverId && targetEntry) {
                return { ...e, kartName: targetEntry.kartName, manualKart: true };
              }
              return e;
            }),
          };
        });

        return {
          ...prev,
          manualDriverKarts: nextManual,
          sessionCards: updatedCards,
        };
      });
    },
    [groups, updateCurrent]
  );

  const handleClearDriverKart = useCallback(
    (driverId: number) => {
      updateCurrent((prev) => {
        const nextManual = { ...prev.manualDriverKarts };
        delete nextManual[driverId];
        return {
          ...prev,
          manualDriverKarts: nextManual,
          sessionCards: prev.sessionCards.map((c) =>
            c.karasState === 'waiting'
              ? {
                  ...c,
                  entries: c.entries.map((e) =>
                    e.driverId === driverId ? { ...e, manualKart: false } : e
                  ),
                }
              : c
          ),
        };
      });
    },
    [updateCurrent]
  );

  const handleClearAllManualDriverKarts = useCallback(() => {
    updateCurrent((prev) => ({
      ...prev,
      manualDriverKarts: {},
      sessionCards: prev.sessionCards.map((c) =>
        c.karasState === 'waiting'
          ? {
              ...c,
              entries: c.entries.map((e) => ({ ...e, manualKart: false })),
            }
          : c
      ),
    }));
  }, [updateCurrent]);

  const handleAssignGroupKartsForSlot = useCallback(
    (slot: EventSlotId, groupName: string, newKarts: string[]) => {
      const grp = slot === activeSlot ? groups.find((g) => g.name === groupName) : undefined;
      const grpDriverIds = new Set(grp ? grp.drivers.map((d) => d.id) : []);
      const allowedSet = new Set(newKarts);

      updateSlot(slot, (prev) => {
        // Nur Fahrer dieser Gruppe, deren Kart abgewählt wurde, wieder freigeben –
        // alle übrigen Zuweisungen bleiben 100 % unverändert!
        const nextManual: Record<number, string> = { ...prev.manualDriverKarts };
        if (grpDriverIds.size > 0) {
          grpDriverIds.forEach((dId) => {
            if (nextManual[dId] && !allowedSet.has(nextManual[dId])) {
              delete nextManual[dId];
            }
          });
        }

        return {
          ...prev,
          manualDriverKarts: nextManual,
          customGroupKarts: {
            ...prev.customGroupKarts,
            [groupName]: newKarts,
          },
          sessionCards: applyGroupKartPoolToCards(
            prev.sessionCards,
            groupName,
            newKarts,
            prev.eventMode
          ),
        };
      });
    },
    [activeSlot, groups, updateSlot]
  );

  const handleAssignGroupKartsCurrent = useCallback(
    (groupName: string, newKarts: string[]) => {
      handleAssignGroupKartsForSlot(activeSlot, groupName, newKarts);
    },
    [activeSlot, handleAssignGroupKartsForSlot]
  );

  const handleUpdateTeams = useCallback(
    (nextTeams: RaceTeam[]) => {
      updateCurrent((prev) => ({
        ...prev,
        teams: nextTeams,
      }));
    },
    [updateCurrent]
  );

  // Flexibles Umbenennen jederzeit (Setup, Gruppen-Matrix, Live-Rennen & Finale — inkl. Gastfahrer!)
  const handleRenameDriver = useCallback(
    (driverId: number, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      const slot = activeSlot;
      const ws = events[slot];

      if (ws.eventMode !== 'team') {
        const previewLines = ws.rawDriversText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (driverId >= 1 && driverId <= previewLines.length) {
          previewLines[driverId - 1] = clean;
          syncDriversToServer(slot, previewLines.join('\n'), ws.eventName);
        }
      }

      updateSlot(slot, (prev) => {
        let nextRawDrivers = prev.rawDriversText;
        let nextTeams = prev.teams;

        if (prev.eventMode === 'team') {
          nextTeams = (prev.teams || []).map((t) =>
            t.id === driverId ? { ...t, name: clean } : t
          );
        } else {
          const lines = prev.rawDriversText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          if (driverId >= 1 && driverId <= lines.length) {
            lines[driverId - 1] = clean;
            nextRawDrivers = lines.join('\n');
          }
        }

        const renameInCards = (cardsList: SessionCard[]): SessionCard[] =>
          cardsList.map((c) => ({
            ...c,
            entries: c.entries.map((e) =>
              e.driverId === driverId ? { ...e, driverName: clean } : e
            ),
          }));

        return {
          ...prev,
          rawDriversText: nextRawDrivers,
          teams: nextTeams,
          sessionCards: renameInCards(prev.sessionCards),
          finalCards: renameInCards(prev.finalCards),
        };
      });
    },
    [activeSlot, events, syncDriversToServer, updateSlot]
  );

  // Team-Rennen: Fahrerwechsel protokollieren (funktioniert im Live-Rennen UND im Finale!)
  const handleTeamSwap = useCallback(
    (cardId: string, driverId: number, targetDriverIdx?: number) => {
      updateCurrent((prev) => {
        const swapRes: {
          driverIdx?: number;
          swapCount?: number;
          history?: TeamSwapLogEntry[];
          isSessionCard?: boolean;
        } = {};

        const applySwapToList = (list: SessionCard[], isSession: boolean): SessionCard[] =>
          list.map((c) => {
            if (c.id !== cardId) return c;
            return {
              ...c,
              entries: c.entries.map((e) => {
                if (e.driverId !== driverId || !e.isTeam) return e;
                const roster =
                  e.teamDrivers && e.teamDrivers.length > 0
                    ? e.teamDrivers
                    : [e.driverName];
                const currIdx = Math.max(
                  0,
                  Math.min(roster.length - 1, e.activeTeamDriverIndex ?? 0)
                );
                const nextIdx =
                  typeof targetDriverIdx === 'number' && !isNaN(targetDriverIdx)
                    ? Math.max(0, Math.min(roster.length - 1, targetDriverIdx))
                    : (currIdx + 1) % roster.length;

                if (typeof targetDriverIdx === 'number' && nextIdx === currIdx) {
                  return e;
                }

                const nextCount = (e.swapCount ?? 0) + 1;
                const logItem: TeamSwapLogEntry = {
                  swapNumber: nextCount,
                  fromDriver: roster[currIdx] || e.driverName,
                  toDriver: roster[nextIdx] || e.driverName,
                  atLap: e.laps || 0,
                  timeStr: new Date().toLocaleTimeString('de-DE', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }),
                };
                const nextHist = [...(e.swapHistory || []), logItem];

                swapRes.driverIdx = nextIdx;
                swapRes.swapCount = nextCount;
                swapRes.history = nextHist;
                swapRes.isSessionCard = isSession;

                return {
                  ...e,
                  activeTeamDriverIndex: nextIdx,
                  activeTeamDriver: roster[nextIdx] || e.driverName,
                  swapCount: nextCount,
                  swapHistory: nextHist,
                };
              }),
            };
          });

        const nextSessionCards = applySwapToList(prev.sessionCards, true);
        const nextFinalCards = applySwapToList(prev.finalCards, false);

        const nextTeams =
          typeof swapRes.driverIdx === 'number' &&
          typeof swapRes.swapCount === 'number' &&
          prev.teams
            ? prev.teams.map((t) =>
                t.id === driverId
                  ? {
                      ...t,
                      activeDriverIndex: swapRes.driverIdx ?? t.activeDriverIndex,
                      swapCount: swapRes.isSessionCard
                        ? swapRes.swapCount ?? t.swapCount
                        : t.swapCount,
                      swapHistory: swapRes.isSessionCard
                        ? swapRes.history || t.swapHistory || []
                        : t.swapHistory || [],
                    }
                  : t
              )
            : prev.teams;

        return {
          ...prev,
          sessionCards: nextSessionCards,
          finalCards: nextFinalCards,
          teams: nextTeams,
        };
      });
    },
    [updateCurrent]
  );

  // Team-Rennen: Wechsel-Zähler manuell korrigieren (-1 / +1 — für Live-Rennen & Finale)
  const handleAdjustTeamSwapCount = useCallback(
    (cardId: string, driverId: number, delta: number) => {
      updateCurrent((prev) => {
        const adjRes: {
          swapCount?: number;
          history?: TeamSwapLogEntry[];
          isSessionCard?: boolean;
        } = {};

        const applyAdjToList = (list: SessionCard[], isSession: boolean): SessionCard[] =>
          list.map((c) => {
            if (c.id !== cardId) return c;
            return {
              ...c,
              entries: c.entries.map((e) => {
                if (e.driverId !== driverId || !e.isTeam) return e;
                const nextCount = Math.max(0, (e.swapCount ?? 0) + delta);
                const nextHistory =
                  delta < 0 && e.swapHistory && e.swapHistory.length > 0
                    ? e.swapHistory.slice(0, -1)
                    : e.swapHistory || [];
                adjRes.swapCount = nextCount;
                adjRes.history = nextHistory;
                adjRes.isSessionCard = isSession;
                return {
                  ...e,
                  swapCount: nextCount,
                  swapHistory: nextHistory,
                };
              }),
            };
          });

        const nextSessionCards = applyAdjToList(prev.sessionCards, true);
        const nextFinalCards = applyAdjToList(prev.finalCards, false);

        const nextTeams =
          typeof adjRes.swapCount === 'number' && adjRes.isSessionCard && prev.teams
            ? prev.teams.map((t) =>
                t.id === driverId
                  ? {
                      ...t,
                      swapCount: adjRes.swapCount ?? t.swapCount,
                      swapHistory: adjRes.history || t.swapHistory || [],
                    }
                  : t
              )
            : prev.teams;

        return {
          ...prev,
          sessionCards: nextSessionCards,
          finalCards: nextFinalCards,
          teams: nextTeams,
        };
      });
    },
    [updateCurrent]
  );

  const handleInitializeSessions = () => {
    const generated = generateQualiSessionCards(
      groups,
      activeKarts,
      current.eventMode,
      current.hasWarmup,
      qualiTurns,
      [],
      current.manualDriverKarts,
      current.teams || DEFAULT_TEAMS,
      current.requiredSwaps ?? 2,
      current.teamDurationMin ?? 30,
      current.kartAssignmentMode ?? 'manual'
    );
    updateCurrent((prev) => ({
      ...prev,
      sessionCards: generated,
      finalCards: [],
      activeCardIndex: 0,
      activeTab: 'live',
    }));
  };

  const handleResetNewEvent = () => {
    const resetTeams = (current.teams || DEFAULT_TEAMS).map((t) => ({
      ...t,
      swapCount: 0,
      swapHistory: [],
    }));
    const generated = generateQualiSessionCards(
      groups,
      activeKarts,
      current.eventMode,
      current.hasWarmup,
      qualiTurns,
      [],
      current.manualDriverKarts,
      resetTeams,
      current.requiredSwaps ?? 2,
      current.teamDurationMin ?? 30,
      current.kartAssignmentMode ?? 'manual'
    );
    updateCurrent((prev) => ({
      ...prev,
      teams: resetTeams,
      sessionCards: generated,
      finalCards: [],
      activeCardIndex: 0,
      activeFinalIndex: 0,
      activeTab: 'setup',
    }));
  };

  const handleUpdateCardForSlot = useCallback(
    (slot: EventSlotId, updated: SessionCard) => {
      updateSlot(slot, (prev) => ({
        ...prev,
        sessionCards: prev.sessionCards.map((c) => (c.id === updated.id ? updated : c)),
      }));
    },
    [updateSlot]
  );

  const handleUpdateFinalCardForSlot = useCallback(
    (slot: EventSlotId, updated: SessionCard) => {
      updateSlot(slot, (prev) => ({
        ...prev,
        finalCards: prev.finalCards.map((c) => (c.id === updated.id ? updated : c)),
      }));
    },
    [updateSlot]
  );

  const handleUpdateCardCurrent = useCallback(
    (updated: SessionCard) => handleUpdateCardForSlot(activeSlot, updated),
    [activeSlot, handleUpdateCardForSlot]
  );

  const handleUpdateFinalCardCurrent = useCallback(
    (updated: SessionCard) => handleUpdateFinalCardForSlot(activeSlot, updated),
    [activeSlot, handleUpdateFinalCardForSlot]
  );

  const handleGoToFinals = () => {
    const generatedFinals = buildFinalCardsFromStandings(
      standings,
      current.maxTrackKarts,
      activeKarts,
      current.finalCards,
      groups,
      current.manualDriverKarts,
      current.eventMode,
      currentTeams,
      current.requiredSwaps ?? 2,
      finalSplitMode
    );
    updateCurrent((prev) => ({
      ...prev,
      finalCards: generatedFinals,
      activeFinalIndex: 0,
      activeTab: 'finals',
    }));
  };

  // Setup: Fahrer manuell in eine andere Gruppe verschieben (z. B. Kumpels zusammen oder 6/4 statt 5/5)
  const handleMoveDriverToGroup = useCallback(
    (driverId: number, targetGroupIndex: number) => {
      updateCurrent((prev) => {
        const nextGroups: Record<number, number> = { ...(prev.manualDriverGroups || {}) };
        // Aktuelle Gruppenzugehoerigkeit aller Fahrer einfrieren, damit beim Verschieben niemand ungewollt springt
        groups.forEach((g, gIdx) => {
          g.drivers.forEach((d) => {
            if (nextGroups[d.id] === undefined) {
              nextGroups[d.id] = gIdx;
            }
          });
        });
        nextGroups[driverId] = targetGroupIndex;

        // Kart des verschobenen Fahrers freigeben, damit in der Zielgruppe kein Konflikt entsteht
        const nextManualKarts = { ...prev.manualDriverKarts };
        delete nextManualKarts[driverId];

        return {
          ...prev,
          manualDriverGroups: nextGroups,
          manualDriverKarts: nextManualKarts,
        };
      });
    },
    [groups, updateCurrent]
  );

  // Setup: Alle manuellen Gruppen-Verschiebungen auf gerechte Auto-Aufteilung zuruecksetzen
  const handleResetManualGroups = useCallback(() => {
    updateCurrent((prev) => ({
      ...prev,
      manualDriverGroups: {},
    }));
  }, [updateCurrent]);

  // Finale: Split-Modus umschalten ('balanced' 5/5 vs 'fill_top' 7/3) & wartende Finallaeufe sofort neu aufteilen
  const handleSetFinalSplitMode = useCallback(
    (nextMode: FinalSplitMode) => {
      const nextStandings = calculateOverallQualiStandings(
        groups,
        current.sessionCards,
        qualiTurns,
        current.eventMode,
        current.maxTrackKarts,
        activeKarts.length,
        nextMode
      );
      const nextFinals = buildFinalCardsFromStandings(
        nextStandings,
        current.maxTrackKarts,
        activeKarts,
        current.finalCards,
        groups,
        current.manualDriverKarts,
        current.eventMode,
        currentTeams,
        current.requiredSwaps ?? 2,
        nextMode
      );
      updateCurrent((prev) => ({
        ...prev,
        finalSplitMode: nextMode,
        finalCards: nextFinals,
        activeFinalIndex: Math.min(
          Math.max(0, prev.activeFinalIndex),
          Math.max(0, nextFinals.length - 1)
        ),
      }));
    },
    [
      groups,
      current.sessionCards,
      qualiTurns,
      current.eventMode,
      current.maxTrackKarts,
      activeKarts,
      current.finalCards,
      current.manualDriverKarts,
      currentTeams,
      current.requiredSwaps,
      updateCurrent,
    ]
  );

  // Finale: Fahrer zwischen zwei Finalgruppen verschieben (z. B. Gruppe B <-> Gruppe A)
  const handleMoveFinalDriver = useCallback(
    (driverId: number, fromCardId: string, toCardId: string) => {
      if (fromCardId === toCardId) return;
      const activeNames = activeKarts.map((k) => k.name);

      updateCurrent((prev) => {
        const fromCard = prev.finalCards.find((c) => c.id === fromCardId);
        const toCard = prev.finalCards.find((c) => c.id === toCardId);
        if (!fromCard || !toCard) return prev;
        const movingEntry = fromCard.entries.find((e) => e.driverId === driverId);
        if (!movingEntry) return prev;

        const usedInTarget = new Set(toCard.entries.map((e) => e.kartName));
        const assignedKart =
          movingEntry.kartName && !usedInTarget.has(movingEntry.kartName) && activeNames.includes(movingEntry.kartName)
            ? movingEntry.kartName
            : activeNames.find((kn) => !usedInTarget.has(kn)) ||
              movingEntry.kartName ||
              `Kart ${toCard.entries.length + 1}`;

        const nextFromEntries = fromCard.entries
          .filter((e) => e.driverId !== driverId)
          .map((e, i) => ({ ...e, gridPos: i + 1 }));

        const nextToEntries = [
          ...toCard.entries,
          {
            ...movingEntry,
            kartName: assignedKart,
            manualKart: true,
            gridPos: toCard.entries.length + 1,
          },
        ].map((e, i) => ({ ...e, gridPos: i + 1 }));

        const nextFinals = prev.finalCards.map((c) => {
          if (c.id === fromCardId) return { ...c, entries: nextFromEntries };
          if (c.id === toCardId) return { ...c, entries: nextToEntries };
          return c;
        });

        return { ...prev, finalCards: nextFinals };
      });
    },
    [activeKarts, updateCurrent]
  );

  // Finale: Fahrer bei Ausfall (DNS) aus einem Finallauf entfernen (Startplaetze ruecken sauber nach)
  const handleRemoveFinalDriver = useCallback(
    (cardId: string, driverId: number) => {
      updateCurrent((prev) => ({
        ...prev,
        finalCards: prev.finalCards.map((c) => {
          if (c.id !== cardId) return c;
          const nextEntries = c.entries
            .filter((e) => e.driverId !== driverId)
            .map((e, i) => ({ ...e, gridPos: i + 1 }));
          return { ...c, entries: nextEntries };
        }),
      }));
    },
    [updateCurrent]
  );

  // Finale: Nachzuegler oder DNS-Fahrer direkt auf ein freies aktives Kart in ein Finale hinzufuegen
  const handleAddLateFinalDriver = useCallback(
    (cardId: string, driverId: number) => {
      const drv = drivers.find((d) => d.id === driverId);
      if (!drv) return;
      const activeNames = activeKarts.map((k) => k.name);
      const st = standings.find((s) => s.driverId === driverId);
      const teamObj =
        current.eventMode === 'team'
          ? currentTeams.find((t) => t.id === driverId)
          : undefined;

      updateCurrent((prev) => {
        const targetCard = prev.finalCards.find((c) => c.id === cardId);
        if (!targetCard) return prev;
        if (targetCard.entries.some((e) => e.driverId === driverId)) return prev;

        const usedInTarget = new Set(targetCard.entries.map((e) => e.kartName));
        const freeKart =
          activeNames.find((kn) => !usedInTarget.has(kn)) ||
          activeNames[targetCard.entries.length % Math.max(1, activeNames.length)] ||
          `Kart ${targetCard.entries.length + 1}`;

        const nextEntry = {
          driverId: drv.id,
          driverName: drv.name,
          kartName: freeKart,
          unassigned: false,
          manualKart: true,
          bestTime: '',
          lastTime: '',
          laps: 0,
          transponderActive: false,
          gridPos: targetCard.entries.length + 1,
          qualiRank: st?.rank,
          qualiTime: st?.totalTime ?? null,
          ...(teamObj
            ? {
                isTeam: true,
                teamDrivers: [...teamObj.drivers],
                activeTeamDriverIndex: teamObj.activeDriverIndex ?? 0,
                activeTeamDriver:
                  teamObj.drivers[teamObj.activeDriverIndex ?? 0] || teamObj.name,
                swapCount: 0,
                requiredSwaps: prev.requiredSwaps ?? 2,
                swapHistory: [],
              }
            : {}),
        };

        // Falls der Fahrer noch in einem anderen Finallauf war, dort sauber entfernen
        const nextFinals = prev.finalCards.map((c) => {
          if (c.id === cardId) {
            return { ...c, entries: [...c.entries, nextEntry] };
          }
          if (c.entries.some((e) => e.driverId === driverId)) {
            return {
              ...c,
              entries: c.entries
                .filter((e) => e.driverId !== driverId)
                .map((e, i) => ({ ...e, gridPos: i + 1 })),
            };
          }
          return c;
        });

        return { ...prev, finalCards: nextFinals };
      });
    },
    [drivers, activeKarts, standings, current.eventMode, currentTeams, updateCurrent]
  );

  // KaRaS Bridge bindet IMMER an trackSlot — ein laufendes Finale oder Rennen bleibt auch bei Tab-Wechsel stabil verbunden! (Bug #8 Fix)
  const runningTrackedFinal = trackedEvent.finalCards.find((c) => c.karasState === 'running');
  const runningTrackedSession = trackedEvent.sessionCards.find((c) => c.karasState === 'running');
  const bridgeTargetCard =
    runningTrackedFinal ||
    runningTrackedSession ||
    (trackedEvent.activeTab === 'finals'
      ? trackedEvent.finalCards[trackedEvent.activeFinalIndex] || trackedEvent.finalCards[0]
      : trackedEvent.sessionCards[trackedEvent.activeCardIndex] || trackedEvent.sessionCards[0]);

  const handleBridgeUpdateCard = useCallback(
    (updated: SessionCard) => {
      if (updated.kind === 'final') {
        handleUpdateFinalCardForSlot(trackSlot, updated);
      } else {
        handleUpdateCardForSlot(trackSlot, updated);
      }
    },
    [trackSlot, handleUpdateCardForSlot, handleUpdateFinalCardForSlot]
  );

  const handleBridgeDetectedKarts = useCallback(
    (groupName: string, kartNames: string[]) => {
      handleAssignGroupKartsForSlot(trackSlot, groupName, kartNames);
    },
    [trackSlot, handleAssignGroupKartsForSlot]
  );

  const {
    bridgeOnline,
    bridgeSnapshot,
    autoPoll,
    setAutoPoll,
    karasRemoteEnabled,
    setKarasRemoteEnabled,
    karasRemoteStatus,
    triggerStart,
    triggerStop,
    triggerReset,
    simulateTransponderPass,
  } = useKarasBridge({
    activeCard: bridgeTargetCard,
    trackKey: trackSlot,
    onUpdateCard: handleBridgeUpdateCard,
    onDetectedGroupKarts: handleBridgeDetectedKarts,
  });

  // Live-Sync für die moderne Zuschauer-Anzeige (/tv) — bleibt bei laufendem Finale auch nach Tab-Wechsel stabil! (Bug #8 Fix)
  useEffect(() => {
    const runningFinalIdx = trackedEvent.finalCards.findIndex((c) => c.karasState === 'running');
    const runningSessionIdx = trackedEvent.sessionCards.findIndex((c) => c.karasState === 'running');
    const hasCompletedFinals = trackedEvent.finalCards.some(
      (c) => c.karasState === 'stopped' || c.entries.some((e) => e.laps > 0)
    );

    let isFinalMode = false;
    let activeIdx = trackedEvent.activeCardIndex;

    if (runningFinalIdx >= 0) {
      isFinalMode = true;
      activeIdx = runningFinalIdx;
    } else if (runningSessionIdx >= 0) {
      isFinalMode = false;
      activeIdx = runningSessionIdx;
    } else if (
      trackedEvent.finalCards.length > 0 &&
      (trackedEvent.activeTab === 'finals' ||
        (trackedEvent.activeTab === 'print' && hasCompletedFinals))
    ) {
      isFinalMode = true;
      activeIdx = Math.min(
        Math.max(0, trackedEvent.activeFinalIndex),
        trackedEvent.finalCards.length - 1
      );
    }

    const cardsList = isFinalMode ? trackedEvent.finalCards : trackedEvent.sessionCards;
    const safeIdx =
      cardsList.length > 0 ? Math.min(Math.max(0, activeIdx), cardsList.length - 1) : 0;
    const liveCard = cardsList[safeIdx];
    if (!liveCard) return;

    const nextCard = cardsList[safeIdx + 1] || null;
    const payload = {
      slotId: trackSlot,
      eventName: trackedEvent.eventName,
      eventMode: trackedEvent.eventMode,
      customLogo,
      sessionTitle: liveCard.title,
      sessionSubtitle: liveCard.subtitle,
      sessionKind: liveCard.kind,
      groupName: liveCard.groupName,
      karasState: liveCard.karasState,
      raceNumber: safeIdx + 1,
      totalRaces: Math.max(1, cardsList.length),
      durationSec:
        (liveCard.durationMinutes ??
          (trackedEvent.eventMode === 'team' && liveCard.kind !== 'warmup'
            ? trackedEvent.teamDurationMin ?? 30
            : liveCard.kind === 'final'
            ? trackedEvent.finalDurationMin ?? 15
            : liveCard.kind === 'warmup'
            ? trackedEvent.warmupDurationMin ?? 5
            : trackedEvent.qualiDurationMin ?? 10)) * 60,
      entries: liveCard.entries.map((e) => ({
        driverId: e.driverId,
        driverName: e.driverName,
        kartName: e.kartName,
        laps: e.laps,
        bestTime: e.bestTime,
        lastTime: e.lastTime,
        transponderActive: Boolean(e.transponderActive),
        gridPos: e.gridPos,
        isTeam: e.isTeam,
        activeTeamDriver: e.activeTeamDriver,
        swapCount: e.swapCount,
        requiredSwaps: e.requiredSwaps,
      })),
      nextSession: nextCard
        ? {
            title: nextCard.title,
            groupName: nextCard.groupName,
            drivers: nextCard.entries.map((e) => ({
              driverName: e.driverName,
              kartName: e.kartName,
            })),
          }
        : null,
    };

    const timer = setTimeout(() => {
      fetch('/api/spectator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }, 350);

    return () => clearTimeout(timer);
  }, [trackedEvent, trackSlot, customLogo]);

  const event1Summary = useMemo(() => getSlotSummary('event1', events.event1), [events.event1]);
  const event2Summary = useMemo(() => getSlotSummary('event2', events.event2), [events.event2]);

  const currentQualiCard = current.sessionCards[current.activeCardIndex];
  const isCurrentOnTrack = activeSlot === trackSlot;

  const handleOpenHelpModal = (checkUpdateNow: boolean = false) => {
    setAutoCheckUpdate(checkUpdateNow);
    setHelpModalOpen(true);
  };

  return (
    <div
      className={`min-h-screen print:min-h-0 flex flex-col font-sans transition-colors print:bg-white print:text-black ${
        darkMode ? 'bg-[#0D1117] text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      <Header
        activeSlot={activeSlot}
        onSelectSlot={setActiveSlot}
        event2Enabled={event2Enabled}
        onEnableEvent2={() => {
          setEvent2Enabled(true);
          setActiveSlot('event2');
        }}
        onCloseEvent2={() => {
          setEvent2Enabled(false);
          if (activeSlot === 'event2') setActiveSlot('event1');
          if (trackSlot === 'event2') setTrackSlot('event1');
        }}
        trackSlot={trackSlot}
        onSetTrackSlot={setTrackSlot}
        bridgeOnline={bridgeOnline}
        event1Summary={event1Summary}
        event2Summary={event2Summary}
        eventName={current.eventName}
        activeTab={current.activeTab}
        setActiveTab={(tab: MainTab) => updateCurrent((prev) => ({ ...prev, activeTab: tab }))}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        uiMode={uiMode}
        onSetUiMode={handleSetUiMode}
        activeKartsCount={activeKarts.length}
        maxTrackKarts={current.maxTrackKarts}
        lastAutoSaveTime={lastAutoSaveTime}
        customLogo={customLogo}
        detectedTranspondersCount={bridgeSnapshot.detected.length}
        onOpenTransponderInspector={() => setTransponderModalOpen(true)}
        onOpenQrModal={() => setQrModalOpen(true)}
        onOpenBackupModal={() => setBackupModalOpen(true)}
        onOpenHelpModal={handleOpenHelpModal}
      />

      <main className="flex-1 max-w-[1680px] w-full mx-auto p-3 sm:p-5 print:p-0 print:m-0 print:max-w-none print:w-full print:bg-white">
        {current.activeTab === 'setup' && (
          <StepSetup
            darkMode={darkMode}
            slotId={activeSlot}
            eventName={current.eventName}
            setEventName={handleLocalEventNameChange}
            eventMode={current.eventMode}
            setEventMode={(m: EventMode) => updateCurrent((prev) => ({ ...prev, eventMode: m }))}
            hasWarmup={current.hasWarmup}
            setHasWarmup={(v: boolean) => updateCurrent((prev) => ({ ...prev, hasWarmup: v }))}
            gpQualiCount={current.gpQualiCount}
            setGpQualiCount={(n: number) => updateCurrent((prev) => ({ ...prev, gpQualiCount: n }))}
            maxTrackKarts={current.maxTrackKarts}
            setMaxTrackKarts={(n: number) => updateCurrent((prev) => ({ ...prev, maxTrackKarts: n }))}
            fleetType={current.fleetType}
            onFleetChange={handleFleetChange}
            onToggleJuniorFleetAddon={handleToggleJuniorFleetAddon}
            karts={current.karts}
            onToggleKart={handleToggleKart}
            onAddCustomKart={handleAddCustomKart}
            onRemoveCustomKart={handleRemoveCustomKart}
            rawDriversText={current.rawDriversText}
            setRawDriversText={handleLocalDriversChange}
            groups={groups}
            manualDriverKarts={current.manualDriverKarts}
            onAssignDriverKart={handleAssignDriverKart}
            onClearDriverKart={handleClearDriverKart}
            onClearAllManualDriverKarts={handleClearAllManualDriverKarts}
            onAssignGroupKarts={handleAssignGroupKartsCurrent}
            onInitializeSessions={handleInitializeSessions}
            onOpenRotationBoard={() => updateCurrent((prev) => ({ ...prev, activeTab: 'rotation' }))}
            onOpenQrModal={() => setQrModalOpen(true)}
            mobileUrl={mobileUrls[activeSlot]}
            mainUrl={mainUrl}
            uiMode={uiMode}
            teams={currentTeams}
            onUpdateTeams={handleUpdateTeams}
            requiredSwaps={current.requiredSwaps ?? 2}
            setRequiredSwaps={(n: number) => updateCurrent((prev) => ({ ...prev, requiredSwaps: n }))}
            teamDurationMin={current.teamDurationMin ?? 30}
            setTeamDurationMin={(n: number) => updateCurrent((prev) => ({ ...prev, teamDurationMin: n }))}
            bridgeOnline={bridgeOnline}
            bridgeSnapshot={bridgeSnapshot}
            showKarasNames={showKarasNames}
            onToggleShowKarasNames={handleToggleShowKarasNames}
            onOpenTransponderInspector={() => setTransponderModalOpen(true)}
            onRenameDriver={handleRenameDriver}
            kartAssignmentMode={kartAssignmentMode}
            onSetKartAssignmentMode={handleSetKartAssignmentMode}
            onAssignDriverToKartSlot={handleAssignDriverToKartSlot}
            onAutoAssignGroup={handleAutoAssignGroup}
            onShuffleGroupDrivers={handleShuffleGroupDrivers}
            onClearGroupAssignments={handleClearGroupAssignments}
            onRemoveDriverAtIndex={handleRemoveDriverAtIndex}
            manualDriverGroups={manualDriverGroups}
            onMoveDriverToGroup={handleMoveDriverToGroup}
            onResetManualGroups={handleResetManualGroups}
          />
        )}

        {current.activeTab === 'rotation' && (
          <StepRotationBoard
            darkMode={darkMode}
            eventName={current.eventName}
            groups={groups}
            cards={current.sessionCards}
            activeKarts={activeKarts}
            qualiTurns={qualiTurns}
            activeCardIndex={current.activeCardIndex}
            standings={standings}
            onSelectCardIndex={(idx) =>
              updateCurrent((prev) => ({ ...prev, activeCardIndex: idx, activeTab: 'live' }))
            }
            onUpdateCard={handleUpdateCardCurrent}
            onAssignGroupKarts={handleAssignGroupKartsCurrent}
            onPrintPlan={() =>
              updateCurrent((prev) => ({ ...prev, printMode: 'rolling_plan', activeTab: 'print' }))
            }
            onPrintQualiTotal={() =>
              updateCurrent((prev) => ({ ...prev, printMode: 'quali_total', activeTab: 'print' }))
            }
            uiMode={uiMode}
            bridgeOnline={bridgeOnline}
            bridgeSnapshot={bridgeSnapshot}
            showKarasNames={showKarasNames}
            onToggleShowKarasNames={handleToggleShowKarasNames}
            onOpenTransponderInspector={() => setTransponderModalOpen(true)}
            onRenameDriver={handleRenameDriver}
            onAssignDriverToKartSlot={handleAssignDriverToKartSlot}
          />
        )}

        {current.activeTab === 'live' && (
          <StepLiveCards
            darkMode={darkMode}
            slotId={activeSlot}
            isOnTrack={isCurrentOnTrack}
            onActivateOnTrack={() => setTrackSlot(activeSlot)}
            cards={current.sessionCards}
            activeCardIndex={current.activeCardIndex}
            setActiveCardIndex={(idx) =>
              updateCurrent((prev) => ({ ...prev, activeCardIndex: idx }))
            }
            activeKarts={activeKarts}
            onAddCustomKart={handleAddCustomKart}
            onUpdateCard={handleUpdateCardCurrent}
            onAssignGroupKarts={handleAssignGroupKartsCurrent}
            onPrintCurrentCard={() =>
              updateCurrent((prev) => ({ ...prev, printMode: 'current_card', activeTab: 'print' }))
            }
            onPrintQualiTotal={() =>
              updateCurrent((prev) => ({ ...prev, printMode: 'quali_total', activeTab: 'print' }))
            }
            onGoToFinals={handleGoToFinals}
            bridgeOnline={bridgeOnline}
            bridgeSnapshot={bridgeSnapshot}
            onOpenTransponderInspector={() => setTransponderModalOpen(true)}
            autoPoll={autoPoll}
            setAutoPoll={setAutoPoll}
            onTriggerStart={triggerStart}
            onTriggerStop={triggerStop}
            onTriggerReset={triggerReset}
            onSimulatePass={simulateTransponderPass}
            uiMode={uiMode}
            showKarasNames={showKarasNames}
            onToggleShowKarasNames={handleToggleShowKarasNames}
            onRenameDriver={handleRenameDriver}
            onTeamSwap={handleTeamSwap}
            onAdjustTeamSwapCount={handleAdjustTeamSwapCount}
            eventMode={current.eventMode}
            finalCards={current.finalCards}
            activeFinalIndex={current.activeFinalIndex}
            onSelectFinalIndex={(idx) =>
              updateCurrent((prev) => ({
                ...prev,
                activeFinalIndex: idx,
                activeTab: 'finals',
              }))
            }
            karasRemoteEnabled={karasRemoteEnabled}
            setKarasRemoteEnabled={setKarasRemoteEnabled}
            karasRemoteStatus={karasRemoteStatus}
            allEventDrivers={drivers}
            totalDriversCount={drivers.length}
            onInitializeSessions={handleInitializeSessions}
            onGoToSetup={() => updateCurrent((prev) => ({ ...prev, activeTab: 'setup' }))}
          />
        )}

        {current.activeTab === 'finals' && (
          <StepFinals
            darkMode={darkMode}
            isOnTrack={isCurrentOnTrack}
            onActivateOnTrack={() => setTrackSlot(activeSlot)}
            standings={standings}
            finalCards={current.finalCards}
            activeFinalIndex={current.activeFinalIndex}
            setActiveFinalIndex={(idx) =>
              updateCurrent((prev) => ({ ...prev, activeFinalIndex: idx }))
            }
            activeKarts={activeKarts}
            onUpdateFinalCard={handleUpdateFinalCardCurrent}
            onRegenerateFinals={handleGoToFinals}
            onPrintSingleFinal={(idx) =>
              updateCurrent((prev) => ({
                ...prev,
                activeFinalIndex: idx,
                printMode: 'final_group',
                activeTab: 'print',
              }))
            }
            onPrintOverallFinal={() =>
              updateCurrent((prev) => ({ ...prev, printMode: 'final_overall', activeTab: 'print' }))
            }
            bridgeOnline={bridgeOnline}
            autoPoll={autoPoll}
            setAutoPoll={setAutoPoll}
            onTriggerStart={triggerStart}
            onTriggerStop={triggerStop}
            onTriggerReset={triggerReset}
            onSimulatePass={simulateTransponderPass}
            uiMode={uiMode}
            bridgeSnapshot={bridgeSnapshot}
            showKarasNames={showKarasNames}
            onToggleShowKarasNames={handleToggleShowKarasNames}
            onOpenTransponderInspector={() => setTransponderModalOpen(true)}
            onRenameDriver={handleRenameDriver}
            onTeamSwap={handleTeamSwap}
            onAdjustTeamSwapCount={handleAdjustTeamSwapCount}
            eventMode={current.eventMode}
            sessionCards={current.sessionCards}
            activeCardIndex={current.activeCardIndex}
            onSelectSessionIndex={(idx) =>
              updateCurrent((prev) => ({
                ...prev,
                activeCardIndex: idx,
                activeTab: 'live',
              }))
            }
            karasRemoteEnabled={karasRemoteEnabled}
            setKarasRemoteEnabled={setKarasRemoteEnabled}
            karasRemoteStatus={karasRemoteStatus}
            allEventDrivers={drivers}
            maxTrackKarts={current.maxTrackKarts}
            finalSplitMode={finalSplitMode}
            onSetFinalSplitMode={handleSetFinalSplitMode}
            onPrintQualiTotal={() =>
              updateCurrent((prev) => ({ ...prev, printMode: 'quali_total', activeTab: 'print' }))
            }
            onMoveFinalDriver={handleMoveFinalDriver}
            onRemoveFinalDriver={handleRemoveFinalDriver}
            onAddLateFinalDriver={handleAddLateFinalDriver}
          />
        )}

        {current.activeTab === 'print' && (
          <StepPrintA4
            darkMode={darkMode}
            eventName={current.eventName}
            customLogo={customLogo}
            onChangeCustomLogo={handleChangeCustomLogo}
            printMode={current.printMode}
            setPrintMode={(m: PrintViewMode) => updateCurrent((prev) => ({ ...prev, printMode: m }))}
            groups={groups}
            currentCard={currentQualiCard}
            allCards={current.sessionCards}
            standings={standings}
            finalCards={current.finalCards}
            selectedFinalIndex={current.activeFinalIndex}
            setSelectedFinalIndex={(idx) =>
              updateCurrent((prev) => ({ ...prev, activeFinalIndex: idx }))
            }
            qualiTurns={qualiTurns}
            eventMode={current.eventMode}
          />
        )}
      </main>

      <QrCodeModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        mobileUrl={mobileUrls[activeSlot]}
        eventName={current.eventName}
        slotId={activeSlot}
      />

      <BackupModal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        currentBackupData={currentBackupPayload}
        lastAutoSaveTime={lastAutoSaveTime}
        onRestoreBackup={applyRestoredBackup}
        onResetNewEvent={handleResetNewEvent}
      />

      <HelpUpdateModal
        open={helpModalOpen}
        onClose={() => setHelpModalOpen(false)}
        autoCheckOnOpen={autoCheckUpdate}
        customLogo={customLogo}
        onChangeCustomLogo={handleChangeCustomLogo}
      />

      <TransponderInspectorModal
        open={transponderModalOpen}
        onClose={() => setTransponderModalOpen(false)}
        snapshot={bridgeSnapshot}
        activeCard={bridgeTargetCard}
      />
    </div>
  );
}
