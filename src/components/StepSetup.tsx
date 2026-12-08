// src/components/StepSetup.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Users,
  Wrench,
  Play,
  ShieldAlert,
  Minus,
  Plus,
  Grid,
  Smartphone,
  Copy,
  Check,
  ExternalLink,
  QrCode,
  Layers,
  UserPlus,
  Trash2,
  List,
  FileText,
  Shuffle,
  ListOrdered,
  RotateCcw,
  Repeat,
  Pencil,
  X,
  Timer,
  ArrowRight,
  ArrowLeftRight,
} from 'lucide-react';
import {
  EventMode,
  EventSlotId,
  FleetType,
  KarasBridgeSnapshot,
  KartAssignmentMode,
  KartItem,
  RaceGroup,
  RaceTeam,
  UiExperienceMode,
} from '../types/kart';
import KarasLiveStrip from './KarasLiveStrip';
import { normalizeBridgeKartKey } from '../hooks/useKarasBridge';
import { QrCodeSvg } from './QrCodeModal';

interface StepSetupProps {
  darkMode: boolean;
  slotId: EventSlotId;
  eventName: string;
  setEventName: (v: string) => void;
  eventMode: EventMode;
  setEventMode: (m: EventMode) => void;
  hasWarmup: boolean;
  setHasWarmup: (v: boolean) => void;
  gpQualiCount: number;
  setGpQualiCount: (n: number) => void;
  maxTrackKarts: number;
  setMaxTrackKarts: (n: number) => void;
  fleetType: FleetType;
  onFleetChange: (t: FleetType) => void;
  onToggleJuniorFleetAddon: () => void;
  karts: KartItem[];
  onToggleKart: (id: number) => void;
  onAddCustomKart: (name: string) => void;
  onRemoveCustomKart: (id: number) => void;
  rawDriversText: string;
  setRawDriversText: (v: string) => void;
  groups: RaceGroup[];
  manualDriverKarts: Record<number, string>;
  onAssignDriverKart: (groupName: string, driverId: number, kartName: string) => void;
  onClearDriverKart: (driverId: number) => void;
  onClearAllManualDriverKarts: () => void;
  onAssignGroupKarts: (groupName: string, karts: string[]) => void;
  onInitializeSessions: () => void;
  onOpenRotationBoard: () => void;
  onOpenQrModal: () => void;
  mobileUrl?: string;
  mainUrl?: string;
  uiMode?: UiExperienceMode;
  teams?: RaceTeam[];
  onUpdateTeams?: (teams: RaceTeam[]) => void;
  requiredSwaps?: number;
  setRequiredSwaps?: (n: number) => void;
  teamDurationMin?: number;
  setTeamDurationMin?: (n: number) => void;
  bridgeOnline?: boolean;
  bridgeSnapshot?: KarasBridgeSnapshot;
  showKarasNames?: boolean;
  onToggleShowKarasNames?: () => void;
  onOpenTransponderInspector?: () => void;
  onRenameDriver?: (driverId: number, newName: string) => void;
  kartAssignmentMode?: KartAssignmentMode;
  onSetKartAssignmentMode?: (mode: KartAssignmentMode) => void;
  onAssignDriverToKartSlot?: (groupName: string, kartName: string, driverId: number | null) => void;
  onAutoAssignGroup?: (groupName: string) => void;
  onShuffleGroupDrivers?: (groupName: string) => void;
  onClearGroupAssignments?: (groupName: string) => void;
  onRemoveDriverAtIndex?: (idx: number) => void;
  manualDriverGroups?: Record<number, number>;
  onMoveDriverToGroup?: (driverId: number, targetGroupIndex: number) => void;
  onResetManualGroups?: () => void;
}

export default function StepSetup({
  darkMode,
  slotId,
  eventName,
  setEventName,
  eventMode,
  setEventMode,
  hasWarmup,
  setHasWarmup,
  gpQualiCount,
  setGpQualiCount,
  maxTrackKarts,
  setMaxTrackKarts,
  fleetType,
  onFleetChange,
  onToggleJuniorFleetAddon,
  karts,
  onToggleKart,
  onAddCustomKart,
  onRemoveCustomKart,
  rawDriversText,
  setRawDriversText,
  groups,
  manualDriverKarts,
  onAssignDriverKart,
  onClearDriverKart,
  onClearAllManualDriverKarts,
  onAssignGroupKarts,
  onInitializeSessions,
  onOpenRotationBoard,
  onOpenQrModal,
  mobileUrl = 'http://localhost:3000/mobile',
  mainUrl = 'http://localhost:3000',
  uiMode = 'pro',
  teams = [],
  onUpdateTeams,
  requiredSwaps = 2,
  setRequiredSwaps,
  teamDurationMin = 30,
  setTeamDurationMin,
  bridgeOnline = false,
  bridgeSnapshot,
  showKarasNames = true,
  onToggleShowKarasNames,
  onOpenTransponderInspector,
  onRenameDriver,
  kartAssignmentMode = 'manual',
  onSetKartAssignmentMode,
  onAssignDriverToKartSlot,
  onAutoAssignGroup,
  onShuffleGroupDrivers,
  onClearGroupAssignments,
  onRemoveDriverAtIndex,
  manualDriverGroups = {},
  onMoveDriverToGroup,
  onResetManualGroups,
}: StepSetupProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const [driverInputMode, setDriverInputMode] = useState<'list' | 'text'>('list');
  const [newDriverName, setNewDriverName] = useState<string>('');
  const [newCustomKartName, setNewCustomKartName] = useState<string>('');
  const [newTeamName, setNewTeamName] = useState<string>('');
  const [newTeamDriverDrafts, setNewTeamDriverDrafts] = useState<Record<number, string>>({});
  const [editingDriverId, setEditingDriverId] = useState<number | null>(null);
  const [editDriverDraft, setEditDriverDraft] = useState<string>('');
  const [editingListIdx, setEditingListIdx] = useState<number | null>(null);
  const [editListDraft, setEditListDraft] = useState<string>('');
  const [kartPoolHint, setKartPoolHint] = useState<Record<string, string>>({});

  const commitListRename = (idx: number) => {
    const clean = editListDraft.trim();
    if (clean) {
      if (onRenameDriver) {
        onRenameDriver(idx + 1, clean);
      } else {
        const nextLines = driverLines.map((n, i) => (i === idx ? clean : n));
        setRawDriversText(nextLines.join('\n'));
      }
    }
    setEditingListIdx(null);
    setEditListDraft('');
  };

  const karasNameByKart = React.useMemo(() => {
    const map: Record<string, string> = {};
    if (!bridgeSnapshot) return map;
    bridgeSnapshot.catalog.forEach((c) => {
      if (!map[c.kartNum]) map[c.kartNum] = c.exactKartName;
    });
    bridgeSnapshot.detected.forEach((d) => {
      map[d.kartNum] = d.exactKartName;
    });
    return map;
  }, [bridgeSnapshot]);

  const handleAddTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTeams) return;
    const clean = newTeamName.trim() || `Team ${teams.length + 1}`;
    const nextId = teams.reduce((m, t) => Math.max(m, t.id), 0) + 1;
    onUpdateTeams([
      ...teams,
      {
        id: nextId,
        name: clean,
        drivers: ['Fahrer 1', 'Fahrer 2'],
        activeDriverIndex: 0,
        swapCount: 0,
        swapHistory: [],
      },
    ]);
    setNewTeamName('');
  };

  const handleRenameTeam = (teamId: number, name: string) => {
    if (!onUpdateTeams) return;
    onUpdateTeams(teams.map((t) => (t.id === teamId ? { ...t, name } : t)));
  };

  const handleRemoveTeam = (teamId: number) => {
    if (!onUpdateTeams) return;
    onUpdateTeams(teams.filter((t) => t.id !== teamId));
  };

  const handleAddDriverToTeam = (teamId: number) => {
    if (!onUpdateTeams) return;
    const raw = (newTeamDriverDrafts[teamId] || '').trim();
    if (!raw) return;
    onUpdateTeams(
      teams.map((t) =>
        t.id === teamId ? { ...t, drivers: [...t.drivers, raw] } : t
      )
    );
    setNewTeamDriverDrafts((prev) => ({ ...prev, [teamId]: '' }));
  };

  const handleRenameTeamSubDriver = (teamId: number, idx: number, val: string) => {
    if (!onUpdateTeams) return;
    onUpdateTeams(
      teams.map((t) =>
        t.id === teamId
          ? { ...t, drivers: t.drivers.map((d, i) => (i === idx ? val : d)) }
          : t
      )
    );
  };

  const handleRemoveDriverFromTeam = (teamId: number, idx: number) => {
    if (!onUpdateTeams) return;
    onUpdateTeams(
      teams.map((t) => {
        if (t.id !== teamId) return t;
        const nextDrivers = t.drivers.filter((_, i) => i !== idx);
        const safeDrivers = nextDrivers.length > 0 ? nextDrivers : ['Fahrer 1'];
        return {
          ...t,
          drivers: safeDrivers,
          activeDriverIndex: Math.min(t.activeDriverIndex, safeDrivers.length - 1),
        };
      })
    );
  };

  const handleSetTeamStartDriver = (teamId: number, idx: number) => {
    if (!onUpdateTeams) return;
    onUpdateTeams(
      teams.map((t) => (t.id === teamId ? { ...t, activeDriverIndex: idx } : t))
    );
  };

  const isEvent2 = slotId === 'event2';

  const cardBg = darkMode
    ? 'bg-[#161B22] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const subBg = darkMode
    ? 'bg-[#0D1117] border-slate-700/80 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  const accentBadge = isEvent2
    ? 'bg-sky-500 text-slate-950'
    : 'bg-amber-500 text-slate-950';
  const accentBtn = isEvent2
    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
    : 'bg-amber-500 hover:bg-amber-400 text-slate-950';
  const accentBorderActive = isEvent2
    ? 'border-sky-400 bg-sky-500/15 ring-2 ring-sky-500/30'
    : 'border-amber-500 bg-amber-500/15 ring-2 ring-amber-500/30';

  const adultKarts = karts.filter(
    (k) => k.category === 'adult' || (!k.category && !k.name.startsWith('Kids'))
  );
  const juniorKarts = karts.filter(
    (k) => k.category === 'junior' || k.name.startsWith('Kids')
  );
  const customKarts = karts.filter((k) => k.category === 'custom');

  const activeKarts = karts.filter((k) => k.active);
  const activeKartsCount = activeKarts.length;
  const activeAdultCount = adultKarts.filter((k) => k.active).length;
  const activeJuniorCount = juniorKarts.filter((k) => k.active).length;
  const anyJuniorActive = activeJuniorCount > 0;

  const driverLines = rawDriversText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const totalDriversCount = eventMode === 'team' ? teams.length : driverLines.length;
  const manualCount = Object.keys(manualDriverKarts).length;

  const handleMaxKartsChange = (val: number) => {
    const clamped = Math.max(1, Math.min(25, val || 1));
    setMaxTrackKarts(clamped);
  };

  const handleCopyMobileUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(mobileUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleAddSingleDriver = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newDriverName.trim();
    if (!clean) return;
    const updated = [...driverLines, clean].join('\n');
    setRawDriversText(updated);
    setNewDriverName('');
  };

  const handleRemoveDriverLine = (idx: number) => {
    if (onRemoveDriverAtIndex) {
      onRemoveDriverAtIndex(idx);
      return;
    }
    const updated = driverLines.filter((_, i) => i !== idx).join('\n');
    setRawDriversText(updated);
  };

  const handleAddKartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCustomKartName.trim();
    if (!clean) return;
    onAddCustomKart(clean);
    setNewCustomKartName('');
  };

  // Einzeln ab- und anwaehlen ohne Block-Verschieben & immer in fester Flotten-Reihenfolge!
  const handleToggleGroupKart = (group: RaceGroup, kartName: string) => {
    const activeOrder = activeKarts.map((k) => k.name);
    const current = group.assignedKarts.filter((kn) => activeOrder.includes(kn));
    const isSelected = current.includes(kartName);

    if (isSelected) {
      // Einzeln abwaehlen (auch bis 0 moeglich) – alle anderen Karts & Fahrer bleiben exakt stehen!
      const next = current.filter((kn) => kn !== kartName);
      setKartPoolHint((prev) => ({ ...prev, [group.name]: '' }));
      onAssignGroupKarts(group.name, next);
      return;
    }

    if (current.length >= group.drivers.length) {
      // KEIN Block-Verschieben! Klaren Hinweis anzeigen, erst ein Kart abzuwaehlen.
      setKartPoolHint((prev) => ({
        ...prev,
        [group.name]: `Alle ${group.drivers.length} Plätze belegt – zuerst ein gelbes Kart anklicken zum Abwählen, dann ${kartName} anwählen.`,
      }));
      return;
    }

    // Neu anwaehlen & sauber in fester Flotten-Reihenfolge einsortieren
    const nextSet = new Set([...current, kartName]);
    const nextSorted = activeOrder.filter((kn) => nextSet.has(kn));
    setKartPoolHint((prev) => ({ ...prev, [group.name]: '' }));
    onAssignGroupKarts(group.name, nextSorted);
  };

  return (
    <div className="space-y-5">
      {/* OBERE REIHE: 1. EVENT-EINSTELLUNGEN & 2. KART-FLOTTE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 1. Veranstaltungstyp & Streckenbelegung */}
        <div className={`lg:col-span-5 p-5 rounded-2xl border shadow-sm space-y-4 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-black flex items-center">
              <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm font-black mr-2.5 ${accentBadge}`}>
                1
              </span>
              Event & Rennmodus
            </h2>
            <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${accentBadge}`}>
              {isEvent2 ? 'EVENT 2' : 'EVENT 1'}
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1.5">
              Veranstaltungsname
            </label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="z. B. Firmen-Cup 16:00 Uhr"
              className={`w-full px-3.5 py-2.5 rounded-xl border font-bold text-base focus:outline-none focus:border-amber-500 transition ${subBg}`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setEventMode('gp')}
              className={`p-3 rounded-xl border text-left transition active:scale-[0.99] ${
                eventMode === 'gp' ? accentBorderActive : subBg
              }`}
            >
              <div className="font-black text-sm mb-0.5">🏆 GP Rennen</div>
              <p className="text-[11px] opacity-75 leading-snug">
                Qualis & Finale nach Runden.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setEventMode('rolling')}
              className={`p-3 rounded-xl border text-left transition active:scale-[0.99] ${
                eventMode === 'rolling' ? accentBorderActive : subBg
              }`}
            >
              <div className="font-black text-sm mb-0.5">🔄 KartRolling</div>
              <p className="text-[11px] opacity-75 leading-snug">
                Jeder fährt jedes Kart der Gruppe.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setEventMode('team')}
              className={`p-3 rounded-xl border text-left transition active:scale-[0.99] ${
                eventMode === 'team' ? accentBorderActive : subBg
              }`}
            >
              <div className="font-black text-sm mb-0.5">🤝 Team-Rennen</div>
              <p className="text-[11px] opacity-75 leading-snug">
                Teams mit Fahrerwechsel-Zähler.
              </p>
            </button>
          </div>

          <div className="space-y-3.5 pt-3 border-t border-slate-700/30 text-sm">
            <label className="flex items-center justify-between cursor-pointer py-0.5">
              <span className="font-bold text-xs sm:text-sm">Warm-up vor dem Qualifying</span>
              <input
                type="checkbox"
                checked={hasWarmup}
                onChange={(e) => setHasWarmup(e.target.checked)}
                className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
              />
            </label>

            {eventMode === 'gp' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-xs sm:text-sm">Anzahl Qualifyings:</span>
                <div className="flex space-x-1">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setGpQualiCount(num)}
                      className={`px-3 py-1 rounded-lg font-black text-xs transition ${
                        gpQualiCount === num ? accentBtn : subBg
                      }`}
                    >
                      {num}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {eventMode === 'team' && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-xs sm:text-sm flex items-center gap-1.5">
                    <Repeat className="w-4 h-4 text-emerald-400" />
                    Pflicht-Fahrerwechsel:
                  </span>
                  <div className="flex space-x-1">
                    {[0, 1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setRequiredSwaps && setRequiredSwaps(num)}
                        className={`px-2.5 py-1 rounded-lg font-black text-xs transition ${
                          requiredSwaps === num ? accentBtn : subBg
                        }`}
                      >
                        {num === 0 ? 'Frei' : `${num}x`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-xs sm:text-sm flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-amber-400" />
                    Renndauer (TV-Uhr):
                  </span>
                  <div className="flex space-x-1">
                    {[20, 30, 45, 60, 90].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTeamDurationMin && setTeamDurationMin(m)}
                        className={`px-2 py-1 rounded-lg font-mono font-black text-xs transition ${
                          teamDurationMin === m ? accentBtn : subBg
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-700/20">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <span className="font-black block text-xs sm:text-sm">
                    Max. Karts pro Gruppe:
                  </span>
                  <span className="text-[11px] opacity-65">
                    Steuert die automatische Gruppengröße
                  </span>
                </div>

                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => handleMaxKartsChange(maxTrackKarts - 1)}
                    className={`p-2 rounded-xl border hover:border-amber-500 transition active:scale-95 ${subBg}`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={maxTrackKarts}
                    onChange={(e) => handleMaxKartsChange(parseInt(e.target.value, 10))}
                    className={`w-14 px-2 py-1.5 rounded-xl border text-center font-mono font-black text-base focus:outline-none focus:border-amber-500 ${subBg}`}
                  />
                  <button
                    type="button"
                    onClick={() => handleMaxKartsChange(maxTrackKarts + 1)}
                    className={`p-2 rounded-xl border hover:border-amber-500 transition active:scale-95 ${subBg}`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[5, 6, 7, 8, 9, 10, 12].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleMaxKartsChange(preset)}
                    className={`px-2.5 py-1 rounded-lg font-bold text-xs border transition ${
                      maxTrackKarts === preset ? accentBtn + ' border-transparent' : subBg
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleMaxKartsChange(activeKartsCount)}
                  className={`px-2.5 py-1 rounded-lg font-bold text-xs border transition ${
                    maxTrackKarts === activeKartsCount ? accentBtn + ' border-transparent' : subBg
                  }`}
                >
                  Alle ({activeKartsCount})
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Kart-Flotte (Erwachsene, Kinderkarts & freie Zusatzkarts) */}
        <div className={`lg:col-span-7 p-5 rounded-2xl border shadow-sm space-y-4 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-black flex items-center">
              <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm font-black mr-2.5 ${accentBadge}`}>
                2
              </span>
              <Wrench className="w-4 h-4 mr-1.5 text-amber-500" />
              Kart-Flotte ({activeKartsCount} aktiv)
            </h2>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onFleetChange('adult')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-black border transition ${
                  fleetType === 'adult' && !anyJuniorActive
                    ? accentBtn + ' border-transparent'
                    : subBg
                }`}
              >
                Erwachsene (1–14)
              </button>

              <button
                type="button"
                onClick={onToggleJuniorFleetAddon}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center transition ${
                  anyJuniorActive && activeAdultCount > 0
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20'
                }`}
              >
                <Layers className="w-3.5 h-3.5 mr-1" />
                {anyJuniorActive && activeAdultCount > 0 ? '✓ Kombi (+Kids)' : '+ Kids dazu'}
              </button>

              <button
                type="button"
                onClick={() => onFleetChange('junior')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-black border transition ${
                  activeAdultCount === 0 && anyJuniorActive
                    ? accentBtn + ' border-transparent'
                    : subBg
                }`}
              >
                Nur Kids (1–8)
              </button>
            </div>
          </div>

          {/* A) Erwachsenen-Karts (1–15 inkl. 2-Drive) */}
          <div>
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="uppercase tracking-wider text-emerald-400">
                Erwachsenen-Karts ({activeAdultCount}/{adultKarts.length} aktiv)
              </span>
              <button
                type="button"
                onClick={() => onToggleKart(13)}
                className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] flex items-center ${subBg}`}
              >
                <ShieldAlert className="w-3 h-3 mr-1 text-amber-500" />
                Kart 13 {karts.find((k) => k.id === 13)?.active ? 'sperren' : 'freigeben'}
              </button>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-8 gap-1.5">
              {adultKarts.map((kart) => (
                <button
                  key={kart.id}
                  type="button"
                  onClick={() => onToggleKart(kart.id)}
                  className={`py-2 px-1.5 rounded-xl border text-center transition flex flex-col items-center justify-center active:scale-95 ${
                    kart.active
                      ? 'bg-emerald-500/15 border-emerald-500/70 text-emerald-400 font-black'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-400/75 line-through opacity-60'
                  }`}
                >
                  <span className="text-xs font-black">
                    {kart.id === 15 ? 'Kart 15' : kart.name}
                  </span>
                  <span className="text-[10px] mt-0.5 flex items-center">
                    {kart.active ? (
                      <>
                        <CheckCircle2 className="w-2.5 h-2.5 mr-0.5" />
                        {kart.id === 15 ? '2-Dr.' : 'Aktiv'}
                      </>
                    ) : (
                      <>
                        <XCircle className="w-2.5 h-2.5 mr-0.5" /> Aus
                      </>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* B) Kinderkarts (Kids 1–8) */}
          <div className="pt-2.5 border-t border-slate-700/30">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="uppercase tracking-wider text-sky-400">
                Kinderkarts Kids 1–8 ({activeJuniorCount}/{juniorKarts.length} aktiv)
              </span>
              <span className="text-[11px] opacity-60 hidden sm:inline">
                Einzeln anklickbar für Mischgruppen
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {juniorKarts.map((kart) => (
                <button
                  key={kart.id}
                  type="button"
                  onClick={() => onToggleKart(kart.id)}
                  className={`py-2 px-1.5 rounded-xl border text-center transition flex flex-col items-center justify-center active:scale-95 ${
                    kart.active
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-black'
                      : darkMode
                      ? 'bg-[#0D1117] border-slate-800 text-slate-500 hover:text-slate-200'
                      : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <span className="text-xs font-black">{kart.name}</span>
                  <span className="text-[10px] mt-0.5">
                    {kart.active ? '✓ Aktiv' : '+ Aus'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* C) Freies Ersatz-/Zusatzkart hinzufügen (z. B. Black 8, Kart 16, Ersatz 7) */}
          <div className="pt-2.5 border-t border-slate-700/30 flex flex-wrap items-center justify-between gap-2">
            <form onSubmit={handleAddKartSubmit} className="flex items-center gap-2 flex-1 min-w-[220px]">
              <input
                type="text"
                value={newCustomKartName}
                onChange={(e) => setNewCustomKartName(e.target.value)}
                placeholder="Zusatz-/Ersatzkart (z. B. Kart 16 oder Black 8)..."
                className={`flex-1 px-3 py-1.5 rounded-xl border text-xs font-bold focus:outline-none focus:border-amber-500 ${subBg}`}
              />
              <button
                type="submit"
                disabled={!newCustomKartName.trim()}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center disabled:opacity-40 transition ${accentBtn}`}
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Kart hinzufügen
              </button>
            </form>

            {customKarts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {customKarts.map((ck) => (
                  <span
                    key={ck.id}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-mono font-black ${
                      ck.active
                        ? 'bg-violet-500/20 border-violet-400 text-violet-300'
                        : 'bg-slate-800/50 border-slate-700 text-slate-500 line-through'
                    }`}
                  >
                    <button type="button" onClick={() => onToggleKart(ck.id)}>
                      {ck.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveCustomKart(ck.id)}
                      className="text-rose-400 hover:text-rose-300 ml-0.5"
                      title="Zusatzkart entfernen"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HAUPTBEREICH: 3. FAHRER ERFASSEN & 4. GRUPPEN + MANUELLE KART-ZUWEISUNG PRO FAHRER */}
      <div className={`p-5 sm:p-6 rounded-2xl border shadow-sm ${cardBg}`}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LINKE SPALTE (4 Spalten): Komfortable Fahrer-Erfassung */}
          <div className="lg:col-span-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-black flex items-center">
                  <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm font-black mr-2.5 ${accentBadge}`}>
                    3
                  </span>
                  <Users className="w-4 h-4 mr-1.5 text-amber-500" />
                  {eventMode === 'team' ? `Teams (${teams.length})` : `Fahrer (${totalDriversCount})`}
                </h2>

                {eventMode !== 'team' && (
                <div className={`inline-flex rounded-xl border p-0.5 text-xs ${subBg}`}>
                  <button
                    type="button"
                    onClick={() => setDriverInputMode('list')}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center transition ${
                      driverInputMode === 'list' ? accentBtn : 'opacity-70'
                    }`}
                  >
                    <List className="w-3.5 h-3.5 mr-1" />
                    Liste
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriverInputMode('text')}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center transition ${
                      driverInputMode === 'text' ? accentBtn : 'opacity-70'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 mr-1" />
                    Textfeld
                  </button>
                </div>
                )}
              </div>

              {eventMode === 'team' ? (
                <div className="space-y-3">
                  <form onSubmit={handleAddTeam} className="flex gap-2">
                    <input
                      type="text"
                      value={newTeamName}
                      onChange={(e) => setNewTeamName(e.target.value)}
                      placeholder={`Neues Team #${teams.length + 1} (z. B. Team Turbo)...`}
                      className={`flex-1 px-3.5 py-2.5 rounded-xl border font-bold text-sm focus:outline-none focus:border-amber-500 ${subBg}`}
                    />
                    <button
                      type="submit"
                      className={`px-3.5 py-2.5 rounded-xl font-black text-xs flex items-center gap-1 transition shrink-0 ${accentBtn}`}
                    >
                      <Plus className="w-4 h-4" />
                      Team
                    </button>
                  </form>

                  <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-0.5">
                    {teams.length === 0 ? (
                      <div className={`p-6 rounded-xl border border-dashed text-center text-xs opacity-70 ${subBg}`}>
                        Lege oben dein erstes Team an und ordne darunter die Fahrer zu.
                      </div>
                    ) : (
                      teams.map((tm, tIdx) => (
                        <div key={tm.id} className={`p-3 rounded-xl border space-y-2 ${subBg}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-black shrink-0 ${accentBadge}`}>
                              T{tIdx + 1}
                            </span>
                            <input
                              type="text"
                              value={tm.name}
                              onChange={(e) => handleRenameTeam(tm.id, e.target.value)}
                              className={`flex-1 px-2.5 py-1 rounded-lg border font-black text-sm focus:outline-none focus:border-amber-500 ${cardBg}`}
                              placeholder="Teamname"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveTeam(tm.id)}
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 transition shrink-0"
                              title="Team entfernen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1 pl-2 border-l-2 border-amber-500/40">
                            {tm.drivers.map((drv, dIdx) => {
                              const isStarter = tm.activeDriverIndex === dIdx;
                              return (
                                <div key={`${tm.id}-d-${dIdx}`} className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSetTeamStartDriver(tm.id, dIdx)}
                                    title="Als Startfahrer auswählen"
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-black border shrink-0 transition ${
                                      isStarter
                                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                        : 'opacity-50 hover:opacity-100 border-slate-600'
                                    }`}
                                  >
                                    {isStarter ? 'START' : `F${dIdx + 1}`}
                                  </button>
                                  <input
                                    type="text"
                                    value={drv}
                                    onChange={(e) =>
                                      handleRenameTeamSubDriver(tm.id, dIdx, e.target.value)
                                    }
                                    className={`flex-1 px-2 py-1 rounded-lg border text-xs font-bold focus:outline-none focus:border-amber-500 ${cardBg}`}
                                  />
                                  {tm.drivers.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveDriverFromTeam(tm.id, dIdx)}
                                      className="p-1 rounded opacity-50 hover:opacity-100 hover:text-rose-400"
                                      title="Fahrer aus Team entfernen"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}

                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="text"
                                value={newTeamDriverDrafts[tm.id] || ''}
                                onChange={(e) =>
                                  setNewTeamDriverDrafts((prev) => ({
                                    ...prev,
                                    [tm.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddDriverToTeam(tm.id);
                                  }
                                }}
                                placeholder="+ weiteren Fahrer zuordnen..."
                                className={`flex-1 px-2 py-1 rounded-lg border text-xs font-semibold focus:outline-none focus:border-emerald-500 ${cardBg}`}
                              />
                              <button
                                type="button"
                                onClick={() => handleAddDriverToTeam(tm.id)}
                                className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 text-[11px] font-black transition"
                              >
                                + Fahrer
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : driverInputMode === 'list' ? (
                <div className="space-y-2.5">
                  <form onSubmit={handleAddSingleDriver} className="flex gap-2">
                    <input
                      type="text"
                      value={newDriverName}
                      onChange={(e) => setNewDriverName(e.target.value)}
                      placeholder={`Fahrer #${totalDriversCount + 1} eingeben...`}
                      className={`flex-1 px-3.5 py-2.5 rounded-xl border font-bold text-sm focus:outline-none focus:border-amber-500 ${subBg}`}
                    />
                    <button
                      type="submit"
                      disabled={!newDriverName.trim()}
                      className={`px-3.5 py-2.5 rounded-xl font-black text-xs flex items-center disabled:opacity-40 transition shrink-0 ${accentBtn}`}
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                  </form>

                  <div className={`rounded-xl border divide-y divide-slate-700/30 max-h-[430px] overflow-y-auto ${subBg}`}>
                    {driverLines.length === 0 ? (
                      <div className="p-6 text-center text-xs opacity-60">
                        Noch keine Fahrer eingetragen. Tippe oben Namen ein oder scanne den QR-Code.
                      </div>
                    ) : (
                      driverLines.map((name, idx) => (
                        <div
                          key={`drv-line-${idx}`}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-sm hover:bg-white/5 transition"
                        >
                          <div className="flex items-center space-x-2 min-w-0 flex-1">
                            <span className="text-[11px] font-mono font-black opacity-60 w-6 shrink-0">
                              #{idx + 1}
                            </span>
                            {editingListIdx === idx ? (
                              <div className="flex items-center gap-1 flex-1 min-w-0">
                                <input
                                  type="text"
                                  value={editListDraft}
                                  autoFocus
                                  onChange={(e) => setEditListDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitListRename(idx);
                                    if (e.key === 'Escape') {
                                      setEditingListIdx(null);
                                      setEditListDraft('');
                                    }
                                  }}
                                  className={`flex-1 min-w-0 px-2.5 py-1 rounded-lg border text-sm font-bold focus:outline-none focus:border-amber-500 ${cardBg}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => commitListRename(idx)}
                                  className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 shrink-0"
                                  title="Namen speichern"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingListIdx(null);
                                    setEditListDraft('');
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white shrink-0"
                                  title="Abbrechen"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingListIdx(idx);
                                  setEditListDraft(name);
                                }}
                                title="Klicken zum Umbenennen"
                                className="font-bold truncate text-left hover:text-amber-400 transition flex-1 min-w-0"
                              >
                                {name}
                              </button>
                            )}
                          </div>
                          {editingListIdx !== idx && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingListIdx(idx);
                                  setEditListDraft(name);
                                }}
                                className="p-1 rounded-lg opacity-55 hover:opacity-100 hover:text-amber-400 transition"
                                title="Fahrer umbenennen"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingListIdx === idx) setEditingListIdx(null);
                                  handleRemoveDriverLine(idx);
                                }}
                                className="p-1 rounded-lg opacity-50 hover:opacity-100 hover:text-rose-400 transition"
                                title="Fahrer entfernen"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] opacity-70">
                    1 Name pro Zeile (ideal zum Einfügen ganzer Listen per Copy & Paste):
                  </p>
                  <textarea
                    rows={16}
                    value={rawDriversText}
                    onChange={(e) => setRawDriversText(e.target.value)}
                    placeholder="1 Name pro Zeile eingeben..."
                    className={`w-full p-3.5 rounded-xl border font-mono font-bold text-sm leading-relaxed focus:outline-none focus:border-amber-500 transition ${subBg}`}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenRotationBoard}
                className={`py-3.5 px-4 rounded-xl border-2 font-black text-xs sm:text-sm flex items-center justify-center transition hover:border-amber-500 active:scale-[0.99] ${subBg}`}
              >
                <Grid className="w-4 h-4 mr-2 text-amber-500 shrink-0" />
                <span>Gruppen-Matrix</span>
              </button>

              <button
                type="button"
                onClick={onInitializeSessions}
                disabled={totalDriversCount === 0 || activeKartsCount === 0}
                className={`py-3.5 px-4 rounded-xl font-black text-xs sm:text-sm shadow-lg flex items-center justify-center transition disabled:opacity-40 active:scale-[0.99] ${accentBtn}`}
              >
                <Play className="w-4 h-4 mr-2 fill-current shrink-0" />
                <span>Starten & Live</span>
              </button>
            </div>
          </div>

          {/* RECHTE SPALTE (8 Spalten): Feste Kart-Slots (links) -> Fahrer manuell oder automatisch zuweisen */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-black flex items-center">
                  <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm font-black mr-2.5 ${accentBadge}`}>
                    4
                  </span>
                  Feste Karts & Fahrer-Zuweisung ({groups.length} {groups.length === 1 ? 'Gruppe' : 'Gruppen'})
                </h2>
                <p className="text-xs opacity-75 mt-0.5">
                  Links stehen fest deine oben aktivierten Karts – ihre Nummern bleiben stabil. Weise jedem Kart den Fahrer zu oder nutze 1-Klick Automatik.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onSetKartAssignmentMode && (
                  <div className={`inline-flex rounded-xl border p-0.5 text-xs ${subBg}`}>
                    <button
                      type="button"
                      onClick={() => onSetKartAssignmentMode('manual')}
                      className={`px-2.5 py-1 rounded-lg font-black transition ${
                        kartAssignmentMode === 'manual' ? accentBtn : 'opacity-70 hover:opacity-100'
                      }`}
                      title="Karts bleiben frei, bis du jeden Fahrer manuell zuweist"
                    >
                      Manuell
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetKartAssignmentMode('auto')}
                      className={`px-2.5 py-1 rounded-lg font-black transition ${
                        kartAssignmentMode === 'auto'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      title="Freie Karts werden automatisch der Reihe nach belegt"
                    >
                      Automatisch
                    </button>
                  </div>
                )}

                {groups.length > 1 &&
                  onResetManualGroups &&
                  Object.keys(manualDriverGroups).length > 0 && (
                    <button
                      type="button"
                      onClick={onResetManualGroups}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold border border-sky-500/45 bg-sky-500/15 text-sky-300 hover:bg-sky-500 hover:text-slate-950 flex items-center transition"
                      title="Manuelle Gruppen-Verschiebungen auf gerechte Aufteilung zurücksetzen"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 mr-1.5" />
                      Gruppen ausgleichen
                    </button>
                  )}

                {manualCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearAllManualDriverKarts}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center transition"
                    title="Alle manuellen Fahrer-Zuweisungen in allen Gruppen leeren"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                    Alle leeren ({manualCount})
                  </button>
                )}
              </div>
            </div>

            {bridgeSnapshot && onToggleShowKarasNames && onOpenTransponderInspector && (
              <KarasLiveStrip
                darkMode={darkMode}
                bridgeOnline={bridgeOnline}
                bridgeSnapshot={bridgeSnapshot}
                showKarasNames={showKarasNames}
                onToggleShowKarasNames={onToggleShowKarasNames}
                onOpenTransponderInspector={onOpenTransponderInspector}
                compact
              />
            )}

            {groups.length === 0 ? (
              <div className={`p-10 rounded-2xl border border-dashed text-center text-sm opacity-70 ${subBg}`}>
                Trage links mindestens einen Fahrer ein, um die festen Kart-Slots deiner oben gewählten Karts zu sehen.
              </div>
            ) : (
              <div className="space-y-4">
                {groups.map((g, gIdx) => {
                  const fixedSlots = g.kartSlots
                    ? g.kartSlots
                    : g.assignedKarts.map((kartName, idx) => ({
                        kartName,
                        driverId: kartAssignmentMode === 'auto' ? g.drivers[idx]?.id ?? null : null,
                        manual: false,
                      }));

                  const assignedIds = new Set(
                    fixedSlots
                      .map((s) => s.driverId)
                      .filter((id): id is number => id !== null)
                  );
                  const unassignedDrivers = g.drivers.filter((d) => !assignedIds.has(d.id));
                  const assignedCount = assignedIds.size;

                  return (
                    <div
                      key={g.id}
                      className={`p-4 rounded-2xl border space-y-3 ${subBg}`}
                    >
                      {/* Gruppen-Header + 1-Klick Zuweisungs-Aktionen */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-700/30">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-3 py-1 rounded-xl font-black text-xs sm:text-sm ${accentBadge}`}>
                            {g.name}
                          </span>
                          <span className="font-bold text-xs sm:text-sm opacity-85">
                            {g.drivers.length} {eventMode === 'team' ? 'Teams' : 'Fahrer'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-black border ${
                              assignedCount === g.drivers.length
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                                : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                            }`}
                          >
                            {assignedCount}/{g.drivers.length} zugewiesen
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onAutoAssignGroup
                                ? onAutoAssignGroup(g.name)
                                : onAssignGroupKarts(
                                    g.name,
                                    activeKarts.slice(0, g.drivers.length).map((k) => k.name)
                                  )
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-black border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 flex items-center transition"
                            title="Alle Fahrer dieser Gruppe 1:1 automatisch auf die festen Karts setzen"
                          >
                            <ListOrdered className="w-3.5 h-3.5 mr-1" />
                            Auto-Zuweisen
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (onShuffleGroupDrivers) {
                                onShuffleGroupDrivers(g.name);
                              } else {
                                const shuffled = [...activeKarts]
                                  .sort(() => Math.random() - 0.5)
                                  .slice(0, g.drivers.length)
                                  .map((k) => k.name);
                                onAssignGroupKarts(g.name, shuffled);
                              }
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center hover:border-amber-500 transition ${cardBg}`}
                            title="Fahrer zufällig auf die festen Karts auslosen (Kart-Nummern bleiben stabil)"
                          >
                            <Shuffle className="w-3.5 h-3.5 mr-1 text-amber-500" />
                            Auslosen
                          </button>

                          {onClearGroupAssignments && assignedCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onClearGroupAssignments(g.name)}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-700/80 hover:border-rose-500/60 hover:text-rose-300 flex items-center transition"
                              title="Fahrer-Zuweisungen in dieser Gruppe leeren (Karts bleiben stehen)"
                            >
                              <RotateCcw className="w-3 h-3 mr-1" />
                              Leeren
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Gruppen-Kart-Auswahl: Einzeln ab-/anwählbar ohne Verschieben */}
                      {(uiMode === 'pro' || activeKarts.length > g.drivers.length) && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[11px] font-bold opacity-70 mr-1">
                                Karts in {g.name} ({fixedSlots.length}/{g.drivers.length}):
                              </span>
                              {activeKarts.map((k) => {
                                const isSelected = fixedSlots.some((s) => s.kartName === k.name);
                                const isKids =
                                  k.category === 'junior' || k.name.startsWith('Kids');
                                return (
                                  <button
                                    key={k.id}
                                    type="button"
                                    onClick={() => handleToggleGroupKart(g, k.name)}
                                    title={
                                      isSelected
                                        ? `${k.name} aus ${g.name} abwählen`
                                        : `${k.name} für ${g.name} anwählen`
                                    }
                                    className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-black border transition ${
                                      isSelected
                                        ? isKids
                                          ? 'bg-sky-400 text-slate-950 border-sky-300 shadow-sm'
                                          : accentBtn + ' border-transparent shadow-sm'
                                        : 'opacity-50 hover:opacity-100 border-slate-700 hover:border-amber-500/60'
                                    }`}
                                  >
                                    {k.name}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {fixedSlots.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setKartPoolHint((prev) => ({ ...prev, [g.name]: '' }));
                                    onAssignGroupKarts(g.name, []);
                                  }}
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold border border-slate-700/80 opacity-70 hover:opacity-100 hover:border-rose-500/60 hover:text-rose-300 transition"
                                  title="Alle Kart-Häkchen dieser Gruppe abwählen"
                                >
                                  Alle abwählen
                                </button>
                              )}
                              {fixedSlots.length < g.drivers.length && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setKartPoolHint((prev) => ({ ...prev, [g.name]: '' }));
                                    onAssignGroupKarts(
                                      g.name,
                                      activeKarts.slice(0, g.drivers.length).map((k) => k.name)
                                    );
                                  }}
                                  className="px-2 py-0.5 rounded-md text-[10px] font-bold border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition"
                                  title="Erste aktive Karts automatisch auswählen"
                                >
                                  1..{g.drivers.length} wählen
                                </button>
                              )}
                            </div>
                          </div>

                          {kartPoolHint[g.name] && (
                            <div className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/35 rounded-lg px-2.5 py-1">
                              ⚠️ {kartPoolHint[g.name]}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Geordnete Kart-Zuweisungs-Tabelle: FESTES KART LINKS -> FAHRER RECHTS */}
                      <div
                        className={`rounded-xl border overflow-hidden ${
                          darkMode ? 'border-slate-800 bg-[#161B22]' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div
                          className={`hidden sm:grid sm:grid-cols-[165px_24px_minmax(0,1fr)_148px] items-center gap-2 px-3 py-2 text-[10px] font-black uppercase tracking-wider border-b ${
                            darkMode
                              ? 'border-slate-800 bg-[#0D1117]/80 text-slate-400'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          <div>Festes Kart (Bahn)</div>
                          <div className="text-center">→</div>
                          <div>{eventMode === 'team' ? 'Team im Kart' : 'Fahrer im Kart'}</div>
                          <div className="text-right">Aktion</div>
                        </div>

                        <div className={`divide-y ${darkMode ? 'divide-slate-800/80' : 'divide-slate-200'}`}>
                          {fixedSlots.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs opacity-70">
                              Noch keine Karts für {g.name} gewählt – wähle oben die gewünschten Kart-Nummern an.
                            </div>
                          ) : fixedSlots.map((slot) => {
                            const assignedDriver =
                              slot.driverId !== null
                                ? g.drivers.find((d) => d.id === slot.driverId) || null
                                : null;
                            const isKidsKart = slot.kartName.startsWith('Kids');
                            const karasLabel = karasNameByKart[normalizeBridgeKartKey(slot.kartName)];

                            return (
                              <div
                                key={`${g.id}-kart-${slot.kartName}`}
                                className={`px-3 py-2.5 grid grid-cols-1 sm:grid-cols-[165px_24px_minmax(0,1fr)_148px] items-center gap-2 transition ${
                                  assignedDriver
                                    ? slot.manual
                                      ? 'bg-emerald-500/[0.06]'
                                      : 'bg-sky-500/[0.04]'
                                    : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                {/* 1. FESTES KART (unveraenderliche Nummer!) */}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg border font-mono text-xs sm:text-sm font-black w-full ${
                                        isKidsKart
                                          ? 'bg-sky-500/20 border-sky-400/60 text-sky-300'
                                          : assignedDriver
                                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                                          : darkMode
                                          ? 'bg-[#0D1117] border-slate-700 text-slate-200'
                                          : 'bg-slate-100 border-slate-300 text-slate-900'
                                      }`}
                                    >
                                      {slot.kartName}
                                    </span>
                                  </div>
                                  {showKarasNames && karasLabel && (
                                    <div className="text-[10px] font-bold text-emerald-400 truncate mt-0.5 pl-0.5">
                                      {karasLabel}
                                    </div>
                                  )}
                                </div>

                                {/* 2. Pfeil */}
                                <div className="hidden sm:flex items-center justify-center opacity-50">
                                  <ArrowRight className="w-4 h-4 text-amber-400" />
                                </div>

                                {/* 3. FAHRER-AUSWAHL FUER DIESES KART */}
                                <div className="min-w-0">
                                  {assignedDriver && editingDriverId === assignedDriver.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={editDriverDraft}
                                        autoFocus
                                        onChange={(e) => setEditDriverDraft(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' && editDriverDraft.trim() && onRenameDriver) {
                                            onRenameDriver(assignedDriver.id, editDriverDraft.trim());
                                            setEditingDriverId(null);
                                          }
                                          if (e.key === 'Escape') setEditingDriverId(null);
                                        }}
                                        className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-sm font-bold focus:outline-none focus:border-amber-500 ${subBg}`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (editDriverDraft.trim() && onRenameDriver) {
                                            onRenameDriver(assignedDriver.id, editDriverDraft.trim());
                                          }
                                          setEditingDriverId(null);
                                        }}
                                        className="p-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 shrink-0"
                                        title="Speichern"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingDriverId(null)}
                                        className="p-1.5 rounded-lg bg-slate-700 text-white hover:bg-slate-600 shrink-0"
                                        title="Abbrechen"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <select
                                      value={assignedDriver ? String(assignedDriver.id) : ''}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        if (!raw) {
                                          if (onAssignDriverToKartSlot) {
                                            onAssignDriverToKartSlot(g.name, slot.kartName, null);
                                          } else if (assignedDriver) {
                                            onClearDriverKart(assignedDriver.id);
                                          }
                                          return;
                                        }
                                        const chosenDriverId = parseInt(raw, 10);
                                        if (!isNaN(chosenDriverId)) {
                                          if (onAssignDriverToKartSlot) {
                                            onAssignDriverToKartSlot(g.name, slot.kartName, chosenDriverId);
                                          } else {
                                            onAssignDriverKart(g.name, chosenDriverId, slot.kartName);
                                          }
                                        }
                                      }}
                                      title={`Fahrer für ${slot.kartName} zuweisen`}
                                      className={`w-full px-3 py-1.5 rounded-lg border text-sm font-black cursor-pointer focus:outline-none focus:border-amber-500 ${
                                        assignedDriver
                                          ? darkMode
                                            ? 'bg-[#0D1117] border-emerald-500/45 text-slate-100'
                                            : 'bg-slate-50 border-emerald-500/60 text-slate-900'
                                          : darkMode
                                          ? 'bg-[#0D1117] border-dashed border-slate-700 text-amber-300/90'
                                          : 'bg-amber-50/70 border-dashed border-amber-400 text-amber-900'
                                      }`}
                                    >
                                      <option value="" className="bg-[#161B22] text-slate-400">
                                        – {eventMode === 'team' ? 'Team wählen' : 'Fahrer wählen'} –
                                      </option>
                                      {unassignedDrivers.length > 0 && (
                                        <optgroup label="Noch ohne Kart (Frei)">
                                          {unassignedDrivers.map((cand) => (
                                            <option
                                              key={`free-${cand.id}`}
                                              value={cand.id}
                                              className="bg-[#161B22] text-emerald-300"
                                            >
                                              #{cand.id} {cand.name}
                                            </option>
                                          ))}
                                        </optgroup>
                                      )}
                                      <optgroup label="Bereits zugewiesen (Tausch)">
                                        {g.drivers
                                          .filter((cand) => assignedIds.has(cand.id))
                                          .map((cand) => {
                                            const candSlot = fixedSlots.find(
                                              (s) => s.driverId === cand.id
                                            );
                                            const isHere = assignedDriver?.id === cand.id;
                                            return (
                                              <option
                                                key={`used-${cand.id}`}
                                                value={cand.id}
                                                className="bg-[#161B22] text-white"
                                              >
                                                #{cand.id} {cand.name}
                                                {!isHere && candSlot ? ` (⇄ ${candSlot.kartName})` : ''}
                                              </option>
                                            );
                                          })}
                                      </optgroup>
                                    </select>
                                  )}
                                </div>

                                {/* 4. AKTIONEN: Gruppe wechseln, Umbenennen & Slot leeren */}
                                <div className="flex items-center justify-end gap-1 shrink-0">
                                  {assignedDriver &&
                                    groups.length > 1 &&
                                    onMoveDriverToGroup &&
                                    editingDriverId !== assignedDriver.id &&
                                    (groups.length === 2 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onMoveDriverToGroup(assignedDriver.id, gIdx === 0 ? 1 : 0)
                                        }
                                        title={`In ${gIdx === 0 ? 'Gruppe B' : 'Gruppe A'} verschieben`}
                                        className="px-2 py-1 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-black transition shrink-0"
                                      >
                                        → Gr. {gIdx === 0 ? 'B' : 'A'}
                                      </button>
                                    ) : (
                                      <select
                                        value={gIdx}
                                        onChange={(e) => {
                                          const tIdx = parseInt(e.target.value, 10);
                                          if (!isNaN(tIdx) && tIdx !== gIdx) {
                                            onMoveDriverToGroup(assignedDriver.id, tIdx);
                                          }
                                        }}
                                        title="Fahrer in eine andere Gruppe verschieben"
                                        className="px-1.5 py-1 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300 text-[10px] font-black cursor-pointer focus:outline-none"
                                      >
                                        {groups.map((grpOpt, idxOpt) => (
                                          <option
                                            key={grpOpt.id}
                                            value={idxOpt}
                                            className="bg-[#161B22] text-white"
                                          >
                                            Gr. {String.fromCharCode(65 + idxOpt)}
                                          </option>
                                        ))}
                                      </select>
                                    ))}
                                  {assignedDriver && onRenameDriver && editingDriverId !== assignedDriver.id && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingDriverId(assignedDriver.id);
                                        setEditDriverDraft(assignedDriver.name);
                                      }}
                                      title="Fahrernamen direkt umbenennen"
                                      className="p-1.5 rounded-lg border border-slate-700/60 opacity-65 hover:opacity-100 hover:border-amber-500 hover:text-amber-400 transition"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {assignedDriver ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onAssignDriverToKartSlot
                                          ? onAssignDriverToKartSlot(g.name, slot.kartName, null)
                                          : onClearDriverKart(assignedDriver.id)
                                      }
                                      title="Fahrer aus diesem Kart entfernen (Kart bleibt stehen)"
                                      className="p-1.5 rounded-lg border border-slate-700/60 opacity-65 hover:opacity-100 hover:border-rose-500 hover:text-rose-400 transition"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <span
                                      className="px-1.5 py-0.5 rounded text-[10px] font-bold opacity-45"
                                      title="Noch kein Fahrer zugewiesen"
                                    >
                                      Frei
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {fixedSlots.length > 0 && fixedSlots.length < g.drivers.length && (
                        <div className="text-[11px] font-bold text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded-lg px-2.5 py-1.5">
                          ℹ️ Aktuell {fixedSlots.length} von {g.drivers.length} Karts gewählt – wähle oben noch{' '}
                          {g.drivers.length - fixedSlots.length}{' '}
                          {g.drivers.length - fixedSlots.length === 1 ? 'weiteres Kart' : 'weitere Karts'} an.
                        </div>
                      )}

                      {/* Hinweis auf noch nicht zugewiesene Fahrer */}
                      {unassignedDrivers.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5">
                          <span className="font-bold text-amber-400">
                            Noch ohne Kart ({unassignedDrivers.length}):
                          </span>
                          {unassignedDrivers.map((ud) => (
                            <span
                              key={`rem-${ud.id}`}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-200 font-bold"
                            >
                              <span>#{ud.id} {ud.name}</span>
                              {groups.length > 1 && onMoveDriverToGroup && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onMoveDriverToGroup(ud.id, (gIdx + 1) % groups.length)
                                  }
                                  title={`In Gruppe ${String.fromCharCode(65 + ((gIdx + 1) % groups.length))} verschieben`}
                                  className="px-1 py-0.2 rounded bg-sky-500/25 hover:bg-sky-500 text-sky-200 hover:text-slate-950 text-[10px] font-black transition"
                                >
                                  → Gr. {String.fromCharCode(65 + ((gIdx + 1) % groups.length))}
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FUSSZEILE: SMARTPHONE CHECK-IN & WLAN-SYNC */}
      <footer
        className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-wrap items-center justify-between gap-4 ${cardBg}`}
      >
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4">
          <div
            onClick={onOpenQrModal}
            className="cursor-pointer shrink-0 hover:scale-105 transition"
            title="QR-Code vergrößern"
          >
            <QrCodeSvg url={mobileUrl} sizePx={76} />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black uppercase text-amber-500 flex items-center">
                <Smartphone className="w-4 h-4 mr-1" />
                Smartphone Check-In ({isEvent2 ? 'Event 2' : 'Event 1'})
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold">
                ● Live-Sync
              </span>
            </div>
            <p className="text-xs sm:text-sm opacity-85 mt-1">
              Check-In Link:{' '}
              <strong className="font-mono text-amber-400">{mobileUrl}</strong>
            </p>
            <p className="text-xs opacity-60 mt-0.5">
              Tablet / Monitor: <span className="font-mono font-bold">{mainUrl}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQrModal}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center shadow transition active:scale-95 ${
              isEvent2
                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                : 'bg-rose-600 hover:bg-rose-500 text-white'
            }`}
          >
            <QrCode className="w-4 h-4 mr-1.5" />
            QR groß
          </button>
          <button
            type="button"
            onClick={handleCopyMobileUrl}
            className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center transition active:scale-95 ${subBg}`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-400" /> Kopiert
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 mr-1.5 text-amber-500" /> Link kopieren
              </>
            )}
          </button>
          <a
            href={isEvent2 ? '/mobile?s=2' : '/mobile?s=1'}
            target="_blank"
            rel="noreferrer"
            className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center hover:border-amber-500 transition ${subBg}`}
          >
            <ExternalLink className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
            /mobile öffnen
          </a>
        </div>
      </footer>
    </div>
  );
}
