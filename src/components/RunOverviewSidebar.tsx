// src/components/RunOverviewSidebar.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  Flame,
  ListChecks,
  Play,
  Repeat,
  Trophy,
} from 'lucide-react';
import { EventMode, SessionCard } from '../types/kart';
import { isEntryActive } from '../lib/raceLogic';

interface RunOverviewSidebarProps {
  darkMode: boolean;
  eventMode: EventMode;
  sessionCards: SessionCard[];
  finalCards: SessionCard[];
  activeArea: 'live' | 'finals';
  activeCardIndex: number;
  activeFinalIndex: number;
  onSelectSessionIndex: (idx: number) => void;
  onSelectFinalIndex: (idx: number) => void;
  onOpenFinals?: () => void;
}

type FilterMode = 'all' | 'open' | 'done';

export default function RunOverviewSidebar({
  darkMode,
  eventMode,
  sessionCards,
  finalCards,
  activeArea,
  activeCardIndex,
  activeFinalIndex,
  onSelectSessionIndex,
  onSelectFinalIndex,
  onOpenFinals,
}: RunOverviewSidebarProps) {
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  const cardBg = darkMode
    ? 'bg-[#161B22] border-slate-700/80 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const subBg = darkMode
    ? 'bg-[#0D1117] border-slate-700/80 text-slate-200'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  const allRuns = useMemo(() => [...sessionCards, ...finalCards], [sessionCards, finalCards]);

  const stats = useMemo(() => {
    let done = 0;
    let running = 0;
    let open = 0;
    allRuns.forEach((c) => {
      if (c.karasState === 'stopped') done += 1;
      else if (c.karasState === 'running') running += 1;
      else open += 1;
    });
    const total = allRuns.length;
    const progressPct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { done, running, open, total, progressPct };
  }, [allRuns]);

  const warmupItems = useMemo(
    () =>
      sessionCards
        .map((card, idx) => ({ card, idx }))
        .filter((x) => x.card.kind === 'warmup'),
    [sessionCards]
  );

  const mainItems = useMemo(
    () =>
      sessionCards
        .map((card, idx) => ({ card, idx }))
        .filter((x) => x.card.kind !== 'warmup'),
    [sessionCards]
  );

  const matchesFilter = (card: SessionCard) => {
    if (filterMode === 'done') return card.karasState === 'stopped';
    if (filterMode === 'open') return card.karasState !== 'stopped';
    return true;
  };

  const mainSectionLabel =
    eventMode === 'team'
      ? 'Team-Läufe'
      : eventMode === 'rolling'
      ? 'KartRolling Läufe'
      : 'Qualifying Läufe';

  const renderRunItem = (
    card: SessionCard,
    runNumber: number,
    isSelected: boolean,
    onClick: () => void,
    isFinalItem = false
  ) => {
    if (!matchesFilter(card)) return null;

    const activeCnt = card.entries.filter(isEntryActive).length;
    const isDone = card.karasState === 'stopped';
    const isRunning = card.karasState === 'running';
    const isTeam = card.entries.some((e) => e.isTeam);
    const totalSwaps = isTeam
      ? card.entries.reduce((sum, e) => sum + (e.swapCount ?? 0), 0)
      : 0;

    // Kurz-Titel fuer klare Darstellung ohne Abschneiden
    const shortTitle = card.title
      .replace(/^KartRolling\s+/i, '')
      .replace(/^Team-Rennen\s*\(Fahrerwechsel\)\s*•\s*/i, 'Team • ')
      .replace(/\s*\(Top-Finale[^)]*\)/i, ' (Top)')
      .replace(/\s*\(Plätze[^)]*\)/i, '');

    return (
      <button
        key={card.id}
        type="button"
        onClick={onClick}
        className={`w-full text-left px-2.5 py-2 rounded-xl border transition flex items-center gap-2 ${
          isSelected
            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
            : isRunning
            ? 'bg-emerald-500/15 border-emerald-500/60 hover:bg-emerald-500/20'
            : isDone
            ? darkMode
              ? 'bg-[#0D1117]/70 border-slate-800 opacity-75 hover:opacity-100 hover:border-slate-600'
              : 'bg-slate-100/80 border-slate-200 opacity-80 hover:opacity-100'
            : `${subBg} hover:border-amber-500/70`
        }`}
      >
        {/* Status-Icon */}
        <div className="shrink-0">
          {isRunning ? (
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-500 text-slate-950 animate-pulse">
              <Play className="w-3.5 h-3.5 fill-current" />
            </span>
          ) : isDone ? (
            <span
              className={`inline-flex items-center justify-center w-6 h-6 rounded-lg ${
                isSelected
                  ? 'bg-black/20 text-slate-950'
                  : 'bg-sky-500/20 text-sky-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span
              className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-mono text-[11px] font-black ${
                isSelected
                  ? 'bg-black/20 text-slate-950'
                  : isFinalItem
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'bg-slate-500/15 opacity-80'
              }`}
            >
              {runNumber}
            </span>
          )}
        </div>

        {/* Text & Metadaten */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={`text-xs font-black truncate ${
                isDone && !isSelected ? 'line-through decoration-sky-400/70' : ''
              }`}
              title={card.title}
            >
              {shortTitle}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-black shrink-0 ${
                isSelected
                  ? 'bg-black/20 text-slate-950'
                  : activeCnt > 0
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-slate-500/15 opacity-70'
              }`}
            >
              {activeCnt}/{card.entries.length}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px]">
            <span className={isSelected ? 'text-slate-900 font-bold' : 'opacity-65'}>
              {isRunning ? 'Läuft jetzt' : isDone ? 'Gefahren' : 'Offen'}
              {card.durationMinutes ? ` • ${card.durationMinutes}m` : ''}
            </span>
            {isTeam && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-bold ${
                  isSelected ? 'text-slate-900' : 'text-emerald-400'
                }`}
              >
                <Repeat className="w-2.5 h-2.5" />
                {totalSwaps}W
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <aside
      className={`rounded-2xl border shadow-sm p-3.5 space-y-3 xl:sticky xl:top-20 ${cardBg}`}
    >
      {/* Kopf: Titel & Fortschritt */}
      <div className="space-y-2 pb-2.5 border-b border-slate-700/30">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-black text-sm flex items-center gap-1.5">
            <ListChecks className="w-4 h-4 text-amber-500" />
            <span>Renn-Übersicht</span>
          </h3>
          <span className="font-mono text-xs font-black text-amber-400">
            {stats.done}/{stats.total} fertig
          </span>
        </div>

        {/* Fortschrittsbalken */}
        <div className="w-full h-2 rounded-full bg-slate-700/40 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-300"
            style={{ width: `${stats.progressPct}%` }}
          />
        </div>

        {/* 3 Zähler-Kacheln: Gefahren / Läuft / Noch offen */}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className={`px-2 py-1.5 rounded-xl border ${subBg}`}>
            <div className="text-sm font-mono font-black text-sky-400 leading-none">
              {stats.done}
            </div>
            <div className="text-[10px] font-bold opacity-70 mt-0.5">Gefahren</div>
          </div>
          <div className={`px-2 py-1.5 rounded-xl border ${subBg}`}>
            <div className="text-sm font-mono font-black text-emerald-400 leading-none">
              {stats.running}
            </div>
            <div className="text-[10px] font-bold opacity-70 mt-0.5">Läuft</div>
          </div>
          <div className={`px-2 py-1.5 rounded-xl border ${subBg}`}>
            <div className="text-sm font-mono font-black text-amber-400 leading-none">
              {stats.open}
            </div>
            <div className="text-[10px] font-bold opacity-70 mt-0.5">Noch offen</div>
          </div>
        </div>

        {/* Filter */}
        <div className={`grid grid-cols-3 gap-1 p-0.5 rounded-xl border text-[11px] ${subBg}`}>
          {(
            [
              { id: 'all', label: `Alle (${stats.total})` },
              { id: 'open', label: `Offen (${stats.open + stats.running})` },
              { id: 'done', label: `Fertig (${stats.done})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`py-1 rounded-lg font-black transition ${
                filterMode === f.id
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollbare vertikale Lauf-Liste */}
      <div className="space-y-3 max-h-[66vh] overflow-y-auto pr-0.5">
        {/* Abschnitt 1: Warm-up */}
        {warmupItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider opacity-75 px-1">
              <span className="flex items-center gap-1 text-orange-400">
                <Flame className="w-3.5 h-3.5" />
                Warm-up
              </span>
              <span className="font-mono">
                {warmupItems.filter((x) => x.card.karasState === 'stopped').length}/
                {warmupItems.length}
              </span>
            </div>
            <div className="space-y-1">
              {warmupItems.map(({ card, idx }) =>
                renderRunItem(
                  card,
                  idx + 1,
                  activeArea === 'live' && idx === activeCardIndex,
                  () => onSelectSessionIndex(idx)
                )
              )}
            </div>
          </div>
        )}

        {/* Abschnitt 2: Qualifying / KartRolling / Team */}
        {mainItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider opacity-75 px-1">
              <span className="flex items-center gap-1 text-emerald-400">
                <Clock className="w-3.5 h-3.5" />
                {mainSectionLabel}
              </span>
              <span className="font-mono">
                {mainItems.filter((x) => x.card.karasState === 'stopped').length}/
                {mainItems.length}
              </span>
            </div>
            <div className="space-y-1">
              {mainItems.map(({ card, idx }) =>
                renderRunItem(
                  card,
                  idx + 1,
                  activeArea === 'live' && idx === activeCardIndex,
                  () => onSelectSessionIndex(idx)
                )
              )}
            </div>
          </div>
        )}

        {/* Abschnitt 3: Finalläufe */}
        <div className="space-y-1.5 pt-1 border-t border-slate-700/30">
          <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider opacity-75 px-1">
            <span className="flex items-center gap-1 text-amber-400">
              <Trophy className="w-3.5 h-3.5" />
              Finalläufe
            </span>
            {finalCards.length > 0 && (
              <span className="font-mono">
                {finalCards.filter((c) => c.karasState === 'stopped').length}/
                {finalCards.length}
              </span>
            )}
          </div>

          {finalCards.length > 0 ? (
            <div className="space-y-1">
              {finalCards.map((fc, idx) =>
                renderRunItem(
                  fc,
                  sessionCards.length + idx + 1,
                  activeArea === 'finals' && idx === activeFinalIndex,
                  () => onSelectFinalIndex(idx),
                  true
                )
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenFinals}
              className={`w-full px-3 py-2 rounded-xl border border-dashed text-xs font-bold flex items-center justify-center gap-1.5 hover:border-amber-500 transition ${subBg}`}
            >
              <Flag className="w-3.5 h-3.5 text-amber-400" />
              <span>Finalläufe vorbereiten →</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
