// src/types/kart.ts
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

export type FleetType = 'adult' | 'junior' | 'combined';
export type KartCategory = 'adult' | 'junior' | 'custom';
export type EventMode = 'gp' | 'rolling' | 'team';
export type KarasState = 'waiting' | 'running' | 'stopped';
export type SessionKind = 'warmup' | 'quali' | 'final';
export type MainTab = 'setup' | 'rotation' | 'live' | 'finals' | 'print';
export type EventSlotId = 'event1' | 'event2';
export type UiExperienceMode = 'easy' | 'pro';
export type KartAssignmentMode = 'manual' | 'auto';
export type FinalSplitMode = 'balanced' | 'fill_top';

export type PrintViewMode =
  | 'rolling_plan'
  | 'quali_total'
  | 'current_card'
  | 'final_group'
  | 'final_overall'
  | 'certificate';

export interface KartItem {
  id: number;
  name: string;
  active: boolean;
  category?: KartCategory;
}

export interface Driver {
  id: number;
  name: string;
}

export interface TeamSwapLogEntry {
  swapNumber: number;
  fromDriver: string;
  toDriver: string;
  atLap: number;
  timeStr: string;
}

export interface RaceTeam {
  id: number;
  name: string;
  drivers: string[];
  activeDriverIndex: number;
  swapCount: number;
  swapHistory?: TeamSwapLogEntry[];
  kartName?: string;
}

export interface KartSlotAssignment {
  kartName: string;
  driverId: number | null;
  manual?: boolean;
}

export interface RaceGroup {
  id: string;
  name: string;
  drivers: Driver[];
  assignedKarts: string[];
  kartSlots?: KartSlotAssignment[];
}

export interface SessionDriverEntry {
  driverId: number;
  driverName: string;
  kartName: string;
  unassigned?: boolean;
  manualKart?: boolean;
  exactKartName?: string;
  transponderId?: string;
  funkId?: string;
  bestTime: string;
  lastTime: string;
  laps: number;
  transponderActive?: boolean;
  gridPos?: number;
  qualiRank?: number;
  qualiTime?: number | null;
  // Team-Rennen / Fahrerwechsel
  isTeam?: boolean;
  teamDrivers?: string[];
  activeTeamDriverIndex?: number;
  activeTeamDriver?: string;
  swapCount?: number;
  requiredSwaps?: number;
  swapHistory?: TeamSwapLogEntry[];
}

export interface SessionCard {
  id: string;
  title: string;
  subtitle: string;
  kind: SessionKind;
  groupName: string;
  turnIndex: number;
  finalTier?: number;
  karasState: KarasState;
  durationMinutes?: number;
  entries: SessionDriverEntry[];
  restingKarts: string[];
}

export interface OverallDriverStanding {
  driverId: number;
  driverName: string;
  groupName: string;
  turnTimes: (number | null)[];
  turnKarts: string[];
  completedTurns: number;
  totalTime: number | null;
  bestLap: number | null;
  hasAnyActivity: boolean;
  rank: number;
  groupRank: number;
  targetFinalName: string;
  targetGridPos: number;
}

export interface FinalOverallEntry {
  overallRank: number;
  groupRank: number;
  finalGroupName: string;
  finalTier: number;
  driverId: number;
  driverName: string;
  kartName: string;
  gridPos: number;
  qualiRank: number;
  laps: number;
  bestTime: string;
  transponderActive?: boolean;
  karasState: KarasState;
  isTeam?: boolean;
  teamDrivers?: string[];
  activeTeamDriver?: string;
  swapCount?: number;
  requiredSwaps?: number;
}

export interface DetectedTransponderRecord {
  kartNum: string;
  exactKartName: string;
  transponderId: string;
  allTransponderIds: string[];
  funkId: string;
  allFunkIds: string[];
  laps: number;
  bestLap: number | null;
  lastLap: number | null;
  active: boolean;
  firstSeen?: number;
}

export interface CatalogTransponderRecord {
  transponderId: string;
  funkId: string;
  kartNum: string;
  exactKartName: string;
  detectedNow: boolean;
}

export interface KarasBridgeSnapshot {
  online: boolean;
  raceActive: boolean;
  currentFile: string;
  updatedAt: number;
  raceNr?: number | null;
  raceMode?: 'time' | 'laps';
  raceDurationMin?: number | null;
  raceDurationSec?: number | null;
  targetLaps?: number | null;
  remainingSec?: number | null;
  detected: DetectedTransponderRecord[];
  catalog: CatalogTransponderRecord[];
  rawPackets: Record<string, unknown>[];
}

export interface EventWorkspaceState {
  eventName: string;
  eventMode: EventMode;
  hasWarmup: boolean;
  gpQualiCount: number;
  warmupDurationMin?: number;
  qualiDurationMin?: number;
  finalDurationMin?: number;
  teamDurationMin?: number;
  requiredSwaps?: number;
  teams?: RaceTeam[];
  maxTrackKarts: number;
  fleetType: FleetType;
  karts: KartItem[];
  rawDriversText: string;
  customGroupKarts: Record<string, string[]>;
  manualDriverKarts: Record<number, string>;
  manualDriverGroups?: Record<number, number>;
  kartAssignmentMode?: KartAssignmentMode;
  finalSplitMode?: FinalSplitMode;
  sessionCards: SessionCard[];
  activeCardIndex: number;
  finalCards: SessionCard[];
  activeFinalIndex: number;
  activeTab: MainTab;
  printMode: PrintViewMode;
}
