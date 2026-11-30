// src/components/TransponderInspectorModal.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
'use client';

import React, { useState, useMemo } from 'react';
import {
  Radio,
  X,
  Search,
  Cpu,
  CheckCircle2,
  Database,
  Activity,
  Terminal,
} from 'lucide-react';
import { KarasBridgeSnapshot, SessionCard } from '../types/kart';
import { normalizeBridgeKartKey, formatBridgeKartName } from '../hooks/useKarasBridge';

interface TransponderInspectorModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: KarasBridgeSnapshot;
  activeCard?: SessionCard;
}

export default function TransponderInspectorModal({
  open,
  onClose,
  snapshot,
  activeCard,
}: TransponderInspectorModalProps) {
  const [tab, setTab] = useState<'detected' | 'catalog' | 'raw'>('detected');
  const [search, setSearch] = useState<string>('');

  const driverByKartNum = useMemo(() => {
    const map: Record<string, string> = {};
    if (activeCard) {
      activeCard.entries.forEach((e) => {
        const num = normalizeBridgeKartKey(e.kartName);
        if (num) map[num] = e.driverName;
      });
    }
    return map;
  }, [activeCard]);

  const filteredDetected = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return snapshot.detected;
    return snapshot.detected.filter(
      (d) =>
        d.kartNum.toLowerCase().includes(q) ||
        d.exactKartName.toLowerCase().includes(q) ||
        d.transponderId.toLowerCase().includes(q) ||
        d.funkId.toLowerCase().includes(q) ||
        (driverByKartNum[d.kartNum] || '').toLowerCase().includes(q)
    );
  }, [snapshot.detected, search, driverByKartNum]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return snapshot.catalog;
    return snapshot.catalog.filter(
      (c) =>
        c.kartNum.toLowerCase().includes(q) ||
        c.exactKartName.toLowerCase().includes(q) ||
        c.transponderId.toLowerCase().includes(q) ||
        c.funkId.toLowerCase().includes(q)
    );
  }, [snapshot.catalog, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-[#161B22] border-2 border-emerald-500/70 rounded-2xl p-5 sm:p-6 max-w-5xl w-full text-slate-100 shadow-2xl space-y-4 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Kopf */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black shadow">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black tracking-tight">
                  Transponder- & Kart-Inspektor (Live aus karts.dat)
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-black border flex items-center ${
                    snapshot.online
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                  }`}
                >
                  <Radio className="w-3 h-3 mr-1" />
                  {snapshot.online ? 'Bridge Online' : 'Bridge Offline'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Tagesdatei:{' '}
                <strong className="font-mono text-amber-400">
                  {snapshot.currentFile || 'Keine Datei'}
                </strong>{' '}
                • {snapshot.detected.length} aktuell erfasst • {snapshot.catalog.length} IDs in karts.dat aktiv
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#0D1117] hover:bg-slate-800 text-slate-300 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs & Suchfeld */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('detected')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border flex items-center transition ${
                tab === 'detected'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-[#0D1117] border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Activity className="w-3.5 h-3.5 mr-1.5" />
              Erfasste Transponder ({snapshot.detected.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border flex items-center transition ${
                tab === 'catalog'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-[#0D1117] border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Database className="w-3.5 h-3.5 mr-1.5" />
              Alle karts.dat Zuordnungen ({snapshot.catalog.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('raw')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border flex items-center transition ${
                tab === 'raw'
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-[#0D1117] border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 mr-1.5" />
              Roh-Pakete ({snapshot.rawPackets.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suche: Kart, Sodi, 0x..., 086797..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0D1117] border border-slate-700 text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Inhalt */}
        <div className="flex-1 overflow-y-auto rounded-xl border border-slate-800 bg-[#0D1117]">
          {tab === 'detected' && (
            filteredDetected.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Radio className="w-10 h-10 mx-auto text-slate-600" />
                <div className="font-black text-sm text-slate-300">
                  Aktuell noch keine Transponder im laufenden Rennen erfasst.
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Sobald ein Kart im aktuellen KaRaS-Lauf über die Schleife fährt, erscheinen hier sofort der exakte Kart-Name aus karts.dat, die 4-Byte-Transponder-ID und die 6-stellige Funk-ID.
                </p>
              </div>
            ) : (
              <table className="w-full text-xs sm:text-sm text-left border-collapse">
                <thead className="sticky top-0 bg-[#161B22] border-b border-slate-800 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="p-3 w-20 text-center">Kart-Nr.</th>
                    <th className="p-3">Exakter KaRaS-Kartname</th>
                    <th className="p-3">Transponder-ID (Hex)</th>
                    <th className="p-3">AMB Funk-ID</th>
                    <th className="p-3">Zugewiesener Fahrer</th>
                    <th className="p-3 text-center">Rnd</th>
                    <th className="p-3 text-right">Bestzeit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredDetected.map((d) => (
                    <tr key={`${d.kartNum}-${d.transponderId}`} className="hover:bg-emerald-500/5">
                      <td className="p-3 text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono font-black">
                          {d.kartNum.startsWith('Kids') ? d.kartNum : `#${d.kartNum}`}
                        </span>
                      </td>
                      <td className="p-3 font-black text-white">
                        <div className="flex items-center space-x-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{d.exactKartName}</span>
                        </div>
                      </td>
                      <td className="p-3 font-mono font-black text-emerald-300">
                        <div>{d.transponderId}</div>
                        {d.allTransponderIds.length > 1 && (
                          <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                            Alle für Nr.{d.kartNum}: {d.allTransponderIds.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="p-3 font-mono font-black text-sky-300">
                        <div>{d.funkId}</div>
                        {d.allFunkIds.length > 1 && (
                          <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                            Weitere: {d.allFunkIds.filter((f) => f !== d.funkId).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="p-3 font-bold text-slate-200">
                        {driverByKartNum[d.kartNum] || (
                          <span className="text-slate-500 italic">Nicht zugeordnet</span>
                        )}
                      </td>
                      <td className="p-3 text-center font-mono font-black">{d.laps}</td>
                      <td className="p-3 text-right font-mono font-black text-amber-400">
                        {d.bestLap ? `${d.bestLap.toFixed(3)} s` : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tab === 'catalog' && (
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="sticky top-0 bg-[#161B22] border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="p-3 w-24 text-center">Status</th>
                  <th className="p-3 w-20 text-center">Kart</th>
                  <th className="p-3">Exakter Name (karts.dat)</th>
                  <th className="p-3">Interne ID (4-Byte Hex)</th>
                  <th className="p-3">AMB Funk-ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredCatalog.map((c) => (
                  <tr
                    key={`${c.transponderId}-${c.funkId}`}
                    className={c.detectedNow ? 'bg-emerald-500/10' : 'hover:bg-white/[0.02]'}
                  >
                    <td className="p-2.5 text-center">
                      {c.detectedNow ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black text-[10px] uppercase">
                          Erfasst
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-bold text-[10px]">
                          Bereit
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 text-center font-mono font-black text-amber-400">
                      {formatBridgeKartName(c.kartNum)}
                    </td>
                    <td className="p-2.5 font-bold text-white">{c.exactKartName}</td>
                    <td className="p-2.5 font-mono font-bold text-emerald-300">
                      {c.transponderId}
                    </td>
                    <td className="p-2.5 font-mono font-bold text-sky-300">{c.funkId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'raw' && (
            <div className="p-4 font-mono text-xs space-y-1.5">
              {snapshot.rawPackets.length === 0 ? (
                <div className="text-slate-500 text-center py-8">
                  Noch keine Roh-Pakete im aktuellen Lauf empfangen.
                </div>
              ) : (
                snapshot.rawPackets
                  .slice()
                  .reverse()
                  .map((pkt, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-[#161B22] border border-slate-800 text-slate-300 break-all"
                    >
                      {JSON.stringify(pkt)}
                    </div>
                  ))
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
