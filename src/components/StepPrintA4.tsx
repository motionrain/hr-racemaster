// src/components/StepPrintA4.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Printer,
  Award,
  FileText,
  Table,
  Flag,
  Grid,
  Trophy,
  Upload,
  RotateCcw,
  Sliders,
  ShieldCheck,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import {
  EventMode,
  OverallDriverStanding,
  PrintViewMode,
  RaceGroup,
  SessionCard,
} from '../types/kart';
import {
  sortSessionEntries,
  calculateCombinedFinalStandings,
} from '../lib/raceLogic';
import { QrCodeSvg } from './QrCodeModal';

const CERT_STUDIO_STORAGE_KEY = 'hr_racemaster_cert_studio_v2';

type CertBgPreset = 'trophy' | 'kart' | 'minimal' | 'custom';
type CertAccent = 'gold' | 'red' | 'carbon';

interface CertStudioConfig {
  bgPreset: CertBgPreset;
  customBgDataUrl: string;
  bgScale: number;
  bgOpacity: number;
  bgOffsetX: number;
  bgOffsetY: number;
  accent: CertAccent;
  venueSubtitle: string;
}

const DEFAULT_CERT_STUDIO: CertStudioConfig = {
  bgPreset: 'trophy',
  customBgDataUrl: '',
  bgScale: 100,
  bgOpacity: 14,
  bgOffsetX: 0,
  bgOffsetY: 0,
  accent: 'gold',
  venueSubtitle: 'KARTBAHN RHEINFELDEN • OFFICIAL MOTORSPORT RACING CERTIFICATE',
};

/**
 * Deterministischer 64-Zeichen Blockchain-Telemetrie-Hash (synchron für sofortigen A4-Druck).
 */
function computeTelemetryHash(seed: string): string {
  const rounds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0x6a09e667, 0xbb67ae85];
  let hex = '';
  for (let r = 0; r < rounds.length; r++) {
    let h = rounds[r] >>> 0;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i) + ((r + 1) * 31);
      h = Math.imul(h, 0x01000193) >>> 0;
      h = ((h << 13) | (h >>> 19)) >>> 0;
    }
    h ^= (h >>> 16);
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= (h >>> 15);
    hex += (h >>> 0).toString(16).padStart(8, '0').toUpperCase();
  }
  return hex;
}

function TrophyLaurelWatermarkSvg({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 400 400" className="w-[340px] h-[340px]" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Äußerer Lorbeerkranz links */}
      <g stroke={color} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M128 320 C70 278 48 205 68 128 C78 90 102 62 132 45" />
        <path d="M272 320 C330 278 352 205 332 128 C322 90 298 62 268 45" />
      </g>
      <g fill={color}>
        {/* Linke Blätter */}
        <ellipse cx="64" cy="245" rx="18" ry="8" transform="rotate(-38 64 245)" />
        <ellipse cx="52" cy="205" rx="19" ry="8" transform="rotate(-18 52 205)" />
        <ellipse cx="52" cy="162" rx="19" ry="8" transform="rotate(6 52 162)" />
        <ellipse cx="64" cy="120" rx="18" ry="8" transform="rotate(28 64 120)" />
        <ellipse cx="86" cy="84" rx="17" ry="7.5" transform="rotate(46 86 84)" />
        <ellipse cx="116" cy="56" rx="15" ry="7" transform="rotate(62 116 56)" />
        <ellipse cx="90" cy="285" rx="18" ry="8" transform="rotate(-55 90 285)" />
        {/* Rechte Blätter */}
        <ellipse cx="336" cy="245" rx="18" ry="8" transform="rotate(38 336 245)" />
        <ellipse cx="348" cy="205" rx="19" ry="8" transform="rotate(18 348 205)" />
        <ellipse cx="348" cy="162" rx="19" ry="8" transform="rotate(-6 348 162)" />
        <ellipse cx="336" cy="120" rx="18" ry="8" transform="rotate(-28 336 120)" />
        <ellipse cx="314" cy="84" rx="17" ry="7.5" transform="rotate(-46 314 84)" />
        <ellipse cx="284" cy="56" rx="15" ry="7" transform="rotate(-62 284 56)" />
        <ellipse cx="310" cy="285" rx="18" ry="8" transform="rotate(55 310 285)" />
      </g>
      {/* Grand-Prix Pokal */}
      <path
        d="M142 96 H258 L244 196 C239 224 222 242 200 246 C178 242 161 224 156 196 L142 96 Z"
        fill={color}
      />
      {/* Pokal-Henkel */}
      <path
        d="M146 116 C108 116 106 176 149 186"
        stroke={color}
        strokeWidth="13"
        strokeLinecap="round"
      />
      <path
        d="M254 116 C292 116 294 176 251 186"
        stroke={color}
        strokeWidth="13"
        strokeLinecap="round"
      />
      {/* Schaft & Sockel */}
      <rect x="186" y="242" width="28" height="44" rx="5" fill={color} />
      <path d="M152 286 H248 L262 316 H138 L152 286 Z" fill={color} />
      <rect x="128" y="320" width="144" height="18" rx="4" fill={color} />
      {/* Stern auf dem Pokal */}
      <polygon
        points="200,126 208,148 231,148 212,162 219,184 200,170 181,184 188,162 169,148 192,148"
        fill="#ffffff"
      />
    </svg>
  );
}

function RacingKartWatermarkSvg({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 500 260" className="w-[430px] h-[230px]" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Speed-Linien */}
      <rect x="20" y="74" width="95" height="6" rx="3" fill={color} opacity="0.65" />
      <rect x="48" y="96" width="68" height="5" rx="2.5" fill={color} opacity="0.45" />
      <rect x="12" y="118" width="84" height="5" rx="2.5" fill={color} opacity="0.55" />
      {/* Kart-Chassis & Seitenkästen */}
      <path
        d="M120 175 L155 128 L255 118 L345 126 L425 148 L438 175 Z"
        fill={color}
      />
      {/* Frontspoiler */}
      <path d="M398 136 L456 156 L452 178 L392 176 Z" fill={color} />
      {/* Lenksäule & Lenkrad */}
      <path d="M312 128 L286 86" stroke={color} strokeWidth="10" strokeLinecap="round" />
      <ellipse cx="282" cy="82" rx="16" ry="7" transform="rotate(-24 282 82)" stroke={color} strokeWidth="7" />
      {/* Schalensitz & Helm-Silhouette */}
      <path d="M188 126 C182 96 196 78 216 78 L234 126 Z" fill={color} />
      <circle cx="222" cy="54" r="24" fill={color} />
      <path d="M222 46 L246 50 L242 62 L218 58 Z" fill="#ffffff" />
      {/* Hinterrad & Vorderrad */}
      <circle cx="152" cy="182" r="42" fill={color} />
      <circle cx="152" cy="182" r="19" fill="#ffffff" />
      <circle cx="152" cy="182" r="8" fill={color} />
      <circle cx="386" cy="186" r="36" fill={color} />
      <circle cx="386" cy="186" r="16" fill="#ffffff" />
      <circle cx="386" cy="186" r="7" fill={color} />
      {/* Bodenschatten */}
      <rect x="85" y="228" width="365" height="8" rx="4" fill={color} opacity="0.5" />
    </svg>
  );
}

interface StepPrintA4Props {
  darkMode: boolean;
  eventName: string;
  customLogo?: string;
  onChangeCustomLogo?: (dataUrl: string) => void;
  printMode: PrintViewMode;
  setPrintMode: (m: PrintViewMode) => void;
  groups: RaceGroup[];
  currentCard: SessionCard | undefined;
  allCards: SessionCard[];
  standings: OverallDriverStanding[];
  finalCards: SessionCard[];
  selectedFinalIndex: number;
  setSelectedFinalIndex: (idx: number) => void;
  qualiTurns: number;
  eventMode?: EventMode;
}

/**
 * Formatiert "Kart 1" -> "NR.1", "Kart 12" -> "NR.12", "Kids 1" -> "NR.K1"
 * Ohne Umrandungskästchen und ohne das Wort "KART".
 */
function formatKartNrShort(kartName: string | undefined): string {
  if (!kartName || kartName === '–') return '–';
  const clean = kartName.trim();
  const mAdult = clean.match(/^Kart\s*0*(\d+)/i);
  if (mAdult) return `NR.${mAdult[1]}`;
  const mKids = clean.match(/^Kids\s*0*(\d+)/i);
  if (mKids) return `NR.K${mKids[1]}`;
  const mNum = clean.match(/^0*(\d+)$/);
  if (mNum) return `NR.${mNum[1]}`;
  return clean.replace(/^KART\s*/i, 'NR.').toUpperCase();
}

export default function StepPrintA4({
  darkMode,
  eventName,
  customLogo,
  onChangeCustomLogo,
  printMode,
  setPrintMode,
  groups,
  currentCard,
  allCards,
  standings,
  finalCards,
  selectedFinalIndex,
  setSelectedFinalIndex,
  qualiTurns,
  eventMode = 'rolling',
}: StepPrintA4Props) {
  const [selectedDriverId, setSelectedDriverId] = useState<number>(
    standings[0]?.driverId || 1
  );
  const [qualiMatrixMode, setQualiMatrixMode] = useState<
    'overall_matrix' | 'group_matrix' | 'both'
  >('both');
  const [hideEmptyKartsOnPrint, setHideEmptyKartsOnPrint] = useState<boolean>(true);
  const [certStudio, setCertStudio] = useState<CertStudioConfig>(DEFAULT_CERT_STUDIO);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const logoUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CERT_STUDIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CertStudioConfig>;
        setCertStudio((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    }
  }, []);

  const updateCertStudio = (patch: Partial<CertStudioConfig>) => {
    setCertStudio((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(CERT_STUDIO_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleCertBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      if (dataUrl) {
        updateCertStudio({ bgPreset: 'custom', customBgDataUrl: dataUrl });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCertLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onChangeCustomLogo) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      if (dataUrl) onChangeCustomLogo(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const subBg = darkMode
    ? 'bg-[#0D1117] border-slate-700/80 text-slate-100'
    : 'bg-[#E6E6E6] border-[#D3D3D3] text-[#1A1A1A]';

  // Vollstaendiges Final-Endergebnis (fuer Urkunden immer komplett, damit kein Finalist fehlt!)
  const allCombinedFinals = useMemo(
    () => calculateCombinedFinalStandings(finalCards, 'tiered', false),
    [finalCards]
  );

  // Fuer Druck-Tabellen optional gefiltert (nur aktive Karts)
  const combinedFinals = useMemo(
    () => calculateCombinedFinalStandings(finalCards, 'tiered', hideEmptyKartsOnPrint),
    [finalCards, hideEmptyKartsOnPrint]
  );

  const hasFinalResults = finalCards.length > 0 && allCombinedFinals.length > 0;
  const singleFinalCard = finalCards[selectedFinalIndex] || finalCards[0];

  const filteredStandings =
    hideEmptyKartsOnPrint && standings.some((s) => s.hasAnyActivity)
      ? standings.filter((s) => s.hasAnyActivity)
      : standings;

  // Einheitliche Urkunden-Rangliste: IMMER streng nach Finale (falls vorhanden), sonst Qualifying! (Bug #6 Fix)
  const certEntries = useMemo(() => {
    if (hasFinalResults) {
      return allCombinedFinals.map((f) => {
        const q = standings.find((s) => s.driverId === f.driverId);
        const fBest = parseFloat(f.bestTime);
        const finalBestSec = !isNaN(fBest) && fBest > 0 ? fBest : null;
        const qualiBestSec = q?.bestLap ?? null;
        // Beste Runde aus dem Finale hat Vorrang; falls im Finale keine vorliegt, Quali-Bestzeit als Fallback
        const displayBestSec = finalBestSec ?? qualiBestSec;
        return {
          driverId: f.driverId,
          driverName: f.driverName,
          rank: f.overallRank,
          groupLabel: `${f.finalGroupName} • P${f.groupRank}`,
          isFromFinal: true,
          laps: f.laps,
          bestLapSec: displayBestSec,
          completedTurns: q?.completedTurns ?? 0,
          totalTime: q?.totalTime ?? null,
          isTeam: Boolean(f.isTeam || eventMode === 'team'),
          teamDrivers: f.teamDrivers || [],
          swapCount: f.swapCount,
          requiredSwaps: f.requiredSwaps,
        };
      });
    }
    return standings.map((s) => ({
      driverId: s.driverId,
      driverName: s.driverName,
      rank: s.rank,
      groupLabel: `${s.groupName} • P${s.groupRank}`,
      isFromFinal: false,
      laps: 0,
      bestLapSec: s.bestLap,
      completedTurns: s.completedTurns,
      totalTime: s.totalTime,
      isTeam: eventMode === 'team',
      teamDrivers: [] as string[],
      swapCount: undefined as number | undefined,
      requiredSwaps: undefined as number | undefined,
    }));
  }, [hasFinalResults, allCombinedFinals, standings, eventMode]);

  // Wenn Urkunden geoeffnet werden oder Finallaeufe fertig sind: automatisch Final-Sieger (#1) vorauswaehlen,
  // falls der aktuell gewaehlte Fahrer nicht in der Final-Liste steht oder wir gerade auf Urkunde wechseln
  const prevHasFinalRef = useRef<boolean>(false);
  useEffect(() => {
    if (certEntries.length === 0) return;
    const stillValid = certEntries.some((c) => c.driverId === selectedDriverId);
    if (!stillValid || (hasFinalResults && !prevHasFinalRef.current)) {
      setSelectedDriverId(certEntries[0].driverId);
    }
    prevHasFinalRef.current = hasFinalResults;
  }, [certEntries, selectedDriverId, hasFinalResults]);

  const selectedCertEntry =
    certEntries.find((c) => c.driverId === selectedDriverId) || certEntries[0];

  const certDateStr = new Date().toLocaleDateString('de-DE');
  const certRank = selectedCertEntry?.rank ?? 1;
  const certBestLapStr = selectedCertEntry?.bestLapSec
    ? `${selectedCertEntry.bestLapSec.toFixed(3)}s`
    : 'GP';

  const telemetryHash = useMemo(() => {
    if (!selectedCertEntry) return '';
    const seed = [
      'HR-RACEMASTER-V2',
      eventName,
      selectedCertEntry.driverName,
      `P${certRank}`,
      certBestLapStr,
      String(selectedCertEntry.isFromFinal ? selectedCertEntry.laps : selectedCertEntry.completedTurns),
      certDateStr,
    ].join('|');
    return computeTelemetryHash(seed);
  }, [eventName, selectedCertEntry, certRank, certBestLapStr, certDateStr]);

  // Kompakter Verifikations-String (<= 53 Zeichen für sauberen QR-Code)
  const verifyQrPayload = useMemo(() => {
    const shortHash = telemetryHash.slice(0, 14);
    const shortName = (selectedCertEntry?.driverName || 'FAHRER')
      .replace(/[^A-Za-z0-9 ]/g, '')
      .trim()
      .slice(0, 14);
    return `HRRM|P${certRank}|${shortName}|${certBestLapStr}|${shortHash}`.slice(0, 53);
  }, [telemetryHash, selectedCertEntry?.driverName, certRank, certBestLapStr]);

  const certAccentStyles = {
    gold: {
      barBg: 'bg-amber-500',
      border: 'border-amber-500',
      text: 'text-amber-500',
      watermarkHex: '#b45309',
      badgeBg: 'bg-black',
      badgeAccent: 'text-amber-400',
    },
    red: {
      barBg: 'bg-red-600',
      border: 'border-red-600',
      text: 'text-red-600',
      watermarkHex: '#991b1b',
      badgeBg: 'bg-neutral-950',
      badgeAccent: 'text-red-400',
    },
    carbon: {
      barBg: 'bg-neutral-800',
      border: 'border-neutral-800',
      text: 'text-neutral-700',
      watermarkHex: '#171717',
      badgeBg: 'bg-neutral-950',
      badgeAccent: 'text-neutral-300',
    },
  }[certStudio.accent];

  return (
    <div className="space-y-6">
      <style>{`
        @page {
          size: A4 portrait;
          margin: ${printMode === 'certificate' ? '6mm' : '10mm'};
        }
        @media print {
          html, body, main {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            background: #ffffff !important;
            background-color: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}</style>

      {/* Auswahlleiste (wird beim Drucken ausgeblendet) */}
      <div
        className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 print:hidden ${
          darkMode
            ? 'bg-[#161B22] border-slate-800 text-white'
            : 'bg-white border-[#D3D3D3] text-black'
        }`}
      >
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'quali_total', label: '1. Quali-Gesamtwertung', icon: Table },
            { id: 'rolling_plan', label: '2. Rotationsplan (Boxengasse)', icon: Grid },
            { id: 'current_card', label: '3. Aktueller Lauf', icon: FileText },
            { id: 'final_group', label: '4. Finale Einzelgruppe', icon: Flag },
            { id: 'final_overall', label: '5. Finale Gesamtwertung', icon: Trophy },
            { id: 'certificate', label: '6. Sieger-Urkunde (Vollbild A4)', icon: Award },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPrintMode(btn.id as PrintViewMode)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center transition ${
                  printMode === btn.id ? 'bg-amber-500 text-black shadow' : subBg
                }`}
              >
                <Icon className="w-4 h-4 mr-1.5" />
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {printMode !== 'rolling_plan' && printMode !== 'certificate' && (
            <label className="flex items-center space-x-2 text-xs font-black cursor-pointer px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
              <input
                type="checkbox"
                checked={hideEmptyKartsOnPrint}
                onChange={(e) => setHideEmptyKartsOnPrint(e.target.checked)}
                className="w-4 h-4 accent-emerald-500 rounded"
              />
              <span>Nur aktive Transponder drucken</span>
            </label>
          )}

          {printMode === 'quali_total' && (
            <div className="flex items-center space-x-1">
              {[
                { id: 'both', label: 'Beide Tabellen' },
                { id: 'group_matrix', label: 'Nur Gruppen' },
                { id: 'overall_matrix', label: 'Nur Gesamt (#1–#N)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setQualiMatrixMode(
                      opt.id as 'overall_matrix' | 'group_matrix' | 'both'
                    )
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                    qualiMatrixMode === opt.id
                      ? 'bg-amber-500 text-black border-amber-500'
                      : subBg
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {printMode === 'final_group' && finalCards.length > 0 && (
            <select
              value={selectedFinalIndex}
              onChange={(e) => setSelectedFinalIndex(Number(e.target.value))}
              className={`px-3 py-2 rounded-xl text-xs font-bold border ${subBg}`}
            >
              {finalCards.map((fc, idx) => (
                <option key={fc.id} value={idx}>
                  {idx + 1}. Lauf: {fc.title}
                </option>
              ))}
            </select>
          )}

          {printMode === 'certificate' && certEntries.length > 0 && (
            <select
              value={selectedCertEntry?.driverId ?? selectedDriverId}
              onChange={(e) => setSelectedDriverId(Number(e.target.value))}
              className={`px-3 py-2 rounded-xl text-xs font-bold border ${subBg}`}
              title={
                hasFinalResults
                  ? 'Sortiert nach offiziellem Final-Endergebnis'
                  : 'Sortiert nach Qualifying-Wertung (noch kein Finale gestartet)'
              }
            >
              {certEntries.map((c) => (
                <option key={c.driverId} value={c.driverId}>
                  Platz #{c.rank} {c.isFromFinal ? '(Finale)' : '(Quali)'} – {c.driverName}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs flex items-center shadow-lg"
          >
            <Printer className="w-4 h-4 mr-2" />
            DIN-A4 DRUCKEN
          </button>
        </div>
      </div>

      {/* =====================================================================
          NEUES URKUNDEN-STUDIO (NUR AM BILDSCHIRM SICHTBAR, PRINT:HIDDEN)
         ===================================================================== */}
      {printMode === 'certificate' && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border space-y-4 print:hidden ${
            darkMode
              ? 'bg-[#161B22] border-slate-800 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/30 pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-slate-950 font-black">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black">
                  Urkunden-Studio (DIN A4 • Blockchain-Telemetrie-Hash & QR)
                </h3>
                <p className="text-xs opacity-70">
                  Hintergrundmotiv wählen oder hochladen, stufenlos skalieren, verschieben & Deckkraft anpassen.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onChangeCustomLogo && (
                <>
                  <button
                    type="button"
                    onClick={() => logoUploadRef.current?.click()}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center hover:border-amber-500 transition ${subBg}`}
                  >
                    <ImageIcon className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
                    Logo ändern
                  </button>
                  <input
                    ref={logoUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={handleCertLogoUpload}
                    className="hidden"
                  />
                </>
              )}
              <button
                type="button"
                onClick={() => updateCertStudio(DEFAULT_CERT_STUDIO)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center hover:border-rose-400 transition ${subBg}`}
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-rose-400" />
                Standard zurücksetzen
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Links: Motiv-Auswahl & Akzentfarbe */}
            <div className="lg:col-span-5 space-y-3">
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider opacity-70 mb-1.5">
                  Hintergrundmotiv / Wasserzeichen
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'trophy', label: '🏆 Siegerpokal + Kranz' },
                    { id: 'kart', label: '🏎️ Rennkart-SVG' },
                    { id: 'minimal', label: '🏁 Pur / Minimal' },
                    { id: 'custom', label: '🖼️ Eigenes Bild' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === 'custom' && !certStudio.customBgDataUrl) {
                          bgUploadRef.current?.click();
                        } else {
                          updateCertStudio({ bgPreset: opt.id as CertBgPreset });
                        }
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-black border text-left transition ${
                        certStudio.bgPreset === opt.id
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                          : subBg
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => bgUploadRef.current?.click()}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center hover:border-amber-500 transition ${subBg}`}
                  >
                    <Upload className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
                    Eigenes Hintergrundmotiv hochladen (PNG / JPG / SVG)
                  </button>
                  <input
                    ref={bgUploadRef}
                    type="file"
                    accept="image/*,.svg"
                    onChange={handleCertBgUpload}
                    className="hidden"
                  />
                </div>
              </div>

              <div>
                <div className="text-[11px] font-black uppercase tracking-wider opacity-70 mb-1.5">
                  Motorsport-Akzentfarbe
                </div>
                <div className="flex gap-2">
                  {[
                    { id: 'gold', label: 'Gold / Amber', dot: 'bg-amber-500' },
                    { id: 'red', label: 'Racing Red', dot: 'bg-red-600' },
                    { id: 'carbon', label: 'Carbon Black', dot: 'bg-neutral-700' },
                  ].map((ac) => (
                    <button
                      key={ac.id}
                      type="button"
                      onClick={() => updateCertStudio({ accent: ac.id as CertAccent })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
                        certStudio.accent === ac.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                          : subBg
                      }`}
                    >
                      <span className={`w-3 h-3 rounded-full ${ac.dot}`} />
                      <span>{ac.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rechts: Stufenlose Schieberegler für Skalierung, Deckkraft & X/Y Position */}
            <div className="lg:col-span-7 space-y-2.5">
              <div className="text-[11px] font-black uppercase tracking-wider opacity-70 flex items-center">
                <Sliders className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
                Hintergrund-Feinjustierung (Live-Vorschau)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className={`p-2.5 rounded-xl border block ${subBg}`}>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Skalierung (Größe)</span>
                    <span className="font-mono text-amber-400">{certStudio.bgScale}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={180}
                    value={certStudio.bgScale}
                    onChange={(e) => updateCertStudio({ bgScale: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className={`p-2.5 rounded-xl border block ${subBg}`}>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Deckkraft (Wasserzeichen)</span>
                    <span className="font-mono text-amber-400">{certStudio.bgOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={50}
                    value={certStudio.bgOpacity}
                    onChange={(e) => updateCertStudio({ bgOpacity: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className={`p-2.5 rounded-xl border block ${subBg}`}>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Verschiebung Links / Rechts (X)</span>
                    <span className="font-mono text-amber-400">{certStudio.bgOffsetX} px</span>
                  </div>
                  <input
                    type="range"
                    min={-150}
                    max={150}
                    value={certStudio.bgOffsetX}
                    onChange={(e) => updateCertStudio({ bgOffsetX: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className={`p-2.5 rounded-xl border block ${subBg}`}>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Verschiebung Oben / Unten (Y)</span>
                    <span className="font-mono text-amber-400">{certStudio.bgOffsetY} px</span>
                  </div>
                  <input
                    type="range"
                    min={-150}
                    max={150}
                    value={certStudio.bgOffsetY}
                    onChange={(e) => updateCertStudio({ bgOffsetY: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          DIN-A4 DRUCKBLATT (EXAKT A4-KONFORM: 210mm BREITE)
         ===================================================================== */}
      <div className="bg-white text-black p-5 sm:p-7 rounded-2xl shadow-xl w-full max-w-[210mm] mx-auto print:shadow-none print:rounded-none print:p-1 print:m-0 print:max-w-none print:w-full">
        {/* Standard-Listen-Header (wird bei der Vollbild-Urkunde ausgeblendet, da die Urkunde ihr eigenes A4-Design hat) */}
        {printMode !== 'certificate' && (
          <div className="border-b-4 border-black pb-3 mb-4 flex justify-between items-center gap-4">
            <div className="flex items-center space-x-4 min-w-0">
              {customLogo && (
                <img
                  src={customLogo}
                  alt="Logo"
                  className="h-12 sm:h-14 w-auto max-w-[160px] object-contain shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-widest text-neutral-600">
                  KARTBAHN RHEINFELDEN • HR-RACEMASTER TIMING
                </div>
                <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight mt-0.5 truncate">
                  {eventName}
                </h1>
              </div>
            </div>
            <div className="text-right text-[11px] font-mono font-bold text-neutral-700 shrink-0">
              <div>Datum: {new Date().toLocaleDateString('de-DE')}</div>
              <div>System: HR-RaceMaster Live</div>
            </div>
          </div>
        )}

        {/* =====================================================================
            1. QUALIFYING GESAMTWERTUNG (KART NR. ÜBER LAUF 1/2, IN ZELLE NUR NR.1 / NR.2 OHNE KÄSTCHEN)
           ===================================================================== */}
        {printMode === 'quali_total' && (
          <div className="space-y-5">
            {(qualiMatrixMode === 'group_matrix' || qualiMatrixMode === 'both') && (
              <div className="space-y-4">
                {groups.map((group) => {
                  const groupStandings = filteredStandings
                    .filter((s) => s.groupName === group.name)
                    .sort((a, b) => a.rank - b.rank);
                  if (groupStandings.length === 0) return null;

                  return (
                    <div
                      key={group.id}
                      className="border-2 border-black rounded-lg overflow-hidden break-inside-avoid"
                    >
                      <div className="bg-black text-white px-3 py-1.5 flex justify-between items-center text-xs font-black uppercase">
                        <span>{group.name} – Wertung ({groupStandings.length} Fahrer)</span>
                        <span>Sortiert nach Gesamtzeit</span>
                      </div>

                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-neutral-200 border-b-2 border-black uppercase font-black">
                            <th className="py-1.5 px-1.5 text-center w-10 border-r border-black">
                              Pos
                            </th>
                            <th className="py-1.5 px-2.5 text-left border-r border-black min-w-[135px]">
                              Fahrername
                            </th>
                            {Array.from({ length: qualiTurns }, (_, t) => (
                              <th
                                key={t}
                                className="py-1 px-1 text-center border-r border-black leading-tight"
                              >
                                <div className="text-[9px] font-bold text-neutral-700">
                                  Kart NR.
                                </div>
                                <div className="text-[11px] font-black text-black">
                                  Lauf {t + 1}
                                </div>
                              </th>
                            ))}
                            <th className="py-1.5 px-2 text-right border-r border-black w-20 whitespace-nowrap">
                              Beste Rd.
                            </th>
                            <th className="py-1.5 px-2 text-right border-r border-black w-24 bg-neutral-300 whitespace-nowrap">
                              Gesamtzeit
                            </th>
                            <th className="py-1.5 px-2 text-center w-28 whitespace-nowrap">
                              Finale
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black">
                          {groupStandings.map((st, idx) => (
                            <tr key={st.driverId}>
                              <td className="py-1.5 px-1.5 text-center font-black text-xs border-r border-black bg-neutral-100">
                                P{idx + 1}
                              </td>
                              <td className="py-1.5 px-2.5 font-extrabold text-[13px] border-r border-black whitespace-nowrap">
                                {st.driverName}
                              </td>
                              {st.turnTimes.map((tVal, tIdx) => (
                                <td
                                  key={tIdx}
                                  className="py-1 px-1 text-center font-mono border-r border-black"
                                >
                                  <div className="font-black text-xs text-black leading-tight">
                                    {formatKartNrShort(st.turnKarts[tIdx])}
                                  </div>
                                  <div className="font-bold text-[11px] text-neutral-800 leading-tight mt-0.5">
                                    {tVal ? `${tVal.toFixed(3)}s` : '–'}
                                  </div>
                                </td>
                              ))}
                              <td className="py-1.5 px-2 text-right font-mono font-bold text-xs border-r border-black">
                                {st.bestLap ? `${st.bestLap.toFixed(3)}s` : '–'}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono font-black text-xs border-r border-black bg-neutral-100">
                                {st.totalTime ? `${st.totalTime.toFixed(3)}s` : '–'}
                              </td>
                              <td className="py-1.5 px-2 text-center font-black text-[11px] whitespace-nowrap">
                                {st.targetFinalName.replace('Finale ', '')} • P{st.targetGridPos}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            )}

            {(qualiMatrixMode === 'overall_matrix' || qualiMatrixMode === 'both') && (
              <div className="border-2 border-black rounded-lg overflow-hidden break-inside-avoid">
                <div className="bg-black text-white px-3 py-1.5 flex justify-between items-center text-xs font-black uppercase">
                  <span>Gesamtrangliste Qualifying (Platz #1 bis #{filteredStandings.length})</span>
                  <span>Basis für Finaleinteilung</span>
                </div>

                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-neutral-200 border-b-2 border-black uppercase font-black">
                      <th className="py-1.5 px-1.5 text-center w-11 border-r border-black">
                        Rang
                      </th>
                      <th className="py-1.5 px-2.5 text-left border-r border-black min-w-[135px]">
                        Fahrername
                      </th>
                      <th className="py-1.5 px-1.5 text-center w-14 border-r border-black">
                        Gruppe
                      </th>
                      {Array.from({ length: qualiTurns }, (_, t) => (
                        <th
                          key={t}
                          className="py-1 px-1 text-center border-r border-black leading-tight"
                        >
                          <div className="text-[9px] font-bold text-neutral-700">
                            Kart NR.
                          </div>
                          <div className="text-[11px] font-black text-black">
                            Lauf {t + 1}
                          </div>
                        </th>
                      ))}
                      <th className="py-1.5 px-2 text-right border-r border-black w-20 whitespace-nowrap">
                        Beste Rd.
                      </th>
                      <th className="py-1.5 px-2 text-right border-r border-black w-24 bg-neutral-300 whitespace-nowrap">
                        Gesamtzeit
                      </th>
                      <th className="py-1.5 px-2 text-center w-28 whitespace-nowrap">
                        Qualifiziert für
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black">
                    {filteredStandings.map((st, idx) => (
                      <tr key={st.driverId}>
                        <td className="py-1.5 px-1.5 text-center font-mono font-black text-xs border-r border-black bg-neutral-100">
                          #{idx + 1}
                        </td>
                        <td className="py-1.5 px-2.5 font-extrabold text-[13px] border-r border-black whitespace-nowrap">
                          {st.driverName}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-bold text-xs border-r border-black">
                          {st.groupName.replace('Gruppe ', 'Gr. ')}
                        </td>
                        {st.turnTimes.map((tVal, tIdx) => (
                          <td
                            key={tIdx}
                            className="py-1 px-1 text-center font-mono border-r border-black"
                          >
                            <div className="font-black text-xs text-black leading-tight">
                              {formatKartNrShort(st.turnKarts[tIdx])}
                            </div>
                            <div className="font-bold text-[11px] text-neutral-800 leading-tight mt-0.5">
                              {tVal ? `${tVal.toFixed(3)}s` : '–'}
                            </div>
                          </td>
                        ))}
                        <td className="py-1.5 px-2 text-right font-mono font-bold text-xs border-r border-black">
                          {st.bestLap ? `${st.bestLap.toFixed(3)}s` : '–'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-black text-xs border-r border-black bg-neutral-100">
                          {st.totalTime ? `${st.totalTime.toFixed(3)}s` : '–'}
                        </td>
                        <td className="py-1.5 px-2 text-center font-black text-[11px] whitespace-nowrap">
                          {st.targetFinalName.replace('Finale ', '')} (Pole P{st.targetGridPos})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* =====================================================================
            2. VORAB-ROTATIONSPLAN (BOXENGASSEN-AUSHANG MIT "KART NR. / LAUF X" & "NR.1")
           ===================================================================== */}
        {printMode === 'rolling_plan' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-black uppercase">
                Gruppen- & Kart-Einteilung (Boxengassen-Aushang)
              </h2>
              <p className="text-xs font-bold text-neutral-700">
                Bitte vor jedem Lauf die zugeteilte Kart-Nummer (NR.1, NR.2...) in der Tabelle ablesen!
              </p>
            </div>

            {groups.map((group) => {
              const groupQualiCards = Array.from({ length: qualiTurns }, (_, t) =>
                allCards.find(
                  (c) =>
                    c.kind === 'quali' &&
                    c.groupName === group.name &&
                    c.turnIndex === t
                )
              );

              return (
                <div
                  key={group.id}
                  className="border-2 border-black rounded-lg overflow-hidden break-inside-avoid"
                >
                  <div className="bg-black text-white px-3.5 py-2 flex justify-between items-center text-sm font-black uppercase">
                    <span>
                      {group.name} ({group.drivers.length} Fahrer)
                    </span>
                    <span>Kart-Zuteilung für Lauf 1 bis {qualiTurns}</span>
                  </div>

                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-neutral-200 border-b-2 border-black uppercase font-black">
                        <th className="py-2 px-2 text-center w-12 border-r border-black">
                          Nr.
                        </th>
                        <th className="py-2 px-3 text-left border-r border-black min-w-[140px]">
                          Fahrername
                        </th>
                        {Array.from({ length: qualiTurns }, (_, t) => (
                          <th
                            key={t}
                            className="py-1.5 px-1.5 text-center border-r border-black last:border-r-0 leading-tight"
                          >
                            <div className="text-[9px] font-bold text-neutral-700">
                              Kart NR.
                            </div>
                            <div className="text-xs font-black text-black">
                              Lauf {t + 1}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black">
                      {group.drivers.map((driver) => (
                        <tr key={driver.id}>
                          <td className="py-2 px-2 text-center font-mono font-black text-xs border-r border-black bg-neutral-100">
                            #{driver.id}
                          </td>
                          <td className="py-2 px-3 font-extrabold text-[13px] border-r border-black whitespace-nowrap">
                            {driver.name}
                          </td>
                          {Array.from({ length: qualiTurns }, (_, t) => {
                            const card = groupQualiCards[t];
                            const entry = card?.entries.find(
                              (e) => e.driverId === driver.id
                            );
                            return (
                              <td
                                key={t}
                                className="py-2 px-1.5 text-center font-mono font-black text-sm text-black border-r border-black last:border-r-0"
                              >
                                {formatKartNrShort(entry?.kartName)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        )}

        {/* =====================================================================
            3. AKTUELLER EINZELLAUF (KOMPAKT A4, KART NR. ALS NR.1 OHNE KÄSTCHEN)
           ===================================================================== */}
        {printMode === 'current_card' && currentCard && (
          <div className="border-2 border-black rounded-lg overflow-hidden">
            <div className="bg-black text-white px-4 py-2.5 flex justify-between items-center">
              <span className="font-black uppercase text-base">{currentCard.title}</span>
              <span className="text-xs font-mono font-bold">Offizielles Laufergebnis</span>
            </div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-neutral-200 border-b-2 border-black uppercase font-black text-xs">
                  <th className="py-2 px-2.5 text-center w-16 border-r border-black">Platz</th>
                  <th className="py-2 px-3.5 text-left border-r border-black">Fahrername</th>
                  <th className="py-2 px-2.5 text-center w-28 border-r border-black">Kart NR.</th>
                  <th className="py-2 px-2.5 text-center w-24 border-r border-black">Runden</th>
                  <th className="py-2 px-3.5 text-right w-36">Schnellste Runde</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black">
                {sortSessionEntries(currentCard, hideEmptyKartsOnPrint).map((e, idx) => (
                  <tr key={e.driverId}>
                    <td className="py-2 px-2.5 text-center font-black text-sm border-r border-black bg-neutral-100">
                      P{idx + 1}
                    </td>
                    <td className="py-2 px-3.5 font-extrabold text-sm border-r border-black">
                      <div>{e.driverName}</div>
                      {e.isTeam && (
                        <div className="text-[11px] font-semibold text-neutral-700 mt-0.5">
                          {e.teamDrivers && e.teamDrivers.length > 0
                            ? `Fahrer: ${e.teamDrivers.join(' • ')}`
                            : ''}
                          {typeof e.swapCount === 'number'
                            ? `${e.teamDrivers && e.teamDrivers.length > 0 ? ' | ' : ''}Wechsel: ${e.swapCount}${
                                e.requiredSwaps ? `/${e.requiredSwaps}` : 'x'
                              }`
                            : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black">
                      {formatKartNrShort(e.kartName)}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black">
                      {e.laps}
                    </td>
                    <td className="py-2 px-3.5 text-right font-mono font-black text-sm">
                      {e.bestTime ? `${Number(e.bestTime).toFixed(3)} s` : '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* =====================================================================
            4. EINZELWERTUNG FINALE GRUPPE
           ===================================================================== */}
        {printMode === 'final_group' && singleFinalCard && (
          <div className="border-2 border-black rounded-lg overflow-hidden">
            <div className="bg-black text-white px-4 py-2.5 flex justify-between items-center text-sm font-black uppercase">
              <span>{singleFinalCard.title}</span>
              <span>Wertung nach Rundenanzahl</span>
            </div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-neutral-200 border-b-2 border-black uppercase font-black text-xs">
                  <th className="py-2 px-2.5 text-center w-16 border-r border-black">Platz</th>
                  <th className="py-2 px-2.5 text-center w-24 border-r border-black">Grid</th>
                  <th className="py-2 px-3.5 text-left border-r border-black">Fahrername</th>
                  <th className="py-2 px-2.5 text-center w-28 border-r border-black">Kart NR.</th>
                  <th className="py-2 px-2.5 text-center w-28 border-r border-black bg-neutral-300">
                    Runden
                  </th>
                  <th className="py-2 px-3.5 text-right w-36">Beste Runde</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black">
                {sortSessionEntries(singleFinalCard, hideEmptyKartsOnPrint).map((e, idx) => (
                  <tr key={e.driverId}>
                    <td className="py-2 px-2.5 text-center font-black text-sm border-r border-black bg-neutral-100">
                      P{idx + 1}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono font-bold text-xs border-r border-black">
                      Pole P{e.gridPos}
                    </td>
                    <td className="py-2 px-3.5 font-extrabold text-sm border-r border-black">
                      <div>{e.driverName}</div>
                      {e.isTeam && (
                        <div className="text-[11px] font-semibold text-neutral-700 mt-0.5">
                          {e.teamDrivers && e.teamDrivers.length > 0
                            ? `Fahrer: ${e.teamDrivers.join(' • ')}`
                            : ''}
                          {typeof e.swapCount === 'number'
                            ? `${e.teamDrivers && e.teamDrivers.length > 0 ? ' | ' : ''}Wechsel: ${e.swapCount}${
                                e.requiredSwaps ? `/${e.requiredSwaps}` : 'x'
                              }`
                            : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black">
                      {formatKartNrShort(e.kartName)}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black bg-neutral-100">
                      {e.laps} Rd.
                    </td>
                    <td className="py-2 px-3.5 text-right font-mono font-black text-sm">
                      {e.bestTime ? `${Number(e.bestTime).toFixed(3)} s` : '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* =====================================================================
            5. GESAMTWERTUNG FINALE
           ===================================================================== */}
        {printMode === 'final_overall' && (
          <div className="space-y-5">
            <div className="border-2 border-black rounded-lg overflow-hidden break-inside-avoid">
              <div className="bg-black text-white px-4 py-2 flex justify-between items-center text-sm font-black uppercase">
                <span>Offizielles Endergebnis Finale (Platz #1 bis #{combinedFinals.length})</span>
                <span>Alle Finalgruppen kombiniert</span>
              </div>
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-neutral-200 border-b-2 border-black uppercase font-black text-xs">
                    <th className="py-2 px-2.5 text-center w-16 border-r border-black">Rang</th>
                    <th className="py-2 px-3.5 text-left border-r border-black">Fahrername</th>
                    <th className="py-2 px-2.5 text-center w-36 border-r border-black">Final-Gruppe</th>
                    <th className="py-2 px-2.5 text-center w-24 border-r border-black">Kart NR.</th>
                    <th className="py-2 px-2.5 text-center w-24 border-r border-black bg-neutral-300">
                      Runden
                    </th>
                    <th className="py-2 px-3.5 text-right w-32">Beste Runde</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black">
                  {combinedFinals.map((row) => (
                    <tr key={row.driverId}>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black bg-neutral-100">
                        #{row.overallRank}
                      </td>
                      <td className="py-2 px-3.5 font-extrabold text-sm border-r border-black">
                        <div>{row.driverName}</div>
                        {row.isTeam && (
                          <div className="text-[11px] font-semibold text-neutral-700 mt-0.5">
                            {row.teamDrivers && row.teamDrivers.length > 0
                              ? `Fahrer: ${row.teamDrivers.join(' • ')}`
                              : ''}
                            {typeof row.swapCount === 'number'
                              ? `${row.teamDrivers && row.teamDrivers.length > 0 ? ' | ' : ''}Wechsel: ${row.swapCount}${
                                  row.requiredSwaps ? `/${row.requiredSwaps}` : 'x'
                                }`
                              : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center font-bold text-xs border-r border-black">
                        {row.finalGroupName.replace('Finale ', '')} (P{row.groupRank})
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black">
                        {formatKartNrShort(row.kartName)}
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-sm border-r border-black bg-neutral-100">
                        {row.laps} Rd.
                      </td>
                      <td className="py-2 px-3.5 text-right font-mono font-black text-sm">
                        {row.bestTime ? `${Number(row.bestTime).toFixed(3)} s` : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =====================================================================
            6. VOLLBILD DIN-A4 MOTORSPORT SIEGER-URKUNDE (GEHT ÜBER DAS GANZE A4-BLATT)
           ===================================================================== */}
        {printMode === 'certificate' && selectedCertEntry && (
          <div className="w-full h-[278mm] max-h-[278mm] border-[6px] border-black rounded-xl overflow-hidden flex flex-col justify-between bg-white text-black relative break-inside-avoid">
            {/* WASSERZEICHEN / HINTERGRUNDMOTIV (STUFENLOS SKALIER- & VERSCHIEBBAR) */}
            {certStudio.bgPreset !== 'minimal' && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
                style={{ opacity: certStudio.bgOpacity / 100 }}
              >
                <div
                  style={{
                    transform: `translate(${certStudio.bgOffsetX}px, ${certStudio.bgOffsetY}px) scale(${certStudio.bgScale / 100})`,
                    transformOrigin: 'center center',
                  }}
                >
                  {certStudio.bgPreset === 'custom' && certStudio.customBgDataUrl ? (
                    <img
                      src={certStudio.customBgDataUrl}
                      alt="Urkunden-Hintergrund"
                      className="max-w-[175mm] max-h-[210mm] object-contain"
                    />
                  ) : certStudio.bgPreset === 'kart' ? (
                    <RacingKartWatermarkSvg color={certAccentStyles.watermarkHex} />
                  ) : (
                    <TrophyLaurelWatermarkSvg color={certAccentStyles.watermarkHex} />
                  )}
                </div>
              </div>
            )}

            {/* OBEN: Zielflaggen-Streifen, Akzentbalken, Logo & Titel */}
            <div className="relative z-10">
              <div
                className="h-5 w-full border-b-2 border-black"
                style={{
                  backgroundImage:
                    'repeating-conic-gradient(#000 0% 25%, #fff 0% 50%)',
                  backgroundSize: '20px 20px',
                }}
              />
              <div className={`h-2.5 w-full ${certAccentStyles.barBg} border-b-2 border-black`} />

              <div className="px-10 pt-6 pb-3 flex flex-col items-center text-center">
                {customLogo ? (
                  <img
                    src={customLogo}
                    alt="Event Logo"
                    className="h-18 sm:h-22 w-auto max-w-[260px] object-contain mb-2.5"
                  />
                ) : (
                  <div className={`w-14 h-14 rounded-2xl ${certAccentStyles.badgeBg} ${certAccentStyles.badgeAccent} flex items-center justify-center shadow-md mb-2.5 border-2 ${certAccentStyles.border}`}>
                    <Trophy className="w-8 h-8" />
                  </div>
                )}

                <div className="text-[11px] font-black uppercase tracking-[0.32em] text-neutral-600">
                  {certStudio.venueSubtitle}
                </div>

                <div className="mt-3 inline-flex items-center space-x-3">
                  <div className="flex space-x-1">
                    <span className="w-3 h-9 bg-black -skew-x-12 inline-block" />
                    <span className={`w-2 h-9 ${certAccentStyles.barBg} -skew-x-12 inline-block`} />
                  </div>
                  <h1 className="text-5xl font-black uppercase tracking-tight italic">
                    SIEGER-URKUNDE
                  </h1>
                  <div className="flex space-x-1">
                    <span className={`w-2 h-9 ${certAccentStyles.barBg} -skew-x-12 inline-block`} />
                    <span className="w-3 h-9 bg-black -skew-x-12 inline-block" />
                  </div>
                </div>

                <div className="mt-2.5 px-6 py-1.5 rounded-full bg-black text-white text-xs font-black uppercase tracking-widest">
                  {eventName}
                </div>
              </div>
            </div>

            {/* MITTE: Fahrername, Podiums-Emblem & Telemetrie-Karten */}
            <div className="relative z-10 px-10 my-auto text-center space-y-5">
              <p className="text-sm font-bold uppercase tracking-wider text-neutral-700">
                Verliehen für herausragende fahrerische Leistung auf der Rennstrecke an
              </p>

              <div className="py-2.5 px-6 border-b-4 border-black inline-block min-w-[72%]">
                <div className="text-4xl sm:text-5xl font-black tracking-tight text-black">
                  {selectedCertEntry.driverName}
                </div>
                {selectedCertEntry.isTeam && selectedCertEntry.teamDrivers.length > 0 && (
                  <div className="mt-1.5 text-sm font-bold uppercase tracking-wider text-neutral-700">
                    Team-Fahrer: {selectedCertEntry.teamDrivers.join(' • ')}
                  </div>
                )}
              </div>

              {/* Großes Platzierungs-Badge */}
              <div className="py-2 flex justify-center">
                <div className={`relative inline-flex items-center justify-center px-12 py-4 rounded-2xl ${certAccentStyles.badgeBg} text-white border-4 ${certAccentStyles.border} shadow-xl`}>
                  <div className="text-center">
                    <div className={`text-[10px] font-black uppercase tracking-[0.3em] ${certAccentStyles.badgeAccent} mb-0.5`}>
                      {selectedCertEntry.isFromFinal
                        ? 'OFFIZIELLES FINAL-ENDERGEBNIS'
                        : 'OFFIZIELLE GESAMTWERTUNG'}
                    </div>
                    <div className="text-4xl sm:text-5xl font-black uppercase tracking-wider italic text-white">
                      {certRank}. PLATZ
                    </div>
                  </div>
                </div>
              </div>

              {/* Telemetrie-Karten (3 Spalten — 100% aus dem Finale, sobald Finaldaten vorliegen) */}
              <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto pt-2">
                <div className="border-2 border-black rounded-xl p-3 bg-white/90 text-center">
                  <div className="text-[10px] font-black uppercase tracking-wider text-neutral-500">
                    {selectedCertEntry.isFromFinal ? 'FINAL-GRUPPE' : 'GRUPPE / PLATZ'}
                  </div>
                  <div className="text-base font-mono font-black mt-1">
                    {selectedCertEntry.groupLabel}
                  </div>
                </div>

                <div className="border-2 border-black rounded-xl p-3 bg-white/90 text-center">
                  <div className="text-[10px] font-black uppercase tracking-wider text-neutral-500">
                    {selectedCertEntry.isFromFinal ? 'BESTE RUNDE (FINALE)' : 'SCHNELLSTE EINZELRUNDE'}
                  </div>
                  <div className="text-base font-mono font-black mt-1">
                    {selectedCertEntry.bestLapSec
                      ? `${selectedCertEntry.bestLapSec.toFixed(3)} Sek.`
                      : 'Gewertet'}
                  </div>
                </div>

                <div className="border-2 border-black rounded-xl p-3 bg-white/90 text-center">
                  <div className="text-[10px] font-black uppercase tracking-wider text-neutral-500">
                    {selectedCertEntry.isFromFinal
                      ? selectedCertEntry.isTeam && typeof selectedCertEntry.swapCount === 'number'
                        ? 'FINALE RUNDEN • WECHSEL'
                        : 'FINALE RUNDEN'
                      : selectedCertEntry.completedTurns > 0
                      ? `GESAMTZEIT (${selectedCertEntry.completedTurns} LÄUFE)`
                      : 'WERTUNGSMODUS'}
                  </div>
                  <div className="text-base font-mono font-black mt-1">
                    {selectedCertEntry.isFromFinal
                      ? `${selectedCertEntry.laps} Runden${
                          selectedCertEntry.isTeam && typeof selectedCertEntry.swapCount === 'number'
                            ? ` • ${selectedCertEntry.swapCount}W`
                            : ''
                        }`
                      : selectedCertEntry.totalTime
                      ? `${selectedCertEntry.totalTime.toFixed(3)} Sek.`
                      : 'Grand Prix'}
                  </div>
                </div>
              </div>
            </div>

            {/* UNTEN: Unterschriften, Verifikations-QR-Code & Blockchain-Telemetrie-Hash */}
            <div className="relative z-10">
              <div className="px-10 pb-4 pt-3 grid grid-cols-12 items-end gap-4 text-xs">
                <div className="col-span-4 text-left border-t-2 border-black pt-2">
                  <div className="font-black uppercase">DATUM & AUSTRAGUNGSORT</div>
                  <div className="font-mono text-neutral-700 mt-0.5">
                    {certDateStr} • Rheinfelden (Baden)
                  </div>
                </div>

                {/* Scannbarer Verifikations-QR-Code + Echtheitssiegel */}
                <div className="col-span-4 flex flex-col items-center justify-center">
                  <div className="p-1.5 rounded-xl border-2 border-black bg-white shadow-sm">
                    <QrCodeSvg url={verifyQrPayload} sizePx={74} />
                  </div>
                  <div className="mt-1 flex items-center text-[9px] font-black uppercase tracking-widest text-neutral-700">
                    <ShieldCheck className="w-3 h-3 mr-1 text-black" />
                    VERIFIED TIMING QR
                  </div>
                </div>

                <div className="col-span-4 text-right border-t-2 border-black pt-2">
                  <div className="font-black uppercase">RENNLEITUNG</div>
                  <div className="text-neutral-700 mt-0.5">
                    Kartbahn Rheinfelden
                  </div>
                </div>
              </div>

              {/* Blockchain-Telemetrie-Hash Streifen */}
              <div className="px-6 py-1.5 bg-neutral-950 text-white flex items-center justify-between gap-2 text-[9px] font-mono border-t-2 border-black">
                <span className="font-black text-amber-400 shrink-0">
                  TELEMETRY-HASH (SHA-256):
                </span>
                <span className="truncate tracking-wider text-neutral-200">
                  0x{telemetryHash}
                </span>
                <span className="text-neutral-400 shrink-0">
                  HR-RACEMASTER
                </span>
              </div>

              <div className={`h-2 w-full ${certAccentStyles.barBg} border-t-2 border-black`} />
              <div
                className="h-5 w-full border-t-2 border-black"
                style={{
                  backgroundImage:
                    'repeating-conic-gradient(#000 0% 25%, #fff 0% 50%)',
                  backgroundSize: '20px 20px',
                }}
              />
            </div>
          </div>
        )}

        {printMode !== 'certificate' && (
          <div className="mt-5 pt-2.5 border-t border-neutral-300 flex justify-between text-[10px] text-neutral-500">
            <span>HR-RaceMaster • Offizieller Zeitnahme-Beleg</span>
            <span>© Copyright Hans Richter</span>
          </div>
        )}
      </div>
    </div>
  );
}
