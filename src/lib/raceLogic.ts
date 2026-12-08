// src/lib/raceLogic.ts
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import {
  Driver,
  KartItem,
  KartSlotAssignment,
  KartAssignmentMode,
  RaceGroup,
  SessionCard,
  SessionDriverEntry,
  OverallDriverStanding,
  FinalOverallEntry,
  EventMode,
  FinalSplitMode,
  FleetType,
  RaceTeam,
} from '../types/kart';

export const ADULT_FLEET: KartItem[] = [
  ...Array.from({ length: 14 }, (_, i) => ({
    id: i + 1,
    name: `Kart ${i + 1}`,
    active: true,
    category: 'adult' as const,
  })),
  {
    id: 15,
    name: 'Kart 15',
    active: false,
    category: 'adult' as const,
  },
];

export const JUNIOR_FLEET: KartItem[] = Array.from({ length: 8 }, (_, i) => ({
  id: 101 + i,
  name: `Kids ${i + 1}`,
  active: false,
  category: 'junior' as const,
}));

export const INITIAL_COMBINED_FLEET: KartItem[] = [
  ...ADULT_FLEET,
  ...JUNIOR_FLEET,
];

export const DEFAULT_TEAMS: RaceTeam[] = [
  {
    id: 1,
    name: 'Team Racing 1',
    drivers: ['Max', 'Lukas'],
    activeDriverIndex: 0,
    swapCount: 0,
    swapHistory: [],
  },
  {
    id: 2,
    name: 'Team Racing 2',
    drivers: ['Sarah', 'Tom'],
    activeDriverIndex: 0,
    swapCount: 0,
    swapHistory: [],
  },
  {
    id: 3,
    name: 'Team Racing 3',
    drivers: ['Marco', 'Tim'],
    activeDriverIndex: 0,
    swapCount: 0,
    swapHistory: [],
  },
  {
    id: 4,
    name: 'Team Racing 4',
    drivers: ['Lisa', 'Jan'],
    activeDriverIndex: 0,
    swapCount: 0,
    swapHistory: [],
  },
];

export function teamsToDrivers(teams: RaceTeam[]): Driver[] {
  return teams.map((t) => ({ id: t.id, name: t.name }));
}

export function isUnassignedEntry(entry: SessionDriverEntry): boolean {
  return Boolean(entry.unassigned || entry.driverId <= 0);
}

export function ensureCompleteFleet(karts: KartItem[]): KartItem[] {
  if (!Array.isArray(karts) || karts.length === 0) {
    return INITIAL_COMBINED_FLEET.map((k) => ({ ...k }));
  }
  const hasJunior = karts.some((k) => k.category === 'junior' || k.name.startsWith('Kids'));
  const hasKart15 = karts.some((k) => k.id === 15 || k.name === 'Kart 15');
  const merged = karts.map((k) => ({ ...k }));
  if (!hasKart15) {
    merged.push({ id: 15, name: 'Kart 15', active: false, category: 'adult' });
  }
  if (!hasJunior) {
    merged.push(...JUNIOR_FLEET.map((k) => ({ ...k })));
  }
  return merged;
}

export function applyFleetPreset(karts: KartItem[], preset: FleetType): KartItem[] {
  const base = ensureCompleteFleet(karts);
  return base.map((k) => {
    const isJunior = k.category === 'junior' || k.name.startsWith('Kids');
    const isCustom = k.category === 'custom';
    if (isCustom) {
      return { ...k };
    }
    if (preset === 'adult') {
      return { ...k, active: !isJunior && k.id !== 15 };
    }
    if (preset === 'junior') {
      return { ...k, active: isJunior };
    }
    return { ...k, active: k.id !== 15 ? true : k.active };
  });
}

export function isEntryActive(entry: SessionDriverEntry): boolean {
  const bt = parseFloat(entry.bestTime);
  const lt = parseFloat(entry.lastTime);
  return Boolean(
    entry.transponderActive ||
      entry.laps > 0 ||
      (!isNaN(bt) && bt > 0) ||
      (!isNaN(lt) && lt > 0)
  );
}

/**
 * Erzeugt die feste, geordnete Liste aktiver Karts fuer eine Gruppe.
 * - Deaktivierte Karts werden strikt entfernt.
 * - Karts bleiben IMMER in der festen Flotten-Reihenfolge (kein Block-Verschieben!).
 * - Wenn der Nutzer explizit Karts abwaehlt (hasExplicitSelection=true), wird NICHT heimlich aufgefuellt.
 */
function buildFixedGroupKarts(
  slotCount: number,
  activeNames: string[],
  customList?: string[],
  hasExplicitSelection: boolean = false
): string[] {
  const activeSet = new Set(activeNames);

  if (hasExplicitSelection && Array.isArray(customList)) {
    const selectedSet = new Set(customList.filter((kn) => activeSet.has(kn)));
    // Immer in der festen Reihenfolge der aktiven Flotte sortieren (nie durcheinanderwuerfeln!)
    return activeNames.filter((kn) => selectedSet.has(kn)).slice(0, slotCount);
  }

  const result: string[] = [];
  if (Array.isArray(customList) && customList.length > 0) {
    const selectedSet = new Set(customList.filter((kn) => activeSet.has(kn)));
    for (const kn of activeNames) {
      if (selectedSet.has(kn)) {
        result.push(kn);
        if (result.length >= slotCount) break;
      }
    }
  }

  for (const kn of activeNames) {
    if (result.length >= slotCount) break;
    if (!result.includes(kn)) {
      result.push(kn);
    }
  }

  while (result.length < slotCount && activeNames.length > 0) {
    result.push(activeNames[result.length % activeNames.length]);
  }

  return result;
}

/**
 * Berechnet gerechte oder top-gefuellte Final-Gruppengroessen.
 * Beispiel 10 Fahrer bei max. 7 Karts:
 * - 'balanced' (Standard): [5, 5] (niemand faehrt zu dritt!)
 * - 'fill_top': [7, 3]
 */
export function computeFinalGroupSizes(
  totalDrivers: number,
  cap: number,
  splitMode: FinalSplitMode = 'balanced'
): number[] {
  if (totalDrivers <= 0 || cap <= 0) return [];
  const groupCount = Math.ceil(totalDrivers / cap);
  if (groupCount <= 1) return [totalDrivers];

  if (splitMode === 'fill_top') {
    const sizes: number[] = [];
    let rem = totalDrivers;
    for (let i = 0; i < groupCount; i++) {
      const take = Math.min(cap, rem);
      if (take > 0) sizes.push(take);
      rem -= take;
    }
    return sizes;
  }

  // Gerechte Aufteilung (Standard): z. B. 10 -> [5, 5], 11 -> [6, 5], 13 -> [7, 6]
  const base = Math.floor(totalDrivers / groupCount);
  let remainder = totalDrivers % groupCount;
  const sizes: number[] = [];
  for (let i = 0; i < groupCount; i++) {
    sizes.push(base + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder--;
  }
  return sizes;
}

export function buildBalancedGroups(
  drivers: Driver[],
  maxKartsOnTrack: number,
  activeKarts: KartItem[],
  customGroupKarts: Record<string, string[]> = {},
  manualDriverKarts: Record<number, string> = {},
  assignmentMode: KartAssignmentMode = 'manual',
  manualDriverGroups: Record<number, number> = {}
): RaceGroup[] {
  const availableCount = Math.max(1, activeKarts.length);
  const safeMax = Math.max(1, maxKartsOnTrack || 1);
  const effectiveLimit = Math.min(safeMax, availableCount);
  if (drivers.length === 0 || effectiveLimit <= 0) return [];

  const groupCount = Math.ceil(drivers.length / effectiveLimit);
  const targetSizes = computeFinalGroupSizes(drivers.length, effectiveLimit, 'balanced');

  const hasManualGroups = Object.keys(manualDriverGroups || {}).length > 0;
  const buckets: Driver[][] = Array.from({ length: groupCount }, () => []);

  if (!hasManualGroups || groupCount <= 1) {
    let cursor = 0;
    for (let i = 0; i < groupCount; i++) {
      const sz = targetSizes[i] ?? 0;
      buckets[i] = drivers.slice(cursor, cursor + sz);
      cursor += sz;
    }
  } else {
    // 1) Manuell zugeordnete Fahrer in ihre Wunschgruppe setzen
    const unassignedToGroup: Driver[] = [];
    drivers.forEach((d) => {
      const rawIdx = manualDriverGroups[d.id];
      if (typeof rawIdx === 'number' && !isNaN(rawIdx) && rawIdx >= 0 && rawIdx < groupCount) {
        buckets[rawIdx].push(d);
      } else {
        unassignedToGroup.push(d);
      }
    });

    // 2) Alle uebrigen Fahrer gerecht auf die kleinsten Gruppen verteilen
    unassignedToGroup.forEach((d) => {
      let bestIdx = 0;
      for (let i = 1; i < groupCount; i++) {
        if (buckets[i].length < buckets[bestIdx].length) {
          bestIdx = i;
        }
      }
      buckets[bestIdx].push(d);
    });
  }

  const groups: RaceGroup[] = [];
  const activeNames = activeKarts.map((k) => k.name);
  const activeSet = new Set(activeNames);

  for (let i = 0; i < groupCount; i++) {
    const groupName = `Gruppe ${String.fromCharCode(65 + i)}`;
    const groupDrivers = buckets[i];
    const size = groupDrivers.length;

    // 1) Feste Kart-Liste der Gruppe strikt aus den oben aktiven Karts aufbauen
    //    (Nummern bleiben immer in Flotten-Reihenfolge und verschieben sich NICHT!)
    const hasExplicitSelection = Object.prototype.hasOwnProperty.call(
      customGroupKarts,
      groupName
    );
    const customList = hasExplicitSelection ? customGroupKarts[groupName] : undefined;
    const fixedKarts = buildFixedGroupKarts(
      size,
      activeNames,
      customList,
      hasExplicitSelection
    );

    // 2) Manuelle Fahrer-Zuweisungen (nur fuer aktive Karts aus fixedKarts & Fahrer dieser Gruppe)
    const fixedKartSet = new Set(fixedKarts);
    const driverByKart = new Map<string, number>();
    const assignedDriverIds = new Set<number>();

    groupDrivers.forEach((d) => {
      const mk = (manualDriverKarts[d.id] || '').trim();
      if (mk && activeSet.has(mk) && fixedKartSet.has(mk) && !driverByKart.has(mk)) {
        driverByKart.set(mk, d.id);
        assignedDriverIds.add(d.id);
      }
    });

    // 3) Kart-Slots in exakt der festen Kart-Reihenfolge aufbauen
    const remainingDrivers = groupDrivers.filter((d) => !assignedDriverIds.has(d.id));
    let remCursor = 0;

    const kartSlots: KartSlotAssignment[] = fixedKarts.map((kartName) => {
      const manualDriverId = driverByKart.get(kartName);
      if (manualDriverId !== undefined) {
        return { kartName, driverId: manualDriverId, manual: true };
      }
      if (assignmentMode === 'auto' && remCursor < remainingDrivers.length) {
        const autoDriver = remainingDrivers[remCursor++];
        return { kartName, driverId: autoDriver.id, manual: false };
      }
      return { kartName, driverId: null, manual: false };
    });

    groups.push({
      id: `grp-${i}`,
      name: groupName,
      drivers: groupDrivers,
      assignedKarts: fixedKarts,
      kartSlots,
    });
  }

  return groups;
}

export function getQualiTurnCount(
  mode: EventMode,
  gpQualiCount: number,
  groups: RaceGroup[]
): number {
  if (mode === 'team') return 1;
  if (mode === 'gp') return Math.max(1, gpQualiCount);
  return Math.max(
    1,
    groups.reduce((max, g) => Math.max(max, g.drivers.length), 0)
  );
}

function makeTeamFields(
  teamObj: RaceTeam | undefined,
  prevEntry: SessionDriverEntry | undefined,
  requiredSwaps: number,
  useTeamSwapDefaults: boolean
): Partial<SessionDriverEntry> {
  if (!teamObj) return {};
  const activeIdx = Math.min(
    teamObj.activeDriverIndex || 0,
    Math.max(0, teamObj.drivers.length - 1)
  );
  return {
    isTeam: true,
    teamDrivers: [...teamObj.drivers],
    activeTeamDriverIndex: prevEntry?.activeTeamDriverIndex ?? activeIdx,
    activeTeamDriver:
      prevEntry?.activeTeamDriver || teamObj.drivers[activeIdx] || teamObj.name,
    swapCount: prevEntry?.swapCount ?? (useTeamSwapDefaults ? teamObj.swapCount ?? 0 : 0),
    requiredSwaps,
    swapHistory:
      prevEntry?.swapHistory ?? (useTeamSwapDefaults ? teamObj.swapHistory ?? [] : []),
  };
}

function buildEntriesForKartSlots(
  fixedKarts: string[],
  slotDrivers: (Driver | null)[],
  slotManualFlags: boolean[],
  prevCard: SessionCard | undefined,
  mode: EventMode,
  teamById: Map<number, RaceTeam>,
  requiredSwaps: number,
  useTeamSwapDefaults: boolean
): SessionDriverEntry[] {
  return fixedKarts.map((kartName, slotIdx) => {
    const drv = slotDrivers[slotIdx] ?? null;
    const isManual = Boolean(slotManualFlags[slotIdx]);
    const prevByKart = prevCard?.entries.find((e) => e.kartName === kartName);
    const prevByDriver =
      drv ? prevCard?.entries.find((e) => e.driverId === drv.id) : undefined;
    const prevEntry = prevByKart || prevByDriver;

    if (!drv) {
      return {
        driverId: -(slotIdx + 1),
        driverName: '– Nicht zugewiesen –',
        kartName,
        unassigned: true,
        manualKart: false,
        bestTime: prevByKart?.bestTime || '',
        lastTime: prevByKart?.lastTime || '',
        laps: prevByKart?.laps ?? 0,
        transponderActive: prevByKart?.transponderActive ?? false,
        exactKartName: prevByKart?.exactKartName,
        transponderId: prevByKart?.transponderId,
        funkId: prevByKart?.funkId,
      };
    }

    const teamObj = mode === 'team' ? teamById.get(drv.id) : undefined;
    return {
      driverId: drv.id,
      driverName: drv.name,
      kartName,
      unassigned: false,
      manualKart: isManual,
      bestTime: prevByKart?.bestTime || prevByDriver?.bestTime || '',
      lastTime: prevByKart?.lastTime || prevByDriver?.lastTime || '',
      laps: prevByKart?.laps ?? prevByDriver?.laps ?? 0,
      transponderActive:
        prevByKart?.transponderActive ?? prevByDriver?.transponderActive ?? false,
      exactKartName: prevByKart?.exactKartName || prevByDriver?.exactKartName,
      transponderId: prevByKart?.transponderId || prevByDriver?.transponderId,
      funkId: prevByKart?.funkId || prevByDriver?.funkId,
      ...makeTeamFields(teamObj, prevEntry, requiredSwaps, useTeamSwapDefaults),
    };
  });
}

function syncNonWaitingCardMeta(
  prevCard: SessionCard,
  driverById: Map<number, Driver>,
  mode: EventMode,
  teamById: Map<number, RaceTeam>,
  requiredSwaps: number
): SessionCard {
  return {
    ...prevCard,
    entries: prevCard.entries.map((e) => {
      if (isUnassignedEntry(e)) return e;
      const freshDriver = driverById.get(e.driverId);
      const teamObj = mode === 'team' ? teamById.get(e.driverId) : undefined;
      return {
        ...e,
        driverName: freshDriver ? freshDriver.name : e.driverName,
        ...(teamObj
          ? {
              isTeam: true,
              teamDrivers: [...teamObj.drivers],
              requiredSwaps,
            }
          : {}),
      };
    }),
  };
}

export function generateQualiSessionCards(
  groups: RaceGroup[],
  activeKarts: KartItem[],
  mode: EventMode,
  hasWarmup: boolean,
  qualiTurns: number,
  existingCards: SessionCard[] = [],
  manualDriverKarts: Record<number, string> = {},
  teams: RaceTeam[] = [],
  requiredSwaps: number = 2,
  teamDurationMin: number = 30,
  assignmentMode: KartAssignmentMode = 'manual'
): SessionCard[] {
  const teamById = new Map<number, RaceTeam>();
  teams.forEach((tm) => teamById.set(tm.id, tm));

  const driverById = new Map<number, Driver>();
  groups.forEach((g) => g.drivers.forEach((d) => driverById.set(d.id, d)));

  const activeNames = activeKarts.map((k) => k.name);
  const activeSet = new Set(activeNames);
  const cards: SessionCard[] = [];
  if (groups.length === 0 || activeKarts.length === 0) return cards;

  // Hilfsfunktion: Basisslots (Kart -> Fahrer) fuer eine Gruppe ermitteln
  const getGroupBaseSlots = (group: RaceGroup) => {
    const fixedKarts =
      group.assignedKarts.length > 0
        ? group.assignedKarts.filter((kn) => activeSet.has(kn))
        : buildFixedGroupKarts(group.drivers.length, activeNames);
    const slots =
      group.kartSlots && group.kartSlots.length === fixedKarts.length
        ? group.kartSlots
        : fixedKarts.map((kartName, idx) => {
            const drv = group.drivers.find(
              (d) => (manualDriverKarts[d.id] || '').trim() === kartName
            );
            if (drv) return { kartName, driverId: drv.id, manual: true };
            if (assignmentMode === 'auto' && group.drivers[idx]) {
              return { kartName, driverId: group.drivers[idx].id, manual: false };
            }
            return { kartName, driverId: null, manual: false };
          });
    return { fixedKarts, slots };
  };

  // 1) Warm-up Karten
  if (hasWarmup) {
    groups.forEach((group) => {
      const cardId = `warmup-${group.id}`;
      const prevCard = existingCards.find((c) => c.id === cardId);

      if (prevCard && prevCard.karasState !== 'waiting') {
        cards.push(syncNonWaitingCardMeta(prevCard, driverById, mode, teamById, requiredSwaps));
        return;
      }

      const { fixedKarts, slots } = getGroupBaseSlots(group);
      const slotDrivers = slots.map((s) =>
        s.driverId !== null ? driverById.get(s.driverId) || null : null
      );
      const slotManual = slots.map((s) => Boolean(s.manual));

      const entries = buildEntriesForKartSlots(
        fixedKarts,
        slotDrivers,
        slotManual,
        prevCard,
        mode,
        teamById,
        requiredSwaps,
        false
      );

      cards.push({
        id: cardId,
        title: `Warm-up • ${group.name}`,
        subtitle: 'Freies Training • Live-Sortierung nach schnellster Runde',
        kind: 'warmup',
        groupName: group.name,
        turnIndex: -1,
        karasState: prevCard?.karasState || 'waiting',
        durationMinutes: prevCard?.durationMinutes,
        entries,
        restingKarts: activeNames.filter((kn) => !fixedKarts.includes(kn)),
      });
    });
  }

  // 2) Qualifying / KartRolling / Team-Rennen Karten
  for (let t = 0; t < qualiTurns; t++) {
    groups.forEach((group) => {
      const cardId = `quali-${group.id}-t${t + 1}`;
      const prevCard = existingCards.find((c) => c.id === cardId);

      if (prevCard && prevCard.karasState !== 'waiting') {
        cards.push(syncNonWaitingCardMeta(prevCard, driverById, mode, teamById, requiredSwaps));
        return;
      }

      const { fixedKarts, slots } = getGroupBaseSlots(group);
      const n = fixedKarts.length;

      // Bei KartRolling ab Lauf 2 rotieren die FAHRER durch die FESTEN Karts
      // (Kart-Nummern bleiben immer in fester Reihenfolge!)
      const slotDrivers: (Driver | null)[] = [];
      const slotManual: boolean[] = [];

      // Pruefen, ob prevCard fuer diesen spezifischen Lauf schon manuelle Zuweisungen auf aktiven Karts hat
      const prevCardHasOwnManual =
        t > 0 &&
        prevCard &&
        prevCard.entries.length === n &&
        prevCard.entries.every((e) => activeSet.has(e.kartName)) &&
        prevCard.entries.some((e) => e.manualKart && !isUnassignedEntry(e));

      if (prevCardHasOwnManual && prevCard) {
        fixedKarts.forEach((kn) => {
          const match = prevCard.entries.find((e) => e.kartName === kn);
          if (match && !isUnassignedEntry(match)) {
            slotDrivers.push(driverById.get(match.driverId) || { id: match.driverId, name: match.driverName });
            slotManual.push(Boolean(match.manualKart));
          } else {
            slotDrivers.push(null);
            slotManual.push(false);
          }
        });
      } else {
        for (let slotIdx = 0; slotIdx < n; slotIdx++) {
          const sourceIdx = mode === 'rolling' ? (slotIdx - (t % n) + n) % n : slotIdx;
          const srcSlot = slots[sourceIdx];
          const drv =
            srcSlot && srcSlot.driverId !== null
              ? driverById.get(srcSlot.driverId) || null
              : null;
          slotDrivers.push(drv);
          slotManual.push(Boolean(srcSlot?.manual && drv));
        }
      }

      const entries = buildEntriesForKartSlots(
        fixedKarts,
        slotDrivers,
        slotManual,
        prevCard,
        mode,
        teamById,
        requiredSwaps,
        true
      );

      cards.push({
        id: cardId,
        title:
          mode === 'team'
            ? `Team-Rennen (Fahrerwechsel) • ${group.name}`
            : mode === 'rolling'
            ? `KartRolling Lauf ${t + 1}/${qualiTurns} • ${group.name}`
            : `Qualifying ${t + 1}/${qualiTurns} • ${group.name}`,
        subtitle:
          mode === 'team'
            ? `Langstrecke mit Fahrerwechsel (Soll: ${requiredSwaps} Wechsel) • Wertung nach Runden`
            : mode === 'rolling'
            ? 'Jeder fährt jedes Kart der Gruppe • Bestzeit zählt für die Gesamtsumme'
            : 'Qualifikationslauf • Live-Sortierung nach schnellster Runde',
        kind: 'quali',
        groupName: group.name,
        turnIndex: t,
        karasState: prevCard?.karasState || 'waiting',
        durationMinutes:
          prevCard?.durationMinutes ?? (mode === 'team' ? teamDurationMin : undefined),
        entries,
        restingKarts: activeNames.filter((kn) => !fixedKarts.includes(kn)),
      });
    });
  }

  return cards;
}

export function applyGroupKartPoolToCards(
  cards: SessionCard[],
  groupName: string,
  newGroupKarts: string[],
  _mode: EventMode
): SessionCard[] {
  // Wartende Karten werden direkt ueber groups + generateQualiSessionCards synchronisiert;
  // laufende/beendete Karten bleiben unveraendert, und bei wartenden Karten werden keine Fahrer verschoben.
  if (newGroupKarts.length === 0) return cards;
  const keepSet = new Set(newGroupKarts);

  return cards.map((card) => {
    if (card.groupName !== groupName || card.karasState !== 'waiting') {
      return card;
    }
    const existingByKart = new Map<string, SessionDriverEntry>();
    card.entries.forEach((e) => existingByKart.set(e.kartName, e));

    const updatedEntries: SessionDriverEntry[] = newGroupKarts.map((kn, idx) => {
      const kept = existingByKart.get(kn);
      if (kept) return kept;
      return {
        driverId: -(idx + 1),
        driverName: '– Nicht zugewiesen –',
        kartName: kn,
        unassigned: true,
        manualKart: false,
        bestTime: '',
        lastTime: '',
        laps: 0,
        transponderActive: false,
      };
    });

    return {
      ...card,
      entries: updatedEntries,
      restingKarts: card.entries
        .map((e) => e.kartName)
        .filter((kn) => !keepSet.has(kn)),
    };
  });
}

export function sortSessionEntries(
  card: SessionCard,
  onlyActiveTransponders: boolean = false
): SessionDriverEntry[] {
  const base = onlyActiveTransponders
    ? card.entries.filter(isEntryActive)
    : [...card.entries];

  // Vor Rennstart (noch keine Runden/Zeiten):
  // - Im Finale nach Startplatz (Pole P1, P2, P3...) sortieren!
  // - Im Warm-up / Qualifying bleibt die feste Kart-Reihenfolge erhalten.
  const anyRaceData = base.some(
    (e) => e.laps > 0 || (parseFloat(e.bestTime) > 0 && !isNaN(parseFloat(e.bestTime)))
  );
  if (!anyRaceData) {
    if (card.kind === 'final') {
      return base.sort((a, b) => (a.gridPos ?? 99) - (b.gridPos ?? 99));
    }
    return base;
  }

  const isTeamRace = card.entries.some((e) => Boolean(e.isTeam));
  if (card.kind === 'final' || isTeamRace) {
    return base.sort((a, b) => {
      if (b.laps !== a.laps) return b.laps - a.laps;
      const tA = parseFloat(a.bestTime);
      const tB = parseFloat(b.bestTime);
      const validA = !isNaN(tA) && tA > 0 ? tA : 999999;
      const validB = !isNaN(tB) && tB > 0 ? tB : 999999;
      if (validA !== validB) return validA - validB;
      return (a.gridPos ?? 99) - (b.gridPos ?? 99);
    });
  }

  return base.sort((a, b) => {
    const tA = parseFloat(a.bestTime);
    const tB = parseFloat(b.bestTime);
    const validA = !isNaN(tA) && tA > 0 ? tA : 999999;
    const validB = !isNaN(tB) && tB > 0 ? tB : 999999;
    if (validA !== validB) return validA - validB;
    if (b.laps !== a.laps) return b.laps - a.laps;
    return 0;
  });
}

export function calculateOverallQualiStandings(
  groups: RaceGroup[],
  cards: SessionCard[],
  qualiTurns: number,
  _mode: EventMode,
  maxKartsOnTrack: number = 8,
  activeKartsCount: number = 8,
  finalSplitMode: FinalSplitMode = 'balanced'
): OverallDriverStanding[] {
  const qualiCards = cards.filter((c) => c.kind === 'quali');
  const standings: OverallDriverStanding[] = [];

  groups.forEach((group) => {
    group.drivers.forEach((driver) => {
      const turnTimes: (number | null)[] = [];
      const turnKarts: string[] = [];
      let anyActivity = false;

      for (let t = 0; t < qualiTurns; t++) {
        // Zuerst in der eigenen Gruppe suchen, dann auch in allen anderen Quali-Karten desselben Durchgangs
        // (falls der Fahrer live einem Kart in einer anderen Gruppe zugewiesen wurde)
        const ownCard = qualiCards.find(
          (c) => c.groupName === group.name && c.turnIndex === t
        );
        let entry = ownCard?.entries.find(
          (e) => !isUnassignedEntry(e) && e.driverId === driver.id
        );
        if (!entry) {
          for (const c of qualiCards) {
            if (c.turnIndex !== t) continue;
            const found = c.entries.find(
              (e) => !isUnassignedEntry(e) && e.driverId === driver.id
            );
            if (found) {
              entry = found;
              break;
            }
          }
        }

        if (entry && isEntryActive(entry)) {
          anyActivity = true;
        }
        const parsed = entry ? parseFloat(entry.bestTime) : NaN;
        turnTimes.push(!isNaN(parsed) && parsed > 0 ? parsed : null);
        turnKarts.push(entry?.kartName || '–');
      }

      const validTimes = turnTimes.filter((v): v is number => v !== null);
      const completedTurns = validTimes.length;
      const totalTime =
        completedTurns > 0 ? validTimes.reduce((a, b) => a + b, 0) : null;
      const bestLap = completedTurns > 0 ? Math.min(...validTimes) : null;

      standings.push({
        driverId: driver.id,
        driverName: driver.name,
        groupName: group.name,
        turnTimes,
        turnKarts,
        completedTurns,
        totalTime,
        bestLap,
        hasAnyActivity: anyActivity || completedTurns > 0,
        rank: 0,
        groupRank: 0,
        targetFinalName: '',
        targetGridPos: 0,
      });
    });
  });

  standings.sort((a, b) => {
    if (b.completedTurns !== a.completedTurns) {
      return b.completedTurns - a.completedTurns;
    }
    const sumA = a.totalTime ?? 999999;
    const sumB = b.totalTime ?? 999999;
    if (sumA !== sumB) return sumA - sumB;
    const bestA = a.bestLap ?? 999999;
    const bestB = b.bestLap ?? 999999;
    return bestA - bestB;
  });

  const cap = Math.min(Math.max(1, maxKartsOnTrack), Math.max(1, activeKartsCount));
  const tierSizes = computeFinalGroupSizes(standings.length, cap, finalSplitMode);
  const groupCounters: Record<string, number> = {};

  // Mapping Index -> (tierIndex, gridPos innerhalb dieses Finales)
  const slotMeta: { tierIndex: number; gridPos: number }[] = [];
  tierSizes.forEach((sz, tIdx) => {
    for (let pos = 1; pos <= sz; pos++) {
      slotMeta.push({ tierIndex: tIdx, gridPos: pos });
    }
  });

  return standings.map((s, idx) => {
    const overallRank = idx + 1;
    const meta = slotMeta[idx] || {
      tierIndex: Math.floor(idx / cap),
      gridPos: (idx % cap) + 1,
    };
    const tierLetter = String.fromCharCode(65 + meta.tierIndex);
    const targetFinalName = `Finale Gruppe ${tierLetter}`;
    const targetGridPos = meta.gridPos;

    groupCounters[s.groupName] = (groupCounters[s.groupName] || 0) + 1;

    return {
      ...s,
      rank: overallRank,
      groupRank: groupCounters[s.groupName],
      targetFinalName,
      targetGridPos,
    };
  });
}

export function buildFinalCardsFromStandings(
  standings: OverallDriverStanding[],
  maxKartsOnTrack: number,
  activeKarts: KartItem[],
  existingFinalCards: SessionCard[] = [],
  groups: RaceGroup[] = [],
  _manualDriverKarts: Record<number, string> = {},
  eventMode: EventMode = 'rolling',
  teams: RaceTeam[] = [],
  requiredSwaps: number = 2,
  finalSplitMode: FinalSplitMode = 'balanced'
): SessionCard[] {
  const teamById = new Map<number, RaceTeam>();
  teams.forEach((tm) => teamById.set(tm.id, tm));

  const activeNames = activeKarts.map((k) => k.name);
  const activeSet = new Set(activeNames);
  const cap = Math.min(Math.max(1, maxKartsOnTrack), Math.max(1, activeKarts.length));
  if (cap <= 0 || standings.length === 0) return [];

  const hasAnyQualiData = standings.some((s) => s.hasAnyActivity);
  const eligibleStandings = hasAnyQualiData
    ? standings.filter((s) => s.hasAnyActivity)
    : standings;

  const tierSizes = computeFinalGroupSizes(eligibleStandings.length, cap, finalSplitMode);
  const tiers: SessionCard[] = [];
  let cursor = 0;

  for (let tier = 0; tier < tierSizes.length; tier++) {
    const letter = String.fromCharCode(65 + tier);
    const tierSize = tierSizes[tier];
    const slice = eligibleStandings.slice(cursor, cursor + tierSize);
    const rankFrom = cursor + 1;
    const rankTo = cursor + slice.length;
    cursor += tierSize;

    const cardId = `final-tier-${letter}`;
    const prevCard = existingFinalCards.find((c) => c.id === cardId);

    // Laufende oder tatsaechlich gefahrene Finallaeufe (mit Runden/Zeiten) schuetzen;
    // ein leerer 'stopped'-Zustand (0 Runden, keine Zeiten) wird sauber auf 'waiting' zurueckgesetzt!
    const prevHasRealRaceData = Boolean(
      prevCard?.entries.some(
        (e) =>
          e.laps > 0 ||
          (e.bestTime && !isNaN(parseFloat(e.bestTime)) && parseFloat(e.bestTime) > 0)
      )
    );
    if (
      prevCard &&
      (prevCard.karasState === 'running' ||
        (prevCard.karasState === 'stopped' && prevHasRealRaceData))
    ) {
      tiers.push(prevCard);
      continue;
    }

    const matchingGroup = groups.find((g) => g.name === `Gruppe ${letter}`) || groups[0];
    const fixedFinalKarts = buildFixedGroupKarts(
      slice.length,
      activeNames,
      matchingGroup?.assignedKarts || []
    );

    const groupTitle =
      tier === 0
        ? `Finale Gruppe A (Top-Finale • Plätze ${rankFrom}–${rankTo})`
        : `Finale Gruppe ${letter} (Plätze ${rankFrom}–${rankTo})`;

    // Duplikatfreie Kart-Vergabe streng aus aktiven Karts (Bug #7 Fix!)
    const usedFinalKarts = new Set<string>();
    const assignedKartByDriver = new Map<number, string>();

    // Pass 1: Nur explizit im Finale selbst fixierte Karts beibehalten;
    // sonst Pole P1 -> 1. aktives Kart, Pole P2 -> 2. aktives Kart usw. (sauber & duplikatfrei!)
    slice.forEach((st) => {
      const prevEntry = prevCard?.entries.find(
        (e) => !isUnassignedEntry(e) && e.driverId === st.driverId
      );
      const preferred =
        prevEntry?.manualKart && prevEntry.kartName && activeSet.has(prevEntry.kartName)
          ? prevEntry.kartName
          : '';

      if (preferred && !usedFinalKarts.has(preferred)) {
        usedFinalKarts.add(preferred);
        assignedKartByDriver.set(st.driverId, preferred);
      }
    });

    // Pass 2: Restliche Finalisten auf freie aktive Karts verteilen
    const freeFinalKarts = [
      ...fixedFinalKarts.filter((kn) => !usedFinalKarts.has(kn)),
      ...activeNames.filter((kn) => !usedFinalKarts.has(kn) && !fixedFinalKarts.includes(kn)),
    ];
    let fkCursor = 0;

    const entries: SessionDriverEntry[] = slice.map((st, idx) => {
      const prevEntry = prevCard?.entries.find(
        (e) => !isUnassignedEntry(e) && e.driverId === st.driverId
      );
      const chosenKart =
        assignedKartByDriver.get(st.driverId) ||
        freeFinalKarts[fkCursor++] ||
        fixedFinalKarts[idx % fixedFinalKarts.length] ||
        activeNames[idx % activeNames.length] ||
        `Kart ${idx + 1}`;
      usedFinalKarts.add(chosenKart);

      const teamObj = eventMode === 'team' ? teamById.get(st.driverId) : undefined;
      const activeIdx = teamObj
        ? Math.min(teamObj.activeDriverIndex || 0, Math.max(0, teamObj.drivers.length - 1))
        : 0;
      const isTeamEntry = Boolean(teamObj || prevEntry?.isTeam);
      const teamRoster = teamObj
        ? [...teamObj.drivers]
        : prevEntry?.teamDrivers || [];

      return {
        driverId: st.driverId,
        driverName: st.driverName,
        kartName: chosenKart,
        unassigned: false,
        manualKart: Boolean(prevEntry?.manualKart),
        bestTime: prevEntry?.bestTime || '',
        lastTime: prevEntry?.lastTime || '',
        laps: prevEntry?.laps ?? 0,
        transponderActive: prevEntry?.transponderActive ?? false,
        gridPos: idx + 1,
        qualiRank: st.rank,
        qualiTime: st.totalTime,
        ...(isTeamEntry
          ? {
              isTeam: true,
              teamDrivers: teamRoster,
              activeTeamDriverIndex: prevEntry?.activeTeamDriverIndex ?? activeIdx,
              activeTeamDriver:
                prevEntry?.activeTeamDriver || teamRoster[activeIdx] || st.driverName,
              swapCount: prevEntry?.swapCount ?? 0,
              requiredSwaps: prevEntry?.requiredSwaps ?? requiredSwaps,
              swapHistory: prevEntry?.swapHistory ?? [],
            }
          : {}),
      };
    });

    // Startaufstellung strikt nach Pole P1, P2, P3... beibehalten!
    entries.sort((a, b) => (a.gridPos ?? 99) - (b.gridPos ?? 99));

    tiers.push({
      id: cardId,
      title: groupTitle,
      subtitle:
        eventMode === 'team'
          ? `Team-Finale mit Fahrerwechsel (Soll: ${requiredSwaps} Wechsel) • Wertung nach Rundenanzahl`
          : tier === 0
          ? 'Hauptfinale um den Gesamtsieg • Wertung nach Position / Rundenanzahl'
          : `Finallauf Gruppe ${letter} • Eigene Gruppenwertung + Gesamtwertung nach Rundenanzahl`,
      kind: 'final',
      groupName: `Finale Gruppe ${letter}`,
      turnIndex: tier,
      finalTier: tier,
      karasState: prevHasRealRaceData && prevCard ? prevCard.karasState : 'waiting',
      durationMinutes: prevCard?.durationMinutes,
      entries,
      restingKarts: activeNames.filter((kn) => !usedFinalKarts.has(kn)),
    });
  }

  return tiers.reverse();
}

export function calculateCombinedFinalStandings(
  finalCards: SessionCard[],
  mode: 'tiered' | 'direct_laps' = 'tiered',
  onlyActive: boolean = false
): FinalOverallEntry[] {
  if (finalCards.length === 0) return [];

  const cardsByTier = [...finalCards].sort(
    (a, b) => (a.finalTier ?? a.turnIndex) - (b.finalTier ?? b.turnIndex)
  );

  const combined: FinalOverallEntry[] = [];

  cardsByTier.forEach((card) => {
    const sortedGroupEntries = sortSessionEntries(card, onlyActive).filter(
      (entry) => !isUnassignedEntry(entry)
    );
    sortedGroupEntries.forEach((entry, idx) => {
      combined.push({
        overallRank: 0,
        groupRank: idx + 1,
        finalGroupName: card.groupName,
        finalTier: card.finalTier ?? card.turnIndex,
        driverId: entry.driverId,
        driverName: entry.driverName,
        kartName: entry.kartName,
        gridPos: entry.gridPos ?? idx + 1,
        qualiRank: entry.qualiRank ?? 0,
        laps: entry.laps,
        bestTime: entry.bestTime,
        transponderActive: entry.transponderActive,
        karasState: card.karasState,
        isTeam: entry.isTeam,
        teamDrivers: entry.teamDrivers,
        activeTeamDriver: entry.activeTeamDriver,
        swapCount: entry.swapCount,
        requiredSwaps: entry.requiredSwaps,
      });
    });
  });

  if (mode === 'direct_laps') {
    combined.sort((a, b) => {
      if (b.laps !== a.laps) return b.laps - a.laps;
      const tA = parseFloat(a.bestTime) || 999999;
      const tB = parseFloat(b.bestTime) || 999999;
      if (tA !== tB) return tA - tB;
      return a.qualiRank - b.qualiRank;
    });
  }

  return combined.map((item, idx) => ({
    ...item,
    overallRank: idx + 1,
  }));
}
