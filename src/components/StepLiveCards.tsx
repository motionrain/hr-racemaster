// src/components/StepLiveCards.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import React, { useState, useMemo } from 'react';
import {
  Play,
  Square,
  Printer,
  ArrowRight,
  Zap,
  Shuffle,
  ListOrdered,
  Radio,
  Eye,
  EyeOff,
  CheckCircle2,
  Lock,
  Unlock,
  Plus,
  Users,
  Timer,
  Pencil,
  Check,
  X,
  Repeat,
  Minus,
  AlertTriangle,
  Keyboard,
  RotateCcw,
} from 'lucide-react';
import {
  Driver,
  EventMode,
  EventSlotId,
  KarasBridgeSnapshot,
  KartItem,
  SessionCard,
  UiExperienceMode,
} from '../types/kart';
import KarasLiveStrip from './KarasLiveStrip';
import RunOverviewSidebar from './RunOverviewSidebar';
import { sortSessionEntries, isEntryActive, isUnassignedEntry } from '../lib/raceLogic';
import { formatBridgeKartName, normalizeBridgeKartKey } from '../hooks/useKarasBridge';

interface StepLiveCardsProps {
  darkMode: boolean;
  slotId: EventSlotId;
  isOnTrack: boolean;
  onActivateOnTrack: () => void;
  cards: SessionCard[];
  activeCardIndex: number;
  setActiveCardIndex: (idx: number) => void;
  activeKarts: KartItem[];
  onAddCustomKart: (name: string) => void;
  onUpdateCard: (card: SessionCard) => void;
  onAssignGroupKarts: (groupName: string, karts: string[]) => void;
  onPrintCurrentCard: () => void;
  onPrintQualiTotal?: () => void;
  onGoToFinals: () => void;
  bridgeOnline: boolean;
  bridgeSnapshot: KarasBridgeSnapshot;
  onOpenTransponderInspector: () => void;
  autoPoll: boolean;
  setAutoPoll: (v: boolean) => void;
  onTriggerStart: () => void;
  onTriggerStop: () => void;
  onTriggerReset?: () => void;
  onSimulatePass: () => void;
  uiMode?: UiExperienceMode;
  showKarasNames: boolean;
  onToggleShowKarasNames: () => void;
  onRenameDriver: (driverId: number, newName: string) => void;
  onTeamSwap: (cardId: string, driverId: number, targetDriverIdx?: number) => void;
  onAdjustTeamSwapCount: (cardId: string, driverId: number, delta: number) => void;
  eventMode: EventMode;
  finalCards: SessionCard[];
  activeFinalIndex: number;
  onSelectFinalIndex: (idx: number) => void;
  karasRemoteEnabled: boolean;
  setKarasRemoteEnabled: (v: boolean) => void;
  karasRemoteStatus?: string;
  allEventDrivers?: Driver[];
  totalDriversCount?: number;
  onInitializeSessions?: () => void;
  onGoToSetup?: () => void;
}

export default function StepLiveCards({
  darkMode,
  slotId,
  isOnTrack,
  onActivateOnTrack,
  cards,
  activeCardIndex,
  setActiveCardIndex,
  activeKarts,
  onAddCustomKart,
  onUpdateCard,
  onAssignGroupKarts,
  onPrintCurrentCard,
  onPrintQualiTotal,
  onGoToFinals,
  bridgeOnline,
  bridgeSnapshot,
  onOpenTransponderInspector,
  autoPoll,
  setAutoPoll,
  onTriggerStart,
  onTriggerStop,
  onTriggerReset,
  onSimulatePass,
  uiMode = 'pro',
  showKarasNames,
  onToggleShowKarasNames,
  onRenameDriver,
  onTeamSwap,
  onAdjustTeamSwapCount,
  eventMode,
  finalCards,
  activeFinalIndex,
  onSelectFinalIndex,
  karasRemoteEnabled,
  setKarasRemoteEnabled,
  karasRemoteStatus = '',
  allEventDrivers = [],
  totalDriversCount = 0,
  onInitializeSessions,
  onGoToSetup,
}: StepLiveCardsProps) {
  const [onlyActiveTransponders, setOnlyActiveTransponders] = useState<boolean>(false);
  const [quickKartInput, setQuickKartInput] = useState<string>('');
  const [editingDriverId, setEditingDriverId] = useState<number | null>(null);
  const [editNameDraft, setEditNameDraft] = useState<string>('');
  const showTransponderDetails = showKarasNames;

  const commitInlineRename = () => {
    if (editingDriverId !== null && editNameDraft.trim()) {
      onRenameDriver(editingDriverId, editNameDraft.trim());
    }
    setEditingDriverId(null);
    setEditNameDraft('');
  };

  const detectedByKart = useMemo(() => {
    const map: Record<
      string,
      { exactKartName: string; transponderId: string; funkId: string }
    > = {};
    bridgeSnapshot.detected.forEach((d) => {
      map[d.kartNum] = {
        exactKartName: d.exactKartName,
        transponderId: d.transponderId,
        funkId: d.funkId,
      };
    });
    return map;
  }, [bridgeSnapshot.detected]);

  const catalogByKart = useMemo(() => {
    const map: Record<
      string,
      { exactKartName: string; transponderId: string; funkId: string }
    > = {};
    bridgeSnapshot.catalog.forEach((c) => {
      if (!map[c.kartNum]) {
        map[c.kartNum] = {
          exactKartName: c.exactKartName,
          transponderId: c.transponderId,
          funkId: c.funkId,
        };
      }
    });
    return map;
  }, [bridgeSnapshot.catalog]);

  const isEvent2 = slotId === 'event2';
  const currentCard = cards[activeCardIndex] || cards[0];

  const cardBg = darkMode
    ? 'bg-[#161B22] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const subBg = darkMode
    ? 'bg-[#0D1117] border-slate-700/80 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  const accentBtn = isEvent2
    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
    : 'bg-amber-500 hover:bg-amber-400 text-slate-950';

  // Live von KaRaS erkannte Karts, die aktuell noch keiner Zeile in diesem Lauf zugeordnet sind
  const unassignedLiveKarts = useMemo(() => {
    if (!currentCard) return [];
    const assignedNums = new Set(
      currentCard.entries.map((e) => normalizeBridgeKartKey(e.kartName))
    );
    return bridgeSnapshot.detected.filter((d) => d.kartNum && !assignedNums.has(d.kartNum));
  }, [bridgeSnapshot.detected, currentCard]);

  const extraEventDrivers = useMemo(() => {
    if (!currentCard) return allEventDrivers;
    const inCardIds = new Set(
      currentCard.entries.filter((e) => !isUnassignedEntry(e)).map((e) => e.driverId)
    );
    return allEventDrivers.filter((d) => !inCardIds.has(d.id));
  }, [allEventDrivers, currentCard]);

  if (!currentCard) {
    return (
      <div className={`p-10 rounded-2xl border text-center space-y-4 ${cardBg}`}>
        <p className="font-black text-base">
          {totalDriversCount > 0
            ? `${totalDriversCount} Fahrer bereit – Rennkarten sind noch nicht initialisiert.`
            : 'Noch keine Fahrer eingetragen. Bitte zuerst im Schritt 1 Fahrer eintragen.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {totalDriversCount > 0 && onInitializeSessions && (
            <button
              type="button"
              onClick={onInitializeSessions}
              className={`px-5 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 shadow-lg transition ${accentBtn}`}
            >
              <Play className="w-4 h-4 fill-current" />
              Rennen jetzt initialisieren & Live öffnen
            </button>
          )}
          {onGoToSetup && (
            <button
              type="button"
              onClick={onGoToSetup}
              className={`px-4 py-2.5 rounded-xl border font-bold text-sm hover:border-amber-500 transition ${subBg}`}
            >
              Zurück zu Schritt 1 (Setup & Karts)
            </button>
          )}
        </div>
      </div>
    );
  }

  const activeEntriesCount = currentCard.entries.filter(isEntryActive).length;
  const displayedEntries = sortSessionEntries(currentCard, onlyActiveTransponders);

  const handleBestTimeChange = (driverId: number, val: string) => {
    const clean = val.replace(',', '.');
    const num = parseFloat(clean);
    const updated = currentCard.entries.map((e) =>
      e.driverId === driverId
        ? {
            ...e,
            bestTime: clean,
            transponderActive: (!isNaN(num) && num > 0) || e.transponderActive,
          }
        : e
    );
    onUpdateCard({ ...currentCard, entries: updated });
  };

  const handleManualKartChange = (driverId: number, newKartName: string) => {
    const targetDriver = currentCard.entries.find((e) => e.driverId === driverId);
    const otherDriverWithKart = currentCard.entries.find(
      (e) => e.kartName === newKartName && e.driverId !== driverId
    );

    const updated = currentCard.entries.map((e) => {
      if (e.driverId === driverId) {
        return { ...e, kartName: newKartName, manualKart: true };
      }
      if (otherDriverWithKart && e.driverId === otherDriverWithKart.driverId && targetDriver) {
        return { ...e, kartName: targetDriver.kartName, manualKart: true };
      }
      return e;
    });

    onUpdateCard({ ...currentCard, entries: updated });
    onAssignGroupKarts(
      currentCard.groupName,
      updated.map((e) => e.kartName)
    );
  };

  // KART -> FAHRER ZUWEISEN (Kart bleibt unveraendert, Runden & Bestzeit bleiben fest am KART!)
  const handleAssignDriverToKart = (targetKartName: string, chosenDriverId: number | null) => {
    const targetIdx = currentCard.entries.findIndex((e) => e.kartName === targetKartName);
    if (targetIdx < 0) return;
    const targetRow = currentCard.entries[targetIdx];

    // 1) Fahrer aus diesem Kart entfernen (Kart-Zeile & Live-Zeiten bleiben erhalten!)
    if (chosenDriverId === null) {
      const updated = currentCard.entries.map((e, idx) =>
        idx === targetIdx
          ? {
              ...e,
              driverId: -(idx + 1),
              driverName: '– Nicht zugewiesen –',
              unassigned: true,
              manualKart: false,
            }
          : e
      );
      onUpdateCard({ ...currentCard, entries: updated });
      return;
    }

    if (!isUnassignedEntry(targetRow) && targetRow.driverId === chosenDriverId) return;

    const otherIdx = currentCard.entries.findIndex(
      (e, idx) => idx !== targetIdx && !isUnassignedEntry(e) && e.driverId === chosenDriverId
    );

    if (otherIdx >= 0) {
      const otherRow = currentCard.entries[otherIdx];
      const targetWasUnassigned = isUnassignedEntry(targetRow);
      const updated = currentCard.entries.map((e, idx) => {
        if (idx === targetIdx) {
          return {
            ...e,
            driverId: otherRow.driverId,
            driverName: otherRow.driverName,
            unassigned: false,
            manualKart: true,
            isTeam: otherRow.isTeam,
            teamDrivers: otherRow.teamDrivers,
            activeTeamDriverIndex: otherRow.activeTeamDriverIndex,
            activeTeamDriver: otherRow.activeTeamDriver,
            swapCount: otherRow.swapCount,
            requiredSwaps: otherRow.requiredSwaps,
            swapHistory: otherRow.swapHistory,
          };
        }
        if (idx === otherIdx) {
          if (targetWasUnassigned) {
            return {
              ...e,
              driverId: -(idx + 1),
              driverName: '– Nicht zugewiesen –',
              unassigned: true,
              manualKart: false,
            };
          }
          return {
            ...e,
            driverId: targetRow.driverId,
            driverName: targetRow.driverName,
            unassigned: false,
            manualKart: true,
            isTeam: targetRow.isTeam,
            teamDrivers: targetRow.teamDrivers,
            activeTeamDriverIndex: targetRow.activeTeamDriverIndex,
            activeTeamDriver: targetRow.activeTeamDriver,
            swapCount: targetRow.swapCount,
            requiredSwaps: targetRow.requiredSwaps,
            swapHistory: targetRow.swapHistory,
          };
        }
        return e;
      });
      onUpdateCard({ ...currentCard, entries: updated });
      return;
    }

    // 2) Freier Fahrer aus dem Event wird diesem Kart zugewiesen (Zeiten bleiben am Kart!)
    const extDriver = allEventDrivers.find((d) => d.id === chosenDriverId);
    if (!extDriver) return;
    const updated = currentCard.entries.map((e, idx) =>
      idx === targetIdx
        ? {
            ...e,
            driverId: extDriver.id,
            driverName: extDriver.name,
            unassigned: false,
            manualKart: true,
          }
        : e
    );
    onUpdateCard({ ...currentCard, entries: updated });
  };



  const handleAssignLiveDetectedKart = (kartNum: string, chosenDriverId: number) => {
    const det = bridgeSnapshot.detected.find((d) => d.kartNum === kartNum);
    if (!det) return;
    const kartDisplayName = formatBridgeKartName(det.kartNum);

    const existingRow = currentCard.entries.find((e) => e.driverId === chosenDriverId);
    if (existingRow) {
      // Fahrer aus diesem Lauf uebernimmt das live erkannte Kart samt dessen Live-Zeiten
      const updated = currentCard.entries.map((e) =>
        e.driverId === chosenDriverId
          ? {
              ...e,
              kartName: kartDisplayName,
              manualKart: true,
              exactKartName: det.exactKartName || e.exactKartName,
              transponderId: det.transponderId || e.transponderId,
              funkId: det.funkId || e.funkId,
              laps: det.laps,
              bestTime: det.bestLap ? det.bestLap.toFixed(3) : e.bestTime,
              lastTime: det.lastLap ? det.lastLap.toFixed(3) : e.lastTime,
              transponderActive: true,
            }
          : e
      );
      onUpdateCard({ ...currentCard, entries: updated });
      return;
    }

    // Weiterer Fahrer aus dem Event -> neue Zeile fuer dieses Live-Kart anlegen
    const extDriver = allEventDrivers.find((d) => d.id === chosenDriverId);
    if (!extDriver) return;
    const newEntry = {
      driverId: extDriver.id,
      driverName: extDriver.name,
      kartName: kartDisplayName,
      manualKart: true,
      exactKartName: det.exactKartName,
      transponderId: det.transponderId,
      funkId: det.funkId,
      bestTime: det.bestLap ? det.bestLap.toFixed(3) : '',
      lastTime: det.lastLap ? det.lastLap.toFixed(3) : '',
      laps: det.laps,
      transponderActive: true,
    };
    onUpdateCard({ ...currentCard, entries: [...currentCard.entries, newEntry] });
  };



  const toggleKartLock = (driverId: number) => {
    const updated = currentCard.entries.map((e) =>
      e.driverId === driverId ? { ...e, manualKart: !e.manualKart } : e
    );
    onUpdateCard({ ...currentCard, entries: updated });
  };

  const toggleDriverActive = (driverId: number) => {
    const updated = currentCard.entries.map((e) =>
      e.driverId === driverId ? { ...e, transponderActive: !e.transponderActive } : e
    );
    onUpdateCard({ ...currentCard, entries: updated });
  };

  // Auto-Zuweisen: Verteilt die verfuegbaren Fahrer 1:1 auf die FESTEN Karts (Kart-Nummern bleiben stabil!)
  const assignSequentialKarts = () => {
    const assignedDrivers = currentCard.entries
      .filter((e) => !isUnassignedEntry(e))
      .map((e) => ({ id: e.driverId, name: e.driverName }));
    const assignedIds = new Set(assignedDrivers.map((d) => d.id));
    const driverPool = [
      ...assignedDrivers,
      ...allEventDrivers.filter((d) => !assignedIds.has(d.id)),
    ].slice(0, currentCard.entries.length);

    const updated = currentCard.entries.map((e, idx) => {
      const drv = driverPool[idx];
      if (!drv) return e;
      return {
        ...e,
        driverId: drv.id,
        driverName: drv.name,
        unassigned: false,
        manualKart: true,
      };
    });
    onUpdateCard({ ...currentCard, entries: updated });
  };

  // Fahrer auslosen: Lost die Fahrer zufaellig auf die FESTEN Karts aus (Kart-Nummern aendern sich NICHT!)
  const assignRandomKarts = () => {
    const assignedDrivers = currentCard.entries
      .filter((e) => !isUnassignedEntry(e))
      .map((e) => ({ id: e.driverId, name: e.driverName }));
    const assignedIds = new Set(assignedDrivers.map((d) => d.id));
    const driverPool = [
      ...assignedDrivers,
      ...allEventDrivers.filter((d) => !assignedIds.has(d.id)),
    ]
      .slice(0, currentCard.entries.length)
      .sort(() => Math.random() - 0.5);

    const updated = currentCard.entries.map((e, idx) => {
      const drv = driverPool[idx];
      if (!drv) return e;
      return {
        ...e,
        driverId: drv.id,
        driverName: drv.name,
        unassigned: false,
        manualKart: true,
      };
    });
    onUpdateCard({ ...currentCard, entries: updated });
  };

  // Zuweisungen leeren (nur vor Rennstart): Karts bleiben fest, Fahrer auf "-- waehlen --"
  const clearCardDriverAssignments = () => {
    const updated = currentCard.entries.map((e, idx) => ({
      ...e,
      driverId: -(idx + 1),
      driverName: '– Nicht zugewiesen –',
      unassigned: true,
      manualKart: false,
    }));
    onUpdateCard({ ...currentCard, entries: updated });
  };

  const handleQuickAddKart = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickKartInput.trim();
    if (!clean) return;
    onAddCustomKart(clean);
    setQuickKartInput('');
  };

  const handleNextCard = () => {
    if (activeCardIndex < cards.length - 1) {
      setActiveCardIndex(activeCardIndex + 1);
    } else {
      onGoToFinals();
    }
  };

  return (
    <div className="space-y-4">
      {!isOnTrack && (
        <div className="p-3.5 rounded-2xl border border-amber-500/50 bg-amber-500/15 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="font-bold text-amber-200 flex items-center">
            <Radio className="w-4 h-4 mr-2 text-amber-400 shrink-0" />
            <span>
              <strong>{isEvent2 ? 'EVENT 2' : 'EVENT 1'}</strong> befindet sich im Vorbereitungs-Modus (das andere Event ist gerade live mit KaRaS verbunden).
            </span>
          </div>
          <button
            type="button"
            onClick={onActivateOnTrack}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center shadow transition shrink-0"
          >
            <Radio className="w-3.5 h-3.5 mr-1.5" />
            Dieses Event jetzt auf die Bahn schalten
          </button>
        </div>
      )}

      {/* 2-Spalten-Layout: Übersichtliche Lauf-Liste links + Live-Anzeige & Kart-Zuweisung rechts */}
      <div className="grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)] gap-4 items-start">
        <RunOverviewSidebar
          darkMode={darkMode}
          eventMode={eventMode}
          sessionCards={cards}
          finalCards={finalCards}
          activeArea="live"
          activeCardIndex={activeCardIndex}
          activeFinalIndex={activeFinalIndex}
          onSelectSessionIndex={setActiveCardIndex}
          onSelectFinalIndex={onSelectFinalIndex}
          onOpenFinals={onGoToFinals}
        />

        {/* 2. Aktive Live-Karte */}
        <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm space-y-4 min-w-0 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-700/30">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  currentCard.karasState === 'waiting'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    : currentCard.karasState === 'running'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse'
                    : 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                }`}
              >
                {currentCard.karasState === 'waiting' && '⏳ Bereit / Wartet auf KaRaS Start'}
                {currentCard.karasState === 'running' && '🟢 KaRaS läuft • Live-Wertung'}
                {currentCard.karasState === 'stopped' && '🏁 Lauf beendet'}
              </span>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                📡 {activeEntriesCount}/{currentCard.entries.length} Transponder aktiv
              </span>
              {(() => {
                const activeDur =
                  currentCard.durationMinutes ??
                  bridgeSnapshot.raceDurationMin ??
                  (currentCard.kind === 'warmup' ? 5 : currentCard.kind === 'final' ? 15 : 10);
                const karasSynced =
                  bridgeOnline &&
                  bridgeSnapshot.raceMode !== 'laps' &&
                  bridgeSnapshot.raceDurationMin === activeDur;
                const durOptions = Array.from(
                  new Set([
                    1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 45, 60,
                    activeDur,
                    ...(bridgeSnapshot.raceDurationMin ? [bridgeSnapshot.raceDurationMin] : []),
                  ])
                ).sort((a, b) => a - b);

                return (
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs ${
                      karasSynced
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                        : subBg
                    }`}
                  >
                    <Timer
                      className={`w-3.5 h-3.5 shrink-0 ${
                        karasSynced ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    />
                    <span className="text-[11px] font-bold opacity-80">
                      {bridgeOnline && bridgeSnapshot.raceMode === 'laps' && bridgeSnapshot.targetLaps
                        ? `KaRaS: ${bridgeSnapshot.targetLaps} Rd`
                        : 'Fahrzeit:'}
                    </span>
                    <select
                      value={activeDur}
                      onChange={(e) =>
                        onUpdateCard({
                          ...currentCard,
                          durationMinutes: Math.max(1, Number(e.target.value) || 10),
                        })
                      }
                      className={`bg-transparent font-mono font-black focus:outline-none cursor-pointer ${
                        karasSynced ? 'text-emerald-300' : 'text-amber-400'
                      }`}
                      title="Wird beim Start automatisch aus KaRaS uebernommen (oder manuell waehlbar)"
                    >
                      {durOptions.map((m) => (
                        <option key={m} value={m} className="bg-[#161B22] text-white">
                          {m} Min
                        </option>
                      ))}
                    </select>
                    {karasSynced && (
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/25 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                        KaRaS
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            <h2 className="text-xl sm:text-2xl font-black mt-1.5">{currentCard.title}</h2>
            <p className="text-xs opacity-70">{currentCard.subtitle}</p>
            {karasRemoteStatus && (
              <p className="text-[11px] font-bold text-sky-400 mt-1">
                ⌨️ {karasRemoteStatus}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPoll(!autoPoll)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center ${
                autoPoll && isOnTrack
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                  : subBg
              }`}
            >
              <Radio className="w-4 h-4 mr-1.5" />
              KaRaS {autoPoll ? (bridgeOnline ? 'Online' : 'Suche...') : 'Aus'}
            </button>

            <button
              type="button"
              onClick={() => setKarasRemoteEnabled(!karasRemoteEnabled)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center transition ${
                karasRemoteEnabled
                  ? 'bg-sky-500/20 border-sky-500/60 text-sky-300'
                  : subBg
              }`}
              title="Wenn aktiv, sendet Starten/Stopp automatisch F5/F6 + Enter an KaRaS (Linux xdotool)"
            >
              <Keyboard className="w-4 h-4 mr-1.5" />
              KaRaS F5/F6: {karasRemoteEnabled ? 'AN' : 'AUS'}
            </button>

            {currentCard.karasState === 'waiting' && (
              <button
                type="button"
                onClick={onTriggerStart}
                disabled={!isOnTrack}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center shadow transition"
              >
                <Play className="w-4 h-4 mr-1 fill-current" />
                Starten
              </button>
            )}

            {currentCard.karasState === 'running' && (
              <>
                {uiMode === 'pro' && (
                  <button
                    type="button"
                    onClick={onSimulatePass}
                    disabled={!isOnTrack}
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center"
                  >
                    <Zap className="w-4 h-4 mr-1" /> + Test-Impuls
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTriggerStop}
                  disabled={!isOnTrack}
                  className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-black text-xs flex items-center shadow"
                >
                  <Square className="w-4 h-4 mr-1 fill-white" />
                  Stopp
                </button>
              </>
            )}

            {currentCard.karasState === 'stopped' && (() => {
              const hasData = currentCard.entries.some(
                (e) => e.laps > 0 || (e.bestTime && parseFloat(e.bestTime) > 0)
              );
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasData && !window.confirm('Lauf wirklich zurücksetzen? Bisherige Zeiten in diesem Lauf werden geleert.')) {
                        return;
                      }
                      if (onTriggerReset) {
                        onTriggerReset();
                      } else {
                        onUpdateCard({
                          ...currentCard,
                          karasState: 'waiting',
                          entries: currentCard.entries.map((e) => ({
                            ...e,
                            laps: 0,
                            bestTime: '',
                            lastTime: '',
                            transponderActive: false,
                          })),
                        });
                      }
                    }}
                    disabled={!isOnTrack}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center transition disabled:opacity-40 ${subBg} hover:border-amber-500`}
                    title="Lauf wieder auf Bereit setzen"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
                    Bereit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasData && !window.confirm('Lauf wirklich neu starten?')) {
                        return;
                      }
                      if (hasData) {
                        onUpdateCard({
                          ...currentCard,
                          karasState: 'waiting',
                          entries: currentCard.entries.map((e) => ({
                            ...e,
                            laps: 0,
                            bestTime: '',
                            lastTime: '',
                            transponderActive: false,
                          })),
                        });
                      }
                      onTriggerStart();
                    }}
                    disabled={!isOnTrack}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center shadow transition"
                  >
                    <Play className="w-4 h-4 mr-1 fill-current" />
                    {hasData ? 'Neu starten' : 'Starten'}
                  </button>
                </>
              );
            })()}
          </div>
        </div>

        {/* 3. Ansichts- & Steuerleiste */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className={`inline-flex rounded-xl border p-0.5 text-xs ${subBg}`}>
              <button
                type="button"
                onClick={() => setOnlyActiveTransponders(false)}
                className={`px-3 py-1.5 rounded-lg font-black flex items-center transition ${
                  !onlyActiveTransponders ? accentBtn : 'opacity-70 hover:opacity-100'
                }`}
              >
                <Users className="w-3.5 h-3.5 mr-1.5" />
                Alle Fahrer ({currentCard.entries.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyActiveTransponders(true)}
                className={`px-3 py-1.5 rounded-lg font-black flex items-center transition ${
                  onlyActiveTransponders
                    ? 'bg-emerald-500 text-slate-950'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                {onlyActiveTransponders ? (
                  <Eye className="w-3.5 h-3.5 mr-1.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 mr-1.5" />
                )}
                Nur erfasste ({activeEntriesCount})
              </button>
            </div>


          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={assignSequentialKarts}
              className="px-2.5 py-1.5 rounded-xl text-xs font-black border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 flex items-center transition"
              title="Fahrer automatisch 1:1 auf die festen Karts setzen"
            >
              <ListOrdered className="w-3.5 h-3.5 mr-1" />
              Auto-Zuweisen
            </button>
            <button
              type="button"
              onClick={assignRandomKarts}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center hover:border-amber-500 transition ${subBg}`}
              title="Fahrer zufällig auf die festen Karts auslosen"
            >
              <Shuffle className="w-3.5 h-3.5 mr-1 text-amber-500" />
              Fahrer auslosen
            </button>
            {currentCard.karasState === 'waiting' && (
              <button
                type="button"
                onClick={clearCardDriverAssignments}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center hover:border-rose-500 hover:text-rose-300 transition ${subBg}`}
                title="Fahrer-Zuweisungen leeren (Kart-Nummern bleiben fest stehen)"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                Leeren
              </button>
            )}

            <form onSubmit={handleQuickAddKart} className="flex items-center gap-1">
              <input
                type="text"
                value={quickKartInput}
                onChange={(e) => setQuickKartInput(e.target.value)}
                placeholder="+ Ersatzkart"
                className={`w-28 px-2.5 py-1.5 rounded-xl border text-xs font-bold focus:outline-none focus:border-amber-500 ${subBg}`}
              />
              <button
                type="submit"
                disabled={!quickKartInput.trim()}
                className={`px-2 py-1.5 rounded-xl text-xs font-black disabled:opacity-40 flex items-center ${accentBtn}`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Einheitlicher KaRaS Live-Streifen (jederzeit an-/abschaltbar) */}
        <KarasLiveStrip
          darkMode={darkMode}
          bridgeOnline={bridgeOnline}
          bridgeSnapshot={bridgeSnapshot}
          showKarasNames={showKarasNames}
          onToggleShowKarasNames={onToggleShowKarasNames}
          onOpenTransponderInspector={onOpenTransponderInspector}
          compact
        />

        {/* Live erkannte Karts auf der Bahn, denen noch kein Fahrer zugeordnet ist */}
        {unassignedLiveKarts.length > 0 && (
          <div className="p-3.5 rounded-2xl border border-amber-500/60 bg-amber-500/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-black text-amber-300 flex items-center gap-2">
                <Radio className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
                <span>
                  {unassignedLiveKarts.length}{' '}
                  {unassignedLiveKarts.length === 1
                    ? 'Kart live auf der Bahn noch ohne Fahrer-Zuweisung'
                    : 'Karts live auf der Bahn noch ohne Fahrer-Zuweisung'}
                </span>
              </div>
              <span className="text-[11px] opacity-75">
                Fahrer wählen → übernimmt sofort die Live-Runden & Zeiten dieses Karts
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {unassignedLiveKarts.map((det) => {
                const kartLabel = formatBridgeKartName(det.kartNum);
                return (
                  <div
                    key={`unassigned-${det.kartNum}`}
                    className={`p-2.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 ${subBg}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-mono font-black text-xs shrink-0">
                          {kartLabel}
                        </span>
                        <span className="text-xs font-mono font-bold text-emerald-400">
                          {det.laps} Rd • {det.bestLap ? `${det.bestLap.toFixed(3)}s` : 'erfasst'}
                        </span>
                      </div>
                      {det.exactKartName && (
                        <div className="text-[11px] opacity-70 truncate mt-0.5">
                          {det.exactKartName}
                        </div>
                      )}
                    </div>

                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const chosenId = parseInt(e.target.value, 10);
                        if (!isNaN(chosenId)) {
                          handleAssignLiveDetectedKart(det.kartNum, chosenId);
                        }
                        e.target.value = '';
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-500/60 bg-[#161B22] text-amber-200 text-xs font-black cursor-pointer focus:outline-none focus:border-amber-400 min-w-[175px]"
                    >
                      <option value="">Fahrer diesem Kart zuweisen…</option>
                      {currentCard.entries.some((ent) => !isUnassignedEntry(ent)) && (
                        <optgroup label="Fahrer in diesem Lauf">
                          {currentCard.entries
                            .filter((ent) => !isUnassignedEntry(ent))
                            .map((ent) => (
                              <option key={`ua-c-${ent.driverId}`} value={ent.driverId}>
                                {ent.driverName} (bisher {ent.kartName})
                              </option>
                            ))}
                        </optgroup>
                      )}
                      {extraEventDrivers.length > 0 && (
                        <optgroup label="Weitere Fahrer im Event (+ hinzufügen)">
                          {extraEventDrivers.map((d) => (
                            <option key={`ua-e-${d.id}`} value={d.id}>
                              + {d.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Wertungstabelle (KART-FIRST: Kart links -> Fahrer rechts zuweisbar!) */}
        {displayedEntries.length === 0 ? (
          <div className={`p-10 rounded-2xl border border-dashed text-center ${subBg}`}>
            <Radio className="w-10 h-10 mx-auto mb-2 text-amber-500 animate-pulse" />
            <h3 className="text-base font-black">
              Warte auf ersten Transponder-Impuls an der Ziellinie...
            </h3>
            <p className="text-xs opacity-70 mt-1">
              Schalte oben auf „Alle Fahrer“, um schon vor dem Start jedem Kart seinen Fahrer zuzuweisen.
            </p>
            <button
              type="button"
              onClick={() => setOnlyActiveTransponders(false)}
              className={`mt-4 px-4 py-2 rounded-xl font-black text-xs ${accentBtn}`}
            >
              Alle Karts & Fahrer-Zuweisung einblenden
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-700/30">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className={`border-b border-slate-700/40 text-xs uppercase ${subBg}`}>
                  <th className="p-3 w-14 text-center">Pos</th>
                  <th className="p-3 w-48">Kart (Bahn)</th>
                  <th className="p-3 min-w-[240px]">
                    {currentCard.entries.some((e) => e.isTeam)
                      ? 'Team im Kart (Zuweisbar)'
                      : 'Fahrer im Kart (Zuweisbar)'}
                  </th>
                  {currentCard.entries.some((e) => e.isTeam) && (
                    <th className="p-3 min-w-[265px]">Aktueller Fahrer & Wechsel</th>
                  )}
                  {showTransponderDetails && (
                    <th className="p-3 min-w-[205px]">
                      KaRaS-Name & Transponder-ID
                    </th>
                  )}
                  <th className="p-3 text-center w-16">Rnd</th>
                  <th className="p-3 text-center w-24">Letzte Rd.</th>
                  <th className="p-3 text-right w-32">Bestzeit [s]</th>
                  <th className="p-3 text-center w-14">Aktiv</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/25">
                {displayedEntries.map((entry, idx) => {
                  const active = isEntryActive(entry);
                  const isLocked = Boolean(entry.manualKart);
                  const isKidsKart = entry.kartName.startsWith('Kids');
                  const kartNum = normalizeBridgeKartKey(entry.kartName);
                  const liveDet = detectedByKart[kartNum];
                  const catDet = catalogByKart[kartNum];

                  const exactName =
                    entry.exactKartName ||
                    liveDet?.exactKartName ||
                    catDet?.exactKartName ||
                    '–';
                  const tpId =
                    entry.transponderId ||
                    liveDet?.transponderId ||
                    catDet?.transponderId ||
                    '–';
                  const funkId =
                    entry.funkId || liveDet?.funkId || catDet?.funkId || '–';
                  const isLiveDetected = Boolean(liveDet || entry.transponderActive);

                  return (
                    <tr
                      key={entry.kartName}
                      className={`transition ${
                        active ? 'bg-emerald-500/[0.04]' : ''
                      } hover:bg-amber-500/5`}
                    >
                      {/* 1. POSITION */}
                      <td className="p-2.5 text-center font-black">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-black ${
                            idx === 0 && entry.bestTime ? accentBtn : subBg
                          }`}
                        >
                          P{idx + 1}
                        </span>
                      </td>

                      {/* 2. KART (Anker links — mit Live-Statuspunkt, Ersatzkart-Wahl & Schloss) */}
                      <td className="p-2.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              isLiveDetected
                                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                                : 'bg-slate-600'
                            }`}
                            title={isLiveDetected ? 'Transponder aktiv' : 'Noch kein Signal'}
                          />
                          <select
                            value={entry.kartName}
                            onChange={(e) =>
                              handleManualKartChange(entry.driverId, e.target.value)
                            }
                            title="Kart-Nummer (bei Ersatzkart hier umschalten)"
                            className={`flex-1 min-w-[104px] px-2.5 py-2 rounded-xl border font-mono font-black text-xs sm:text-sm cursor-pointer focus:outline-none focus:border-amber-500 ${
                              isKidsKart
                                ? 'border-sky-400/70 bg-sky-500/20 text-sky-300'
                                : isLocked
                                ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                                : darkMode
                                ? 'border-slate-700 bg-[#0D1117] text-slate-100'
                                : 'border-slate-300 bg-slate-100 text-slate-900'
                            }`}
                          >
                            {activeKarts.map((k) => {
                              const occupiedBy = currentCard.entries.find(
                                (other) =>
                                  other.kartName === k.name &&
                                  other.driverId !== entry.driverId
                              );
                              return (
                                <option
                                  key={k.id}
                                  value={k.name}
                                  className="bg-[#161B22] text-white"
                                >
                                  {k.name}
                                  {occupiedBy ? ` (⇄ ${occupiedBy.driverName})` : ''}
                                </option>
                              );
                            })}
                            {entry.kartName &&
                              !activeKarts.some((k) => k.name === entry.kartName) && (
                                <option
                                  value={entry.kartName}
                                  className="bg-[#161B22] text-white"
                                >
                                  {entry.kartName}
                                </option>
                              )}
                          </select>

                          <button
                            type="button"
                            onClick={() => toggleKartLock(entry.driverId)}
                            title={
                              isLocked
                                ? 'Zuweisung fixiert – Klick zum Entsperren'
                                : 'Zuweisung sperren'
                            }
                            className={`p-2 rounded-xl border transition shrink-0 ${
                              isLocked
                                ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                                : 'border-slate-700/60 opacity-45 hover:opacity-100'
                            }`}
                          >
                            {isLocked ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 3. FAHRER IM KART (Zuweisung an dieses Kart + Direkt-Umbenennen!) */}
                      <td className="p-2.5">
                        {!isUnassignedEntry(entry) && editingDriverId === entry.driverId ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editNameDraft}
                              autoFocus
                              onChange={(e) => setEditNameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineRename();
                                if (e.key === 'Escape') setEditingDriverId(null);
                              }}
                              className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border text-sm font-bold focus:outline-none focus:border-amber-500 ${subBg}`}
                            />
                            <button
                              type="button"
                              onClick={commitInlineRename}
                              className="p-2 rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 shrink-0"
                              title="Namen speichern"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingDriverId(null)}
                              className="p-2 rounded-xl bg-slate-700 text-white hover:bg-slate-600 shrink-0"
                              title="Abbrechen"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={isUnassignedEntry(entry) ? '' : String(entry.driverId)}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (!raw) {
                                  handleAssignDriverToKart(entry.kartName, null);
                                  return;
                                }
                                const chosenId = parseInt(raw, 10);
                                if (!isNaN(chosenId)) {
                                  handleAssignDriverToKart(entry.kartName, chosenId);
                                }
                              }}
                              title={`Fahrer für ${entry.kartName} zuweisen (Runden & Zeiten bleiben am Kart!)`}
                              className={`flex-1 min-w-[165px] px-3 py-2 rounded-xl border font-black text-sm cursor-pointer focus:outline-none focus:border-amber-500 ${
                                isUnassignedEntry(entry)
                                  ? darkMode
                                    ? 'border-dashed border-amber-500/60 bg-[#0D1117] text-amber-300'
                                    : 'border-dashed border-amber-500 bg-amber-50 text-amber-900'
                                  : darkMode
                                  ? 'border-slate-700 bg-[#0D1117] text-slate-100'
                                  : 'border-slate-300 bg-slate-50 text-slate-900'
                              }`}
                            >
                              <option value="" className="bg-[#161B22] text-slate-400">
                                – Fahrer wählen –
                              </option>
                              {!entry.isTeam && extraEventDrivers.length > 0 && (
                                <optgroup label="Noch nicht zugewiesen / Event-Fahrer">
                                  {extraEventDrivers.map((ext) => (
                                    <option
                                      key={`ext-${ext.id}`}
                                      value={ext.id}
                                      className="bg-[#161B22] text-emerald-300"
                                    >
                                      #{ext.id} {ext.name}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {currentCard.entries.some((c) => !isUnassignedEntry(c)) && (
                                <optgroup label="Bereits im Lauf (Tausch)">
                                  {currentCard.entries
                                    .filter((cand) => !isUnassignedEntry(cand))
                                    .map((cand) => (
                                      <option
                                        key={`cur-${cand.driverId}`}
                                        value={cand.driverId}
                                        className="bg-[#161B22] text-white"
                                      >
                                        {cand.driverName}
                                        {cand.driverId !== entry.driverId
                                          ? ` (⇄ ${cand.kartName})`
                                          : ''}
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                            </select>

                            {!isUnassignedEntry(entry) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDriverId(entry.driverId);
                                  setEditNameDraft(entry.driverName);
                                }}
                                title="Fahrernamen direkt umbenennen"
                                className="p-2 rounded-xl border border-slate-700/60 opacity-65 hover:opacity-100 hover:border-amber-500 hover:text-amber-400 transition shrink-0"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      {currentCard.entries.some((e) => e.isTeam) && (
                        <td className="p-2.5">
                          {entry.isTeam ? (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <select
                                  value={entry.activeTeamDriverIndex ?? 0}
                                  onChange={(e) =>
                                    onTeamSwap(
                                      currentCard.id,
                                      entry.driverId,
                                      parseInt(e.target.value, 10)
                                    )
                                  }
                                  title="Aktuellen Fahrer im Kart wählen (zählt als Wechsel)"
                                  className={`px-2 py-1.5 rounded-lg border text-xs font-black cursor-pointer focus:outline-none focus:border-emerald-500 ${subBg}`}
                                >
                                  {(entry.teamDrivers && entry.teamDrivers.length > 0
                                    ? entry.teamDrivers
                                    : [entry.driverName]
                                  ).map((drvName, idx2) => (
                                    <option
                                      key={`${entry.driverId}-td-${idx2}`}
                                      value={idx2}
                                      className="bg-[#161B22] text-white"
                                    >
                                      {drvName}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  onClick={() => onTeamSwap(currentCard.id, entry.driverId)}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1 shadow-sm transition active:scale-95"
                                  title="Auf nächsten Team-Fahrer wechseln & Wechsel-Zähler +1"
                                >
                                  <Repeat className="w-3.5 h-3.5" />
                                  + Wechsel
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    onAdjustTeamSwapCount(currentCard.id, entry.driverId, -1)
                                  }
                                  disabled={(entry.swapCount ?? 0) <= 0}
                                  className={`p-1.5 rounded-lg border disabled:opacity-30 hover:border-rose-400 ${subBg}`}
                                  title="Wechsel-Zähler um 1 korrigieren"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                {(() => {
                                  const sw = entry.swapCount ?? 0;
                                  const req = entry.requiredSwaps ?? 0;
                                  const done = req > 0 && sw >= req;
                                  const noneYet = sw === 0;
                                  return (
                                    <span
                                      className={`px-2 py-0.5 rounded-md font-mono font-black border inline-flex items-center gap-1 ${
                                        done
                                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                          : noneYet
                                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                                          : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                      }`}
                                    >
                                      {done ? (
                                        <CheckCircle2 className="w-3 h-3" />
                                      ) : noneYet ? (
                                        <AlertTriangle className="w-3 h-3" />
                                      ) : (
                                        <Repeat className="w-3 h-3" />
                                      )}
                                      {req > 0
                                        ? done
                                          ? `${sw}/${req} Wechsel erfüllt`
                                          : noneYet
                                          ? `Noch kein Wechsel (0/${req})`
                                          : `${sw}/${req} Wechsel`
                                        : noneYet
                                        ? 'Noch nicht gewechselt (0x)'
                                        : `${sw}x gewechselt`}
                                    </span>
                                  );
                                })()}

                                {entry.swapHistory && entry.swapHistory.length > 0 && (
                                  <span className="opacity-70 font-mono truncate max-w-[200px]">
                                    Letzter: Rd.{entry.swapHistory[entry.swapHistory.length - 1].atLap} (
                                    {entry.swapHistory[entry.swapHistory.length - 1].toDriver})
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs opacity-45">Einzelfahrer</span>
                          )}
                        </td>
                      )}

                      {showTransponderDetails && (
                        <td className="p-2.5">
                          <div className="space-y-1">
                            <div className="font-bold text-xs sm:text-sm flex items-center gap-1.5">
                              <span
                                className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                                  isLiveDetected ? 'bg-emerald-400' : 'bg-slate-600'
                                }`}
                              />
                              <span className={isLiveDetected ? 'text-white' : 'opacity-70'}>
                                {exactName}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                              <span
                                className={`px-1.5 py-0.5 rounded border ${
                                  isLiveDetected
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                                    : 'bg-slate-800/70 border-slate-700 text-slate-400'
                                }`}
                              >
                                ID: {tpId}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded border ${
                                  isLiveDetected
                                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 font-bold'
                                    : 'bg-slate-800/70 border-slate-700 text-slate-400'
                                }`}
                              >
                                Funk: {funkId}
                              </span>
                            </div>
                          </div>
                        </td>
                      )}

                      <td className="p-2.5 text-center font-mono font-black text-base">
                        {entry.laps}
                      </td>
                      <td className="p-2.5 text-center font-mono text-xs sm:text-sm opacity-80">
                        {entry.lastTime ? `${entry.lastTime} s` : active ? 'Aktiv' : '–'}
                      </td>
                      <td className="p-2.5 text-right">
                        <input
                          type="text"
                          placeholder="00.000"
                          value={entry.bestTime}
                          onChange={(e) =>
                            handleBestTimeChange(entry.driverId, e.target.value)
                          }
                          className={`w-28 px-2.5 py-1.5 rounded-lg border text-right font-mono font-black text-sm sm:text-base text-amber-400 focus:outline-none focus:border-amber-500 ${subBg}`}
                        />
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleDriverActive(entry.driverId)}
                          title="Fahrer manuell als aktiv/inaktiv markieren"
                          className={`p-1.5 rounded-lg border transition ${
                            active
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'border-slate-700 opacity-40 hover:opacity-100'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-4 border-t border-slate-700/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPrintCurrentCard}
              className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm border flex items-center hover:border-amber-500 transition ${subBg}`}
            >
              <Printer className="w-4 h-4 mr-2 text-amber-500" />
              Diesen Lauf drucken (A4)
            </button>
            {onPrintQualiTotal && (
              <button
                type="button"
                onClick={onPrintQualiTotal}
                className="px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm border border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500 hover:text-slate-950 flex items-center transition"
                title="Kombinierte Gesamtauswertung aller Qualifying-Gruppen inkl. Final-Startaufstellung drucken"
              >
                <ListOrdered className="w-4 h-4 mr-2" />
                Quali-Gesamtwertung (A4)
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleNextCard}
            className={`px-6 py-3 rounded-xl font-black text-xs sm:text-sm shadow-lg flex items-center transition ${accentBtn}`}
          >
            <span>
              {activeCardIndex < cards.length - 1
                ? 'Weiter zum nächsten Lauf'
                : 'Qualifying abschließen & Finale berechnen'}
            </span>
            <ArrowRight className="w-4 h-4 ml-2" />
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
