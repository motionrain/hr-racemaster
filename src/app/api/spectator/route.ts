// src/app/api/spectator/route.ts
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import { NextResponse } from 'next/server';
import os from 'os';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const SPECTATOR_FILE = path.join(os.tmpdir(), 'racemaster-spectator-live.json');

export interface SpectatorEntry {
  driverId: number;
  driverName: string;
  kartName: string;
  laps: number;
  bestTime: string;
  lastTime: string;
  transponderActive?: boolean;
  gridPos?: number;
  isTeam?: boolean;
  activeTeamDriver?: string;
  swapCount?: number;
  requiredSwaps?: number;
}

export interface SpectatorPayload {
  updatedAt: number;
  slotId: 'event1' | 'event2';
  eventName: string;
  eventMode?: 'gp' | 'rolling' | 'team';
  customLogo?: string;
  sessionTitle: string;
  sessionSubtitle: string;
  sessionKind: 'warmup' | 'quali' | 'final';
  groupName: string;
  karasState: 'waiting' | 'running' | 'stopped';
  raceNumber: number;
  totalRaces: number;
  durationSec: number;
  cockpitDurationSec?: number;
  startedAtMs?: number | null;
  stoppedAtMs?: number | null;
  extraOffsetMs?: number;
  entries: SpectatorEntry[];
  nextSession?: {
    title: string;
    groupName: string;
    drivers: { driverName: string; kartName: string }[];
  } | null;
  topStandings?: {
    rank: number;
    driverName: string;
    bestLap: number | null;
    totalTime: number | null;
  }[];
}

const globalForSpectator = globalThis as unknown as {
  __raceMasterSpectator?: SpectatorPayload | null;
};

function readSpectator(): SpectatorPayload | null {
  if (globalForSpectator.__raceMasterSpectator) {
    return globalForSpectator.__raceMasterSpectator;
  }
  try {
    if (fs.existsSync(SPECTATOR_FILE)) {
      const raw = fs.readFileSync(SPECTATOR_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as SpectatorPayload;
      if (parsed && typeof parsed.updatedAt === 'number') {
        globalForSpectator.__raceMasterSpectator = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function writeSpectator(payload: SpectatorPayload) {
  globalForSpectator.__raceMasterSpectator = payload;
  try {
    fs.writeFileSync(SPECTATOR_FILE, JSON.stringify(payload), 'utf-8');
  } catch {
    // ignore
  }
}

export async function GET() {
  const data = readSpectator();
  return NextResponse.json({
    ok: true,
    spectator: data,
    serverTime: Date.now(),
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<SpectatorPayload> & {
      action?: string;
      deltaSec?: number;
    };

    const prev = readSpectator();

    // Direktaktionen von der Zuschauer-Anzeige (/tv): Fahrzeit setzen / korrigieren / zurücksetzen
    if (body?.action === 'set_duration' && typeof body.durationSec === 'number') {
      if (prev) {
        const clamped = Math.max(60, Math.min(7200, Math.round(body.durationSec)));
        const next: SpectatorPayload = {
          ...prev,
          durationSec: clamped,
          updatedAt: Date.now(),
        };
        writeSpectator(next);
        return NextResponse.json({ ok: true, spectator: next });
      }
      return NextResponse.json({ ok: true, spectator: null });
    }

    if (body?.action === 'adjust_time' && typeof body.deltaSec === 'number') {
      if (prev) {
        const next: SpectatorPayload = {
          ...prev,
          extraOffsetMs: (prev.extraOffsetMs || 0) + Math.round(body.deltaSec * 1000),
          updatedAt: Date.now(),
        };
        writeSpectator(next);
        return NextResponse.json({ ok: true, spectator: next });
      }
      return NextResponse.json({ ok: true, spectator: null });
    }

    if (body?.action === 'reset_timer') {
      if (prev) {
        const next: SpectatorPayload = {
          ...prev,
          startedAtMs: prev.karasState === 'running' ? Date.now() : null,
          stoppedAtMs: null,
          extraOffsetMs: 0,
          updatedAt: Date.now(),
        };
        writeSpectator(next);
        return NextResponse.json({ ok: true, spectator: next });
      }
      return NextResponse.json({ ok: true, spectator: null });
    }

    if (!body || !Array.isArray(body.entries)) {
      return NextResponse.json({ ok: false, message: 'Ungültige Spectator-Daten' }, { status: 400 });
    }

    const sessionChanged =
      !prev ||
      prev.sessionTitle !== body.sessionTitle ||
      prev.slotId !== body.slotId;

    let startedAtMs = body.startedAtMs ?? prev?.startedAtMs ?? null;
    let stoppedAtMs = prev?.stoppedAtMs ?? null;
    let extraOffsetMs = sessionChanged ? 0 : prev?.extraOffsetMs ?? 0;

    if (body.karasState === 'running') {
      if (sessionChanged || prev?.karasState !== 'running' || !startedAtMs) {
        startedAtMs = Date.now();
        stoppedAtMs = null;
        extraOffsetMs = 0;
      } else {
        stoppedAtMs = null;
      }
    } else if (body.karasState === 'stopped') {
      if (!stoppedAtMs) {
        stoppedAtMs = Date.now();
      }
    } else {
      startedAtMs = null;
      stoppedAtMs = null;
      extraOffsetMs = 0;
    }

    const incomingCockpitDuration =
      typeof body.durationSec === 'number' && body.durationSec >= 60
        ? Math.round(body.durationSec)
        : body.sessionKind === 'final'
        ? 900
        : body.sessionKind === 'warmup'
        ? 300
        : 600;

    // Wenn der Rennleiter im Cockpit die Dauer ändert oder ein neuer Lauf beginnt -> übernehmen;
    // ansonsten eine manuelle TV-Korrektur für diesen Lauf erhalten.
    const durationSec =
      sessionChanged || prev?.cockpitDurationSec !== incomingCockpitDuration
        ? incomingCockpitDuration
        : prev?.durationSec ?? incomingCockpitDuration;

    const payload: SpectatorPayload = {
      updatedAt: Date.now(),
      slotId: body.slotId === 'event2' ? 'event2' : 'event1',
      eventName: body.eventName || 'HR-RaceMaster Live',
      eventMode: body.eventMode === 'team' || body.eventMode === 'gp' || body.eventMode === 'rolling' ? body.eventMode : undefined,
      customLogo: body.customLogo || '',
      sessionTitle: body.sessionTitle || 'Live-Rennen',
      sessionSubtitle: body.sessionSubtitle || '',
      sessionKind:
        body.sessionKind === 'final' || body.sessionKind === 'warmup'
          ? body.sessionKind
          : 'quali',
      groupName: body.groupName || '',
      karasState:
        body.karasState === 'running' || body.karasState === 'stopped'
          ? body.karasState
          : 'waiting',
      raceNumber: typeof body.raceNumber === 'number' ? body.raceNumber : 1,
      totalRaces: typeof body.totalRaces === 'number' ? body.totalRaces : 1,
      durationSec,
      cockpitDurationSec: incomingCockpitDuration,
      startedAtMs,
      stoppedAtMs,
      extraOffsetMs,
      entries: body.entries,
      nextSession: body.nextSession ?? null,
      topStandings: Array.isArray(body.topStandings) ? body.topStandings : [],
    };

    writeSpectator(payload);
    return NextResponse.json({ ok: true, updatedAt: payload.updatedAt });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
