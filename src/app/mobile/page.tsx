// src/app/mobile/page.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  UserPlus,
  Users,
  Trash2,
  Edit3,
  Check,
  X,
  Wifi,
  WifiOff,
  Trophy,
  ListPlus,
  RotateCcw,
} from 'lucide-react';

type SlotId = 'event1' | 'event2';

interface SlotSummary {
  eventName: string;
  driverCount: number;
}

export default function MobileDriverCheckinPage() {
  const [slot, setSlot] = useState<SlotId>('event1');
  const [eventName, setEventName] = useState<string>('KartRolling Grand Prix');
  const [slotSummaries, setSlotSummaries] = useState<Record<SlotId, SlotSummary>>({
    event1: { eventName: 'Event 1', driverCount: 0 },
    event2: { eventName: 'Event 2', driverCount: 0 },
  });
  const [drivers, setDrivers] = useState<string[]>([]);
  const [singleName, setSingleName] = useState<string>('');
  const [bulkMode, setBulkMode] = useState<boolean>(false);
  const [bulkText, setBulkText] = useState<string>('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  const [online, setOnline] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [lastFeedback, setLastFeedback] = useState<string>('');

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('slot') || params.get('s');
      if (raw === 'event2' || raw === '2') {
        setSlot('event2');
      }
    }
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/event?slot=${slot}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Offline');
      const data = await res.json();
      setOnline(true);
      if (Array.isArray(data.drivers)) {
        setDrivers(data.drivers);
      }
      if (data.eventName) {
        setEventName(data.eventName);
      }
      if (data.slots?.event1 && data.slots?.event2) {
        setSlotSummaries({
          event1: {
            eventName: data.slots.event1.eventName,
            driverCount: data.slots.event1.driverCount ?? 0,
          },
          event2: {
            eventName: data.slots.event2.eventName,
            driverCount: data.slots.event2.driverCount ?? 0,
          },
        });
      }
    } catch {
      setOnline(false);
    }
  }, [slot]);

  useEffect(() => {
    fetchState();
    const timer = setInterval(fetchState, 2000);
    return () => clearInterval(timer);
  }, [fetchState]);

  const showFeedback = (msg: string) => {
    setLastFeedback(msg);
    setTimeout(() => {
      setLastFeedback((prev) => (prev === msg ? '' : prev));
    }, 2500);
  };

  const handleAddSingleDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = singleName.trim();
    if (!clean || submitting) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_driver', slot, name: clean }),
      });
      if (res.ok) {
        const data = await res.json();
        setDrivers(data.drivers || []);
        setSingleName('');
        showFeedback(`✓ "${clean}" in ${slot === 'event1' ? 'Event 1' : 'Event 2'} übertragen (#${(data.drivers || []).length})`);
        inputRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddBulkDrivers = async () => {
    const names = bulkText
      .split('\n')
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length === 0 || submitting) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_multiple', slot, names }),
      });
      if (res.ok) {
        const data = await res.json();
        setDrivers(data.drivers || []);
        setBulkText('');
        setBulkMode(false);
        showFeedback(`✓ ${names.length} Fahrer übertragen!`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (index: number) => {
    const clean = editingValue.trim();
    if (!clean) return;

    const res = await fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_driver', slot, index, name: clean }),
    });
    if (res.ok) {
      const data = await res.json();
      setDrivers(data.drivers || []);
      setEditingIndex(null);
      setEditingValue('');
      showFeedback(`✓ Start-Nr. #${index + 1} aktualisiert`);
    }
  };

  const handleDeleteDriver = async (index: number, name: string) => {
    const res = await fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'remove_driver', slot, index }),
    });
    if (res.ok) {
      const data = await res.json();
      setDrivers(data.drivers || []);
      showFeedback(`"${name}" entfernt`);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Wirklich alle erfassten Fahrer in diesem Event löschen?')) return;
    const res = await fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'clear_drivers', slot }),
    });
    if (res.ok) {
      const data = await res.json();
      setDrivers(data.drivers || []);
      showFeedback('Fahrerliste geleert');
    }
  };

  const isEvent2 = slot === 'event2';
  const accentBtn = isEvent2
    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
    : 'bg-amber-500 hover:bg-amber-400 text-slate-950';
  const accentBadge = isEvent2
    ? 'bg-sky-500 text-slate-950'
    : 'bg-amber-500 text-slate-950';
  const accentText = isEvent2 ? 'text-sky-400' : 'text-amber-400';

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-100 font-sans pb-12">
      <header className="sticky top-0 z-30 bg-[#161B22]/95 backdrop-blur-md border-b border-slate-800 px-4 py-3.5 shadow-md">
        <div className="max-w-lg mx-auto space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className={`${accentBadge} p-2 rounded-xl font-black shadow shrink-0`}>
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${accentBadge}`}>
                    {isEvent2 ? 'EVENT 2' : 'EVENT 1'}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400">
                    Mobile Check-In
                  </span>
                </div>
                <h1 className="text-sm font-black truncate">{eventName}</h1>
              </div>
            </div>

            <div
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center shrink-0 ${
                online
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              }`}
            >
              {online ? (
                <>
                  <Wifi className="w-3.5 h-3.5 mr-1" /> Live
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 mr-1" /> Offline
                </>
              )}
            </div>
          </div>

          {/* Event 1 / Event 2 Umschalter */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSlot('event1')}
              className={`px-3 py-2 rounded-xl text-xs font-black border text-left transition ${
                slot === 'event1'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-[#0D1117] border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span>EVENT 1</span>
                <span className="font-mono text-[10px] opacity-80">
                  {slotSummaries.event1.driverCount} F.
                </span>
              </div>
              <div className="truncate text-[11px] font-semibold opacity-80 mt-0.5">
                {slotSummaries.event1.eventName}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSlot('event2')}
              className={`px-3 py-2 rounded-xl text-xs font-black border text-left transition ${
                slot === 'event2'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-[#0D1117] border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span>EVENT 2</span>
                <span className="font-mono text-[10px] opacity-80">
                  {slotSummaries.event2.driverCount} F.
                </span>
              </div>
              <div className="truncate text-[11px] font-semibold opacity-80 mt-0.5">
                {slotSummaries.event2.eventName}
              </div>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-5">
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-4 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-black flex items-center">
              <UserPlus className={`w-5 h-5 mr-2 ${accentText}`} />
              Fahrer erfassen
            </h2>

            <button
              type="button"
              onClick={() => setBulkMode(!bulkMode)}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#0D1117] border border-slate-700 text-slate-300 flex items-center"
            >
              <ListPlus className={`w-3.5 h-3.5 mr-1 ${accentText}`} />
              {bulkMode ? 'Einzel-Eingabe' : 'Mehrere einfügen'}
            </button>
          </div>

          {!bulkMode ? (
            <form onSubmit={handleAddSingleDriver} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  Start-Nr. #{drivers.length + 1} – Vorname / Nachname:
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="z. B. Lukas Meier"
                  autoComplete="off"
                  className="w-full px-4 py-3.5 rounded-xl bg-[#0D1117] border border-slate-700 text-base font-bold text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={!singleName.trim() || submitting}
                className={`w-full py-3.5 rounded-xl disabled:opacity-40 font-black text-base shadow-lg flex items-center justify-center transition active:scale-[0.99] ${accentBtn}`}
              >
                <UserPlus className="w-5 h-5 mr-2" />
                In {isEvent2 ? 'Event 2' : 'Event 1'} eintragen
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-400">
                Mehrere Fahrernamen (1 Name pro Zeile):
              </label>
              <textarea
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Fahrer 1\nFahrer 2\nFahrer 3...'}
                className="w-full p-3 rounded-xl bg-[#0D1117] border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleAddBulkDrivers}
                disabled={!bulkText.trim() || submitting}
                className={`w-full py-3.5 rounded-xl disabled:opacity-40 font-black text-sm shadow-lg flex items-center justify-center transition ${accentBtn}`}
              >
                <ListPlus className="w-5 h-5 mr-2" />
                Alle Namen übertragen
              </button>
            </div>
          )}

          {lastFeedback && (
            <div className="mt-3 px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold text-center">
              {lastFeedback}
            </div>
          )}
        </div>

        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-4 shadow-lg">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Users className={`w-5 h-5 ${accentText}`} />
              <h2 className="text-base font-black">
                Erfasste Fahrer ({drivers.length})
              </h2>
            </div>

            {drivers.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                Alle löschen
              </button>
            )}
          </div>

          {drivers.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-sm">
              Noch keine Fahrer in {isEvent2 ? 'Event 2' : 'Event 1'} eingetragen.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-[55vh] overflow-y-auto pr-1">
              {drivers.map((name, idx) => (
                <div
                  key={`${idx}-${name}`}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  {editingIndex === idx ? (
                    <div className="flex-1 flex items-center space-x-2">
                      <input
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#0D1117] border border-amber-500 text-sm font-bold text-white"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(idx)}
                        className="p-2 rounded-lg bg-emerald-500 text-slate-950"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingIndex(null)}
                        className="p-2 rounded-lg bg-slate-800 text-slate-300"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center space-x-3 truncate">
                        <span className={`inline-flex items-center justify-center w-8 h-7 rounded-lg bg-[#0D1117] ${accentText} font-mono text-xs font-black shrink-0`}>
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-sm truncate">
                          {name}
                        </span>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIndex(idx);
                            setEditingValue(name);
                          }}
                          className="p-2 rounded-lg bg-[#0D1117] text-slate-300 hover:text-amber-400"
                          title="Namen korrigieren"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDriver(idx, name)}
                          className="p-2 rounded-lg bg-[#0D1117] text-rose-400 hover:bg-rose-500/20"
                          title="Fahrer entfernen"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
