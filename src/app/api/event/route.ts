// src/app/api/event/route.ts
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import { NextResponse } from 'next/server';
import os from 'os';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

type SlotId = 'event1' | 'event2';

const DATA_FILE = path.join(os.tmpdir(), 'racemaster-live-state-v2.json');
const LEGACY_DATA_FILE = path.join(os.tmpdir(), 'racemaster-live-state.json');

interface SingleSlotState {
  eventName: string;
  drivers: string[];
  updatedAt: number;
}

interface DualSharedRaceState {
  slots: Record<SlotId, SingleSlotState>;
  customLogo?: string;
}

const DEFAULT_DRIVERS_1 = [
  'Michael Fassbind',
  'Sämi Gautschi',
  'Markus Hodel',
  'Michael Fäs',
  'Roland Berger',
  'Florian Gnägi',
  'Fabian Widmer',
  'Thomas Salm (FW)',
  'Dirk Naumann (FW)',
  'Dani Trauffer (FW)',
  'Mario Jaeggi',
  'Antonio Cetra',
  'Beat Hofer',
  'Philipp Jetzer',
  'Heiri Kofel',
  'Jona Kofel',
];

const globalForRace = globalThis as unknown as {
  __raceMasterDualState?: DualSharedRaceState;
};

function parseSlot(raw: string | null | undefined): SlotId {
  if (raw === 'event2' || raw === '2') return 'event2';
  return 'event1';
}

function getLocalLanIp(): string {
  try {
    const nets = os.networkInterfaces();
    let fallbackIp = 'localhost';
    for (const name of Object.keys(nets)) {
      const netList = nets[name];
      if (!netList) continue;
      for (const net of netList) {
        if (net.family === 'IPv4' && !net.internal) {
          if (net.address.startsWith('192.168.') || net.address.startsWith('10.')) {
            return net.address;
          }
          fallbackIp = net.address;
        }
      }
    }
    return fallbackIp;
  } catch {
    return 'localhost';
  }
}

function createInitialState(): DualSharedRaceState {
  let slot1Name = 'KartRolling Grand Prix';
  let slot1Drivers = [...DEFAULT_DRIVERS_1];
  let logo = '';

  try {
    if (fs.existsSync(LEGACY_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LEGACY_DATA_FILE, 'utf-8'));
      if (parsed && Array.isArray(parsed.drivers)) {
        slot1Name = parsed.eventName || slot1Name;
        slot1Drivers = parsed.drivers;
        logo = parsed.customLogo || '';
      }
    }
  } catch {
    // ignore
  }

  return {
    slots: {
      event1: {
        eventName: slot1Name,
        drivers: slot1Drivers,
        updatedAt: Date.now(),
      },
      event2: {
        eventName: 'Gruppe 2 / Parallel-Event',
        drivers: [],
        updatedAt: Date.now(),
      },
    },
    customLogo: logo,
  };
}

function readState(): DualSharedRaceState {
  if (globalForRace.__raceMasterDualState) {
    return globalForRace.__raceMasterDualState;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
      if (parsed?.slots?.event1 && parsed?.slots?.event2) {
        globalForRace.__raceMasterDualState = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  const initial = createInitialState();
  writeState(initial);
  return initial;
}

function writeState(state: DualSharedRaceState) {
  globalForRace.__raceMasterDualState = state;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // ignore
  }
}

function buildResponse(state: DualSharedRaceState, slot: SlotId) {
  const lanIp = getLocalLanIp();
  const activeSlot = state.slots[slot];
  const shortQuery = slot === 'event2' ? '?s=2' : '?s=1';

  return NextResponse.json({
    slot,
    eventName: activeSlot.eventName,
    drivers: activeSlot.drivers,
    updatedAt: activeSlot.updatedAt,
    customLogo: state.customLogo || '',
    slots: {
      event1: {
        eventName: state.slots.event1.eventName,
        drivers: state.slots.event1.drivers,
        driverCount: state.slots.event1.drivers.length,
        updatedAt: state.slots.event1.updatedAt,
      },
      event2: {
        eventName: state.slots.event2.eventName,
        drivers: state.slots.event2.drivers,
        driverCount: state.slots.event2.drivers.length,
        updatedAt: state.slots.event2.updatedAt,
      },
    },
    lanIp,
    mobileUrl: `http://${lanIp}:3000/mobile${shortQuery}`,
    mainUrl: `http://${lanIp}:3000`,
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slot = parseSlot(searchParams.get('slot') || searchParams.get('s'));
    const state = readState();
    return buildResponse(state, slot);
  } catch {
    const fallback = createInitialState();
    return buildResponse(fallback, 'event1');
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const slot = parseSlot(body?.slot || body?.s);
    const state = readState();
    const target = state.slots[slot];

    if (body.action === 'add_driver' && typeof body.name === 'string') {
      const cleanName = body.name.trim();
      if (cleanName) {
        target.drivers.push(cleanName);
        target.updatedAt = Date.now();
        writeState(state);
      }
    } else if (body.action === 'add_multiple' && Array.isArray(body.names)) {
      const validNames = body.names
        .map((n: unknown) => (typeof n === 'string' ? n.trim() : ''))
        .filter(Boolean);
      if (validNames.length > 0) {
        target.drivers.push(...validNames);
        target.updatedAt = Date.now();
        writeState(state);
      }
    } else if (
      body.action === 'update_driver' &&
      typeof body.index === 'number' &&
      typeof body.name === 'string'
    ) {
      const cleanName = body.name.trim();
      if (cleanName && body.index >= 0 && body.index < target.drivers.length) {
        target.drivers[body.index] = cleanName;
        target.updatedAt = Date.now();
        writeState(state);
      }
    } else if (body.action === 'remove_driver' && typeof body.index === 'number') {
      if (body.index >= 0 && body.index < target.drivers.length) {
        target.drivers.splice(body.index, 1);
        target.updatedAt = Date.now();
        writeState(state);
      }
    } else if (body.action === 'clear_drivers') {
      target.drivers = [];
      target.updatedAt = Date.now();
      writeState(state);
    } else if (body.action === 'set_drivers' && Array.isArray(body.drivers)) {
      target.drivers = body.drivers
        .map((n: unknown) => (typeof n === 'string' ? n.trim() : ''))
        .filter(Boolean);
      if (typeof body.eventName === 'string' && body.eventName.trim()) {
        target.eventName = body.eventName.trim();
      }
      target.updatedAt = Date.now();
      writeState(state);
    } else if (body.action === 'set_event_name' && typeof body.eventName === 'string') {
      target.eventName = body.eventName.trim() || target.eventName;
      target.updatedAt = Date.now();
      writeState(state);
    } else if (body.action === 'set_logo' && typeof body.customLogo === 'string') {
      state.customLogo = body.customLogo;
      writeState(state);
    }

    return buildResponse(state, slot);
  } catch {
    return buildResponse(readState(), 'event1');
  }
}
