// src/components/Header.tsx
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.

import React from 'react';
import {
  Settings,
  Grid,
  Activity,
  Flag,
  Printer,
  Sun,
  Moon,
  QrCode,
  HelpCircle,
  RefreshCw,
  Save,
  Radio,
  Plus,
  X,
  ArrowRight,
  Tv,
  Cpu,
  Gauge,
  Sparkles,
  Compass,
} from 'lucide-react';
import { EventSlotId, KarasState, MainTab, UiExperienceMode } from '../types/kart';

export const DEFAULT_RACEMASTER_LOGO = '/hr-racemaster-logo.png';

export interface HeaderEventSummary {
  slotId: EventSlotId;
  eventName: string;
  driversCount: number;
  activeKartsCount: number;
  currentSessionTitle: string;
  karasState: KarasState;
}

interface HeaderProps {
  activeSlot: EventSlotId;
  onSelectSlot: (slot: EventSlotId) => void;
  event2Enabled: boolean;
  onEnableEvent2: () => void;
  onCloseEvent2: () => void;
  trackSlot: EventSlotId;
  onSetTrackSlot: (slot: EventSlotId) => void;
  bridgeOnline: boolean;
  event1Summary: HeaderEventSummary;
  event2Summary: HeaderEventSummary;
  eventName: string;
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  uiMode: UiExperienceMode;
  onSetUiMode: (mode: UiExperienceMode) => void;
  activeKartsCount: number;
  maxTrackKarts: number;
  lastAutoSaveTime?: string;
  customLogo?: string;
  detectedTranspondersCount?: number;
  onOpenTransponderInspector: () => void;
  onOpenQrModal: () => void;
  onOpenBackupModal: () => void;
  onOpenHelpModal: (autoCheckUpdate?: boolean) => void;
}

export default function Header({
  activeSlot,
  onSelectSlot,
  event2Enabled,
  onEnableEvent2,
  onCloseEvent2,
  trackSlot,
  onSetTrackSlot,
  bridgeOnline,
  event1Summary,
  event2Summary,
  eventName,
  activeTab,
  setActiveTab,
  darkMode,
  setDarkMode,
  uiMode,
  onSetUiMode,
  activeKartsCount,
  maxTrackKarts,
  lastAutoSaveTime,
  customLogo,
  detectedTranspondersCount = 0,
  onOpenTransponderInspector,
  onOpenQrModal,
  onOpenBackupModal,
  onOpenHelpModal,
}: HeaderProps) {
  const activeLogoSrc = customLogo || DEFAULT_RACEMASTER_LOGO;
  const isEvent2 = activeSlot === 'event2';

  const navItems: {
    id: MainTab;
    step: string;
    label: string;
    shortLabel: string;
    icon: React.ElementType;
  }[] = [
    { id: 'setup', step: '1', label: 'Setup & Karts', shortLabel: 'Setup', icon: Settings },
    { id: 'rotation', step: '2', label: 'Gruppen & Plan', shortLabel: 'Gruppen', icon: Grid },
    { id: 'live', step: '3', label: 'Live-Rennen', shortLabel: 'Live', icon: Activity },
    { id: 'finals', step: '4', label: 'Finale', shortLabel: 'Finale', icon: Flag },
    { id: 'print', step: '5', label: 'A4 Druck & Urkunde', shortLabel: 'Drucken', icon: Printer },
  ];

  const headerBg = darkMode
    ? 'bg-[#0D1117]/95 border-slate-800/90 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';

  const surfaceBg = darkMode
    ? 'bg-[#161B22] border-slate-800'
    : 'bg-slate-100/90 border-slate-200';

  const neutralBtn = darkMode
    ? 'text-slate-300 hover:text-white hover:bg-slate-800/90'
    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/80';

  const dividerClass = darkMode ? 'bg-slate-700/70' : 'bg-slate-300';

  const backgroundTrackSummary =
    trackSlot !== activeSlot
      ? trackSlot === 'event1'
        ? event1Summary
        : event2Summary
      : null;

  return (
    <header
      className={`sticky top-0 z-40 backdrop-blur-md border-b px-3 sm:px-5 py-2 transition-colors print:hidden shadow-md ${headerBg}`}
    >
      {/* Exakt dasselbe Framing (max-w-[1680px]) wie <main> in page.tsx */}
      <div className="max-w-[1680px] mx-auto space-y-2">
        {/* =====================================================================
            ZEILE 1: KOMPAKTE KOPFLEISTE (Logo + Event-Status links | Geordnete Toolbar rechts)
           ===================================================================== */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Links: Logo + Event-Titel + kompakte Status-Pills */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onOpenHelpModal(false)}
              className="shrink-0 flex items-center hover:opacity-90 transition focus:outline-none"
              title="HR-RaceMaster Logo (Klicken für Hilfe & Logo-Einstellungen)"
            >
              <img
                src={activeLogoSrc}
                alt="HR-RaceMaster Logo"
                className="h-8 sm:h-9 w-auto max-w-[165px] object-contain block"
              />
            </button>

            <div className={`hidden sm:block h-6 w-px shrink-0 ${dividerClass}`} />

            <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span
                className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                  isEvent2
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                v2.9.2 • {isEvent2 ? 'E2' : 'E1'}
              </span>

              <h1 className="text-sm sm:text-base font-black tracking-tight truncate max-w-[180px] sm:max-w-[260px]">
                {eventName}
              </h1>

              <span
                className={`hidden md:inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                  bridgeOnline
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                    : 'bg-slate-500/10 text-slate-400 border-slate-500/25'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    bridgeOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                KaRaS {bridgeOnline ? 'Online' : 'Offline'}
              </span>

              <span className="hidden xl:inline-flex items-center text-[11px] font-semibold opacity-65 shrink-0">
                {activeKartsCount} Karts • Max. {maxTrackKarts}/Grp.
              </span>

              {lastAutoSaveTime && (
                <span className="hidden 2xl:inline-flex items-center text-[10px] font-mono opacity-55 shrink-0">
                  • Gespeichert {lastAutoSaveTime}
                </span>
              )}
            </div>
          </div>

          {/* Rechts: Geordnete, gruppierte Werkzeugleiste */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Gruppe 1: Modus (Einfach / Profi) */}
            <div
              className={`inline-flex items-center p-0.5 rounded-lg border text-[11px] ${surfaceBg}`}
              title="Einfach-Modus oder Profi-Modus mit allen Werkzeugen"
            >
              <button
                type="button"
                onClick={() => onSetUiMode('easy')}
                className={`px-2 py-1 rounded-md font-black flex items-center gap-1 transition ${
                  uiMode === 'easy'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Einfach</span>
              </button>
              <button
                type="button"
                onClick={() => onSetUiMode('pro')}
                className={`px-2 py-1 rounded-md font-black transition ${
                  uiMode === 'pro'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                Profi
              </button>
            </div>

            {/* Gruppe 2: Live-Monitore & Check-In */}
            <div className={`inline-flex items-center p-0.5 rounded-lg border gap-0.5 ${surfaceBg}`}>
              <a
                href="/tv"
                target="_blank"
                rel="noreferrer"
                title="Zuschauer-TV / Live-Monitor in eigenem Fenster öffnen"
                className="flex items-center px-2.5 py-1 rounded-md text-[11px] font-black text-fuchsia-300 hover:bg-fuchsia-500 hover:text-slate-950 transition"
              >
                <Tv className="w-3.5 h-3.5 mr-1 shrink-0" />
                <span>TV</span>
              </a>
              <a
                href="/box"
                target="_blank"
                rel="noreferrer"
                title="Fahreranzeige / Box-Monitor in eigenem Fenster öffnen"
                className="flex items-center px-2.5 py-1 rounded-md text-[11px] font-black text-sky-300 hover:bg-sky-500 hover:text-slate-950 transition"
              >
                <Gauge className="w-3.5 h-3.5 mr-1 shrink-0" />
                <span>Box</span>
              </a>
              <button
                type="button"
                onClick={onOpenTransponderInspector}
                title="Erfasste Transponder-IDs & karts.dat Kartnamen prüfen"
                className="flex items-center px-2.5 py-1 rounded-md text-[11px] font-black text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition"
              >
                <Cpu className="w-3.5 h-3.5 mr-1 shrink-0" />
                <span>IDs ({detectedTranspondersCount})</span>
              </button>
              <button
                type="button"
                onClick={onOpenQrModal}
                title="Smartphone Check-In QR-Code öffnen"
                className={`flex items-center px-2.5 py-1 rounded-md text-[11px] font-black transition ${
                  isEvent2
                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 mr-1 shrink-0" />
                <span>QR</span>
              </button>
            </div>

            {/* Gruppe 3: System (Backup, Update, Hilfe, Theme) */}
            <div className={`inline-flex items-center p-0.5 rounded-lg border gap-0.5 ${surfaceBg}`}>
              <button
                type="button"
                onClick={onOpenBackupModal}
                title="Backup & JSON-Export"
                className={`flex items-center px-2 py-1 rounded-md text-[11px] font-bold transition ${neutralBtn}`}
              >
                <Save className="w-3.5 h-3.5 sm:mr-1 text-emerald-400 shrink-0" />
                <span className="hidden md:inline">Backup</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHelpModal(true)}
                title="Update prüfen / Offline-ZIP installieren"
                className={`flex items-center px-2 py-1 rounded-md text-[11px] font-bold transition ${neutralBtn}`}
              >
                <RefreshCw className="w-3.5 h-3.5 sm:mr-1 text-sky-400 shrink-0" />
                <span className="hidden lg:inline">Update</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHelpModal(false)}
                title="Hilfe & Logo-Einstellungen"
                className={`flex items-center px-2 py-1 rounded-md text-[11px] font-bold transition ${neutralBtn}`}
              >
                <HelpCircle className="w-3.5 h-3.5 sm:mr-1 text-amber-400 shrink-0" />
                <span className="hidden lg:inline">Hilfe</span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                title="Hell / Dunkel umschalten"
                className={`p-1 rounded-md transition ${neutralBtn}`}
              >
                {darkMode ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* =====================================================================
            ZEILE 2: 5-SCHRITTE NAVIGATION + KOMPAKTER DUAL-EVENT UMSCHALTER
           ===================================================================== */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
          {/* 5-Schritte Hauptnavigation */}
          <nav
            className={`flex-1 grid grid-cols-5 gap-1 p-1 rounded-xl border ${surfaceBg}`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const activeClasses = isEvent2
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'bg-amber-500 text-slate-950 shadow-sm';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-center px-2 sm:px-3 py-1.5 rounded-lg font-black text-xs sm:text-[13px] transition-all active:scale-[0.98] ${
                    isActive
                      ? activeClasses
                      : darkMode
                      ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950'
                  }`}
                >
                  <span
                    className={`hidden md:inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-black mr-1.5 shrink-0 ${
                      isActive
                        ? 'bg-black/20 text-slate-950'
                        : isEvent2
                        ? 'bg-sky-500/15 text-sky-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {item.step}
                  </span>
                  <Icon className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                  <span className="hidden xl:inline truncate">{item.label}</span>
                  <span className="xl:hidden truncate">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Kompakter Dual-Event Umschalter direkt rechts neben der Navigation */}
          {(uiMode === 'pro' || event2Enabled) && (
            <div
              className={`flex items-center gap-1 p-1 rounded-xl border shrink-0 ${surfaceBg}`}
            >
              {/* Event 1 */}
              <div
                onClick={() => onSelectSlot('event1')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelectSlot('event1')}
                title={`${event1Summary.eventName} (${event1Summary.driversCount} Fahrer • ${event1Summary.currentSessionTitle})`}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer transition flex items-center gap-1.5 text-xs ${
                  activeSlot === 'event1'
                    ? darkMode
                      ? 'bg-amber-500/15 border-amber-500/70 text-amber-200'
                      : 'bg-amber-50 border-amber-500 text-slate-900'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px]">
                  E1
                </span>
                <span className="font-bold max-w-[95px] truncate hidden sm:inline">
                  {event1Summary.eventName}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetTrackSlot('event1');
                  }}
                  title={
                    trackSlot === 'event1'
                      ? 'Event 1 ist live auf der Bahn'
                      : 'Event 1 auf die Bahn schalten'
                  }
                  className={`px-1.5 py-0.5 rounded text-[10px] font-black flex items-center gap-1 transition ${
                    trackSlot === 'event1'
                      ? 'bg-emerald-500 text-slate-950'
                      : darkMode
                      ? 'bg-slate-800 text-slate-300 hover:bg-emerald-500/20 hover:text-emerald-300'
                      : 'bg-slate-200 text-slate-700 hover:bg-emerald-100'
                  }`}
                >
                  <Radio className="w-2.5 h-2.5" />
                  <span>{trackSlot === 'event1' ? 'Bahn' : 'Aktivieren'}</span>
                </button>
              </div>

              {/* Event 2 ODER kompakter "+ Event 2" Button */}
              {event2Enabled ? (
                <div
                  onClick={() => onSelectSlot('event2')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && onSelectSlot('event2')}
                  title={`${event2Summary.eventName} (${event2Summary.driversCount} Fahrer • ${event2Summary.currentSessionTitle})`}
                  className={`px-2.5 py-1 rounded-lg border cursor-pointer transition flex items-center gap-1.5 text-xs ${
                    activeSlot === 'event2'
                      ? darkMode
                        ? 'bg-sky-500/15 border-sky-400/70 text-sky-200'
                        : 'bg-sky-50 border-sky-500 text-slate-900'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className="px-1.5 py-0.5 rounded bg-sky-500 text-slate-950 font-black text-[10px]">
                    E2
                  </span>
                  <span className="font-bold max-w-[95px] truncate hidden sm:inline">
                    {event2Summary.eventName}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetTrackSlot('event2');
                    }}
                    title={
                      trackSlot === 'event2'
                        ? 'Event 2 ist live auf der Bahn'
                        : 'Event 2 auf die Bahn schalten'
                    }
                    className={`px-1.5 py-0.5 rounded text-[10px] font-black flex items-center gap-1 transition ${
                      trackSlot === 'event2'
                        ? 'bg-emerald-500 text-slate-950'
                        : darkMode
                        ? 'bg-slate-800 text-slate-300 hover:bg-emerald-500/20 hover:text-emerald-300'
                        : 'bg-slate-200 text-slate-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Radio className="w-2.5 h-2.5" />
                    <span>{trackSlot === 'event2' ? 'Bahn' : 'Aktivieren'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseEvent2();
                    }}
                    title="Event 2 ausblenden (Daten bleiben gespeichert)"
                    className="p-0.5 rounded opacity-60 hover:opacity-100 hover:text-rose-400 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onEnableEvent2}
                  title="Zweites Parallel-Event öffnen"
                  className={`px-2.5 py-1.5 rounded-lg border border-dashed text-[11px] font-black flex items-center gap-1 transition ${
                    darkMode
                      ? 'border-sky-500/45 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                      : 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Event 2</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Optionales Hintergrund-Banner, nur wenn das ANDERE Event live auf der Bahn ist */}
        {backgroundTrackSummary && (
          <div className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-300 font-bold">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                Im Hintergrund auf der Bahn:{' '}
                <strong className="text-white">
                  {backgroundTrackSummary.slotId === 'event1' ? 'EVENT 1' : 'EVENT 2'} –{' '}
                  {backgroundTrackSummary.eventName}
                </strong>{' '}
                ({backgroundTrackSummary.currentSessionTitle}) – KaRaS zeichnet weiter auf!
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectSlot(backgroundTrackSummary.slotId)}
              className="px-2.5 py-0.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center transition"
            >
              Zum Live-Event
              <ArrowRight className="w-3 h-3 ml-1" />
            </button>
          </div>
        )}

        {/* Kompakter Kurz-Hinweis im Einfach-Modus */}
        {uiMode === 'easy' && (
          <div
            className={`px-3 py-1.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              darkMode
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                {activeTab === 'setup' &&
                  'Schritt 1: Rennmodus wählen, Fahrer/Teams eintragen, Karts prüfen und auf „Starten & Live“ klicken.'}
                {activeTab === 'rotation' &&
                  'Schritt 2: Übersicht aller Gruppen & Karts – klicke auf einen Lauf zum Starten.'}
                {activeTab === 'live' &&
                  'Schritt 3: Rennen starten – jedem Kart kann auch live sein Fahrer zugewiesen werden.'}
                {activeTab === 'finals' &&
                  'Schritt 4: Finalläufe nach Runden fahren – Startaufstellung kommt automatisch aus dem Qualifying.'}
                {activeTab === 'print' &&
                  'Schritt 5: Ergebnisliste oder Sieger-Urkunde (nach Finale) wählen und drucken.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSetUiMode('pro')}
              className="text-[11px] font-black underline opacity-80 hover:opacity-100 shrink-0"
            >
              Profi-Modus →
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
