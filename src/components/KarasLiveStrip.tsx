// src/components/KarasLiveStrip.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import React from 'react';
import { Cpu, Database, Eye, EyeOff, Radio } from 'lucide-react';
import { KarasBridgeSnapshot } from '../types/kart';
import { formatBridgeKartName } from '../hooks/useKarasBridge';

interface KarasLiveStripProps {
  darkMode: boolean;
  bridgeOnline: boolean;
  bridgeSnapshot: KarasBridgeSnapshot;
  showKarasNames: boolean;
  onToggleShowKarasNames: () => void;
  onOpenTransponderInspector: () => void;
  compact?: boolean;
}

export default function KarasLiveStrip({
  darkMode,
  bridgeOnline,
  bridgeSnapshot,
  showKarasNames,
  onToggleShowKarasNames,
  onOpenTransponderInspector,
  compact = false,
}: KarasLiveStripProps) {
  const boxBg = darkMode
    ? 'bg-[#0D1117] border-slate-700/80 text-slate-100'
    : 'bg-slate-50 border-slate-300 text-slate-900';

  const detected = bridgeSnapshot.detected;
  const catalogCount = bridgeSnapshot.catalog.length;

  return (
    <div
      className={`rounded-2xl border transition ${
        showKarasNames
          ? 'border-emerald-500/45 bg-emerald-500/[0.04]'
          : boxBg
      } ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-xl text-xs font-black border flex items-center gap-1.5 ${
              bridgeOnline
                ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-400'
                : 'bg-slate-800/70 border-slate-700 text-slate-400'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>KaRaS {bridgeOnline ? 'Live verbunden' : 'Offline'}</span>
          </span>

          <span className="text-xs font-bold opacity-85 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-amber-400" />
            <span>
              <strong>{detected.length}</strong> Transponder aktiv
              {catalogCount > 0 ? ` • ${catalogCount} in karts.dat` : ''}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleShowKarasNames}
            className={`px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition ${
              showKarasNames
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                : boxBg + ' hover:border-emerald-500'
            }`}
            title="KaRaS Transponder & Kart-Namen jederzeit ein- oder ausschalten"
          >
            {showKarasNames ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>KaRaS Namen & IDs: {showKarasNames ? 'AN' : 'AUS'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenTransponderInspector}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 hover:border-sky-400 transition ${boxBg}`}
            title="Alle Transponder & karts.dat Zuordnungen im Detail durchsuchen"
          >
            <Database className="w-3.5 h-3.5 text-sky-400" />
            <span>Alle IDs ({catalogCount})</span>
          </button>
        </div>
      </div>

      {showKarasNames && (
        <div className="mt-2.5 pt-2.5 border-t border-slate-700/30">
          {detected.length === 0 ? (
            <div className="text-xs opacity-70 flex flex-wrap items-center justify-between gap-2">
              <span>
                Aktuell noch kein Transponder über die Schleife gefahren – bekannte KaRaS-Namen aus{' '}
                <code className="font-mono">karts.dat</code> werden direkt an den Karts angezeigt.
              </span>
              {bridgeSnapshot.currentFile && (
                <span className="font-mono text-[11px] text-amber-400">
                  Datei: {bridgeSnapshot.currentFile}
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {detected.map((d) => (
                <div
                  key={`${d.kartNum}-${d.transponderId}`}
                  className={`px-2.5 py-1 rounded-xl border text-xs flex items-center gap-1.5 ${
                    d.kartNum.startsWith('Kids')
                      ? 'bg-sky-500/15 border-sky-400/45'
                      : 'bg-emerald-500/15 border-emerald-500/45'
                  }`}
                >
                  <span
                    className={`font-mono font-black ${
                      d.kartNum.startsWith('Kids') ? 'text-sky-300' : 'text-amber-300'
                    }`}
                  >
                    {formatBridgeKartName(d.kartNum)}
                  </span>
                  <span className="font-bold">{d.exactKartName}</span>
                  <span className="font-mono text-[11px] text-emerald-300">
                    ({d.transponderId})
                  </span>
                  {d.funkId && d.funkId !== '–' && (
                    <span className="font-mono text-[11px] text-sky-300">
                      Funk:{d.funkId}
                    </span>
                  )}
                  {d.laps > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-[10px] font-black text-amber-300">
                      {d.laps} Rd
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
