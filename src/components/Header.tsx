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
  Layers,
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
    ? 'bg-[#0D1117]/95 border-slate-800 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';

  const toolBtnBg = darkMode
    ? 'bg-[#161B22] border-slate-700/80 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
    : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200';

  const backgroundTrackSummary =
    trackSlot !== activeSlot
      ? trackSlot === 'event1'
        ? event1Summary
        : event2Summary
      : null;

  return (
    <header
      className={`sticky top-0 z-40 backdrop-blur-md border-b px-3 sm:px-6 py-2.5 transition-colors print:hidden shadow-md ${headerBg}`}
    >
      <div className="max-w-[1480px] mx-auto space-y-2.5">
        {/* Zeile 1: Logo + Titel + Kompakte Werkzeugleiste */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center space-x-3 min-w-0">
            <div
              onClick={() => onOpenHelpModal(false)}
              className="cursor-pointer shrink-0 flex items-center justify-center hover:opacity-90 transition"
              title="HR-RaceMaster Logo (Klicken für Hilfe & Logo-Einstellungen)"
            >
              <img
                src={activeLogoSrc}
                alt="HR-RaceMaster Logo"
                className="h-10 sm:h-11 w-auto max-w-[200px] object-contain block"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                    isEvent2
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  v2.7 • {isEvent2 ? 'EVENT 2' : 'EVENT 1'}
                </span>
                <span className="text-xs font-semibold opacity-70">
                  {activeKartsCount} Karts • Max. {maxTrackKarts}/Grp.
                </span>
                <span
                  className={`hidden sm:inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                    bridgeOnline
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-500/10 text-slate-400 border-slate-500/25'
                  }`}
                >
                  <Radio className="w-3 h-3 mr-1" />
                  KaRaS {bridgeOnline ? 'Online' : 'Offline'}
                </span>
                {lastAutoSaveTime && (
                  <span className="hidden lg:inline-flex items-center text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-500/10 text-slate-400 border border-slate-700/40">
                    Auto-Save {lastAutoSaveTime}
                  </span>
                )}
              </div>
              <h1 className="text-base sm:text-lg font-black tracking-tight truncate">
                {eventName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Einsteigerfreundlicher Einfach / Profi Umschalter */}
            <div
              className={`inline-flex items-center p-0.5 rounded-xl border text-xs ${
                darkMode
                  ? 'bg-[#161B22] border-slate-700'
                  : 'bg-slate-100 border-slate-300'
              }`}
              title="Einfach-Modus für schnelle, geführte Bedienung oder Profi-Modus für alle Werkzeuge"
            >
              <button
                type="button"
                onClick={() => onSetUiMode('easy')}
                className={`px-2.5 py-1.5 rounded-lg font-black flex items-center gap-1 transition ${
                  uiMode === 'easy'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Einfach</span>
              </button>
              <button
                type="button"
                onClick={() => onSetUiMode('pro')}
                className={`px-2.5 py-1.5 rounded-lg font-black transition ${
                  uiMode === 'pro'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                Profi
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenBackupModal}
              title="Backup & JSON-Export für beide Events"
              className="flex items-center px-3 py-2 rounded-xl text-xs font-bold border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500 hover:text-slate-950 transition active:scale-95"
            >
              <Save className="w-3.5 h-3.5 mr-1.5 shrink-0" />
              <span>Backup</span>
            </button>

            <button
              type="button"
              onClick={onOpenTransponderInspector}
              title="Erfasste Transponder-IDs & exakte karts.dat Kartnamen prüfen"
              className="flex items-center px-3 py-2 rounded-xl text-xs font-black border border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition active:scale-95"
            >
              <Cpu className="w-3.5 h-3.5 mr-1.5 shrink-0" />
              <span>IDs ({detectedTranspondersCount})</span>
            </button>

            <a
              href="/tv"
              target="_blank"
              rel="noreferrer"
              title="Moderne Zuschauer-Anzeige / Live-Monitor in eigenem Fenster öffnen"
              className="flex items-center px-3 py-2 rounded-xl text-xs font-black border border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-300 hover:bg-fuchsia-500 hover:text-slate-950 transition active:scale-95"
            >
              <Tv className="w-3.5 h-3.5 mr-1.5 shrink-0" />
              <span>Zuschauer-TV</span>
            </a>

            <a
              href="/box"
              target="_blank"
              rel="noreferrer"
              title="Fahreranzeige / Box-Monitor in eigenem Fenster öffnen (zeigt jede Überfahrt riesengroß)"
              className="flex items-center px-3 py-2 rounded-xl text-xs font-black border border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500 hover:text-slate-950 transition active:scale-95"
            >
              <Gauge className="w-3.5 h-3.5 mr-1.5 shrink-0" />
              <span>Box-Monitor</span>
            </a>

            <button
              type="button"
              onClick={onOpenQrModal}
              title="Smartphone Check-In QR-Code für aktuelles Event"
              className={`flex items-center px-3 py-2 rounded-xl text-xs font-black shadow transition active:scale-95 ${
                isEvent2
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 mr-1.5 shrink-0" />
              <span>Check-In QR</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenHelpModal(true)}
              title="Update prüfen / Offline-ZIP installieren"
              className={`flex items-center px-2.5 py-2 rounded-xl text-xs font-bold border transition active:scale-95 ${toolBtnBg}`}
            >
              <RefreshCw className="w-3.5 h-3.5 sm:mr-1.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">Update</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenHelpModal(false)}
              title="Hilfe & Logo"
              className={`flex items-center px-2.5 py-2 rounded-xl text-xs font-bold border transition active:scale-95 ${toolBtnBg}`}
            >
              <HelpCircle className="w-3.5 h-3.5 sm:mr-1 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Hilfe</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              title="Hell / Dunkel umschalten"
              className={`p-2 rounded-xl border transition active:scale-95 ${toolBtnBg}`}
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Zeile 2: Dual-Event Umschalter (im Profi-Modus oder wenn Event 2 aktiv ist) */}
        {(uiMode === 'pro' || event2Enabled) && (
        <div
          className={`p-1.5 rounded-2xl border flex flex-wrap items-center gap-2 ${
            darkMode
              ? 'bg-[#161B22] border-slate-800'
              : 'bg-slate-100 border-slate-200'
          }`}
        >
          {/* Event 1 Slot */}
          <div
            onClick={() => onSelectSlot('event1')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectSlot('event1')}
            className={`flex-1 min-w-[210px] px-3 py-2 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 ${
              activeSlot === 'event1'
                ? darkMode
                  ? 'bg-amber-500/15 border-amber-500 text-amber-200 shadow-sm'
                  : 'bg-amber-50 border-amber-500 text-slate-900 shadow-sm'
                : darkMode
                ? 'bg-[#0D1117]/60 border-slate-800 text-slate-400 hover:border-slate-600'
                : 'bg-white/70 border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-black text-[11px] shrink-0">
                EVENT 1
              </span>
              <div className="min-w-0">
                <div className="font-black text-xs sm:text-sm truncate">
                  {event1Summary.eventName}
                </div>
                <div className="text-[11px] opacity-75 truncate">
                  {event1Summary.driversCount} Fahrer • {event1Summary.currentSessionTitle}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSetTrackSlot('event1');
              }}
              title="Event 1 mit KaRaS (Bahn) verbinden"
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black border shrink-0 flex items-center transition ${
                trackSlot === 'event1'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                  : darkMode
                  ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-emerald-500'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:border-emerald-500'
              }`}
            >
              <Radio className="w-3 h-3 mr-1" />
              {trackSlot === 'event1' ? 'Auf der Bahn' : 'Auf Bahn legen'}
            </button>
          </div>

          {/* Event 2 Slot ODER "+ 2. Event starten" */}
          {event2Enabled ? (
            <div
              onClick={() => onSelectSlot('event2')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelectSlot('event2')}
              className={`flex-1 min-w-[210px] px-3 py-2 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 ${
                activeSlot === 'event2'
                  ? darkMode
                    ? 'bg-sky-500/15 border-sky-400 text-sky-200 shadow-sm'
                    : 'bg-sky-50 border-sky-500 text-slate-900 shadow-sm'
                  : darkMode
                  ? 'bg-[#0D1117]/60 border-slate-800 text-slate-400 hover:border-slate-600'
                  : 'bg-white/70 border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <span className="px-2 py-0.5 rounded-md bg-sky-500 text-slate-950 font-black text-[11px] shrink-0">
                  EVENT 2
                </span>
                <div className="min-w-0">
                  <div className="font-black text-xs sm:text-sm truncate">
                    {event2Summary.eventName}
                  </div>
                  <div className="text-[11px] opacity-75 truncate">
                    {event2Summary.driversCount} Fahrer • {event2Summary.currentSessionTitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetTrackSlot('event2');
                  }}
                  title="Event 2 mit KaRaS (Bahn) verbinden"
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black border flex items-center transition ${
                    trackSlot === 'event2'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                      : darkMode
                      ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-emerald-500'
                      : 'bg-slate-100 border-slate-300 text-slate-700 hover:border-emerald-500'
                  }`}
                >
                  <Radio className="w-3 h-3 mr-1" />
                  {trackSlot === 'event2' ? 'Auf der Bahn' : 'Auf Bahn legen'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseEvent2();
                  }}
                  title="Event 2 ausblenden (Daten bleiben im Speicher)"
                  className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-400 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onEnableEvent2}
              className={`px-4 py-2.5 rounded-xl border border-dashed text-xs font-black flex items-center justify-center transition shrink-0 ${
                darkMode
                  ? 'border-sky-500/50 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                  : 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
              }`}
            >
              <Plus className="w-4 h-4 mr-1.5" />
              <Layers className="w-3.5 h-3.5 mr-1.5" />
              <span>2. Event parallel öffnen</span>
            </button>
          )}
        </div>
        )}

        {/* Optionales Hintergrund-Banner, wenn das ANDERE Event gerade live auf der Bahn ist */}
        {backgroundTrackSummary && (
          <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center space-x-2 text-emerald-300 font-bold">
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
              className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center transition"
            >
              Zurück zum Live-Event
              <ArrowRight className="w-3 h-3 ml-1" />
            </button>
          </div>
        )}

        {/* Zeile 3: 5-Schritte Touch-Navigation */}
        <nav className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const activeClasses = isEvent2
              ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-lg ring-2 ring-sky-500/25'
              : 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg ring-2 ring-amber-500/25';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-center sm:justify-start px-2.5 sm:px-3.5 py-2.5 rounded-xl font-black text-xs sm:text-sm border transition-all active:scale-[0.98] ${
                  isActive
                    ? activeClasses
                    : darkMode
                    ? 'bg-[#161B22] border-slate-800 text-slate-300 hover:bg-slate-800/80 hover:border-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span
                  className={`hidden md:inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-black mr-2 shrink-0 ${
                    isActive
                      ? 'bg-black/20 text-slate-950'
                      : isEvent2
                      ? 'bg-sky-500/15 text-sky-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {item.step}
                </span>
                <Icon className="w-4 h-4 mr-1.5 shrink-0" />
                <span className="hidden lg:inline truncate">{item.label}</span>
                <span className="lg:hidden truncate">
                  {item.step}. {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Geführter Kurz-Hinweis im Einfach-Modus */}
        {uiMode === 'easy' && (
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              darkMode
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {activeTab === 'setup' &&
                  'Schritt 1: Rennmodus wählen (GP, KartRolling oder Team-Rennen), Fahrer/Teams eintragen, Karts prüfen und auf „Starten & Live“ klicken.'}
                {activeTab === 'rotation' &&
                  'Schritt 2: Übersicht aller Gruppen & Karts – klicke auf einen Lauf zum Starten oder ändere Namen & Karts direkt in der Tabelle.'}
                {activeTab === 'live' &&
                  'Schritt 3: Rennen in KaRaS (oder hier per „Starten“) starten – Namen lassen sich per Stift jederzeit ändern, bei Team-Rennen einfach „+ Wechsel“ klicken.'}
                {activeTab === 'finals' &&
                  'Schritt 4: Finalläufe nach Runden fahren – Startaufstellung wird automatisch aus der Quali übernommen.'}
                {activeTab === 'print' &&
                  'Schritt 5: Gewünschte Liste oder Sieger-Urkunde auswählen und auf „A4 Drucken / PDF“ klicken.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSetUiMode('pro')}
              className="text-[11px] font-black underline opacity-80 hover:opacity-100 shrink-0"
            >
              Alle Profi-Optionen zeigen →
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
