// src/app/api/karas-control/route.ts
// Copyright (c) 2026 Hans Richter. Alle Rechte vorbehalten.
// Fernausloesung von KaRaS-Rennstart und Rennstopp:
// - Windows: Direktes Win32 PostMessage(hMain, 0x03B5, 1/2, 0) OHNE Bestaetigungs-Popup!
// - Linux (Wine): xdotool oeffnet bei Bedarf F12, sendet F5/F6 und bestaetigt
//                 gezielt das erschienene Dialogfenster "F-Taste" automatisch.
// KEIN Eingriff in COM1, Wine-Dateien oder Ampel-Relais!

import { NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import os from 'os';
import path from 'path';

export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);

function getX11Env(): NodeJS.ProcessEnv {
  const home = os.homedir() || '/home/kart';
  return {
    ...process.env,
    DISPLAY: process.env.DISPLAY || ':0',
    XAUTHORITY: process.env.XAUTHORITY || path.join(home, '.Xauthority'),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// WINDOWS: Direkter Win32-Fernstarter (0x03B5) ohne "F-Taste"-Bestaetigung
// ============================================================================
async function runWindowsKarasControl(
  action: 'status' | 'start' | 'stop' | 'open_starter'
): Promise<{
  ok: boolean;
  karasWindowFound: boolean;
  starterWindowOpen: boolean;
  message: string;
}> {
  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class KarasWin32 {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

    public static IntPtr FindMainWindow() {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            var sb = new StringBuilder(256);
            GetWindowText(hWnd, sb, sb.Capacity);
            string title = sb.ToString();
            if (title.StartsWith("KaRaS.System", StringComparison.OrdinalIgnoreCase) ||
                title.Equals("KaRaS", StringComparison.OrdinalIgnoreCase) ||
                title.StartsWith("KaRaS ", StringComparison.OrdinalIgnoreCase)) {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static IntPtr FindByTitleContains(string needle) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            var sb = new StringBuilder(256);
            GetWindowText(hWnd, sb, sb.Capacity);
            if (sb.ToString().IndexOf(needle, StringComparison.OrdinalIgnoreCase) >= 0) {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }
}
"@

$hMain = [KarasWin32]::FindMainWindow()
$hStarter = [KarasWin32]::FindByTitleContains("Rennen Starter")
$hasMain = ($hMain -ne [IntPtr]::Zero)
$hasStarter = ($hStarter -ne [IntPtr]::Zero)
$act = "${action}"

if ($act -eq "status") {
    Write-Output ("STATUS|" + $hasMain + "|" + $hasStarter)
    exit 0
}

if (-not $hasMain) {
    Write-Output "ERR|Kein offenes KaRaS-Fenster gefunden."
    exit 0
}

if ($act -eq "open_starter") {
    [void][KarasWin32]::PostMessage($hMain, 0x0111, [IntPtr]0x65, [IntPtr]::Zero)
    Write-Output "OK|Starterfenster (F12) in KaRaS geoeffnet."
    exit 0
}

if ($act -eq "start") {
    if (-not $hasStarter) {
        [void][KarasWin32]::PostMessage($hMain, 0x0111, [IntPtr]0x65, [IntPtr]::Zero)
        Start-Sleep -Milliseconds 350
    }
    [void][KarasWin32]::PostMessage($hMain, 0x03B5, [IntPtr]1, [IntPtr]::Zero)
    Write-Output "OK|KaRaS Rennstart direkt (ohne Bestaetigungsdialog) ausgeloest."
    exit 0
}

if ($act -eq "stop") {
    [void][KarasWin32]::PostMessage($hMain, 0x03B5, [IntPtr]2, [IntPtr]::Zero)
    Write-Output "OK|KaRaS Rennstopp direkt (ohne Bestaetigungsdialog) ausgeloest."
    exit 0
}
`;

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout: 6000 }
  );

  const line = stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .pop() || '';

  if (line.startsWith('STATUS|')) {
    const [, mainStr, starterStr] = line.split('|');
    const karasWindowFound = mainStr?.toLowerCase() === 'true';
    const starterWindowOpen = starterStr?.toLowerCase() === 'true';
    return {
      ok: true,
      karasWindowFound,
      starterWindowOpen,
      message: karasWindowFound
        ? 'KaRaS unter Windows bereit (Direkt-Fernstart ohne Popup).'
        : 'Kein offenes KaRaS-Fenster gefunden.',
    };
  }

  if (line.startsWith('OK|')) {
    return {
      ok: true,
      karasWindowFound: true,
      starterWindowOpen: true,
      message: line.slice(3),
    };
  }

  return {
    ok: false,
    karasWindowFound: false,
    starterWindowOpen: false,
    message: line.startsWith('ERR|') ? line.slice(4) : `Unbekannte Antwort: ${line}`,
  };
}

// ============================================================================
// LINUX (WINE): xdotool mit gezielter Erkennung & Bestaetigung von "F-Taste"
// ============================================================================
async function runXdotool(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('xdotool', args, {
    env: getX11Env(),
    timeout: 4000,
  });
  return stdout.trim();
}

async function hasXdotool(): Promise<boolean> {
  try {
    await execFileAsync('which', ['xdotool'], { timeout: 2000 });
    return true;
  } catch {
    return false;
  }
}

async function findWindowIds(pattern: string, byClass = false): Promise<string[]> {
  try {
    const flag = byClass ? '--class' : '--name';
    const out = await runXdotool(['search', flag, pattern]);
    return out
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function findKarasMainWindow(): Promise<string | null> {
  const bySystem = await findWindowIds('^KaRaS\\.System');
  if (bySystem.length > 0) return bySystem[0];
  const byTitle = await findWindowIds('KaRaS');
  if (byTitle.length > 0) return byTitle[0];
  const byClass = await findWindowIds('karas.exe', true);
  if (byClass.length > 0) return byClass[0];
  return null;
}

async function waitForWindow(pattern: string, timeoutMs: number): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ids = await findWindowIds(pattern);
    if (ids.length > 0) return ids[ids.length - 1];
    await sleep(80);
  }
  return null;
}

async function confirmFTasteDialog(): Promise<boolean> {
  const dlgId = await waitForWindow('^F-Taste$', 2200);
  if (!dlgId) return false;

  await runXdotool(['windowactivate', '--sync', dlgId]);
  await sleep(100);
  await runXdotool(['key', '--clearmodifiers', '--window', dlgId, 'Return']);
  await sleep(220);

  // Pruefen, ob Dialog wirklich geschlossen wurde — sonst Alt+j / space als Fallback
  const stillThere = await findWindowIds('^F-Taste$');
  if (stillThere.includes(dlgId)) {
    await runXdotool(['windowactivate', '--sync', dlgId]);
    await sleep(80);
    await runXdotool(['key', '--clearmodifiers', 'space']);
    await sleep(200);
  }

  const afterCheck = await findWindowIds('^F-Taste$');
  return !afterCheck.includes(dlgId);
}

export async function GET() {
  if (process.platform === 'win32') {
    try {
      const st = await runWindowsKarasControl('status');
      return NextResponse.json({
        ok: st.ok,
        supported: true,
        platform: process.platform,
        xdotoolInstalled: false,
        karasWindowFound: st.karasWindowFound,
        starterWindowOpen: st.starterWindowOpen,
        message: st.message,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fehler';
      return NextResponse.json({
        ok: false,
        supported: true,
        platform: process.platform,
        xdotoolInstalled: false,
        karasWindowFound: false,
        starterWindowOpen: false,
        message: `Windows-Pruefung fehlgeschlagen: ${msg}`,
      });
    }
  }

  if (process.platform !== 'linux') {
    return NextResponse.json({
      ok: true,
      supported: false,
      platform: process.platform,
      xdotoolInstalled: false,
      karasWindowFound: false,
      starterWindowOpen: false,
      message: 'KaRaS-Fernstart wird nur unter Linux und Windows unterstuetzt.',
    });
  }

  const installed = await hasXdotool();
  if (!installed) {
    return NextResponse.json({
      ok: true,
      supported: true,
      platform: process.platform,
      xdotoolInstalled: false,
      karasWindowFound: false,
      starterWindowOpen: false,
      message: 'xdotool nicht installiert (sudo apt install -y xdotool).',
    });
  }

  const karasWin = await findKarasMainWindow();
  const starterWins = await findWindowIds('Rennen Starter');

  return NextResponse.json({
    ok: true,
    supported: true,
    platform: process.platform,
    xdotoolInstalled: true,
    karasWindowFound: Boolean(karasWin),
    starterWindowOpen: starterWins.length > 0,
    message: karasWin
      ? starterWins.length > 0
        ? 'KaRaS & Starterfenster bereit (F5/F6 + Auto-Bestaetigung).'
        : 'KaRaS erkannt (Starterfenster wird bei Start per F12 geoeffnet).'
      : 'Kein offenes KaRaS-Fenster gefunden.',
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'start' | 'stop' | 'open_starter';
    };
    const action = body?.action;

    if (action !== 'start' && action !== 'stop' && action !== 'open_starter') {
      return NextResponse.json(
        { ok: false, message: 'Ungueltige Aktion (erwartet: start, stop, open_starter).' },
        { status: 400 }
      );
    }

    // WINDOWS: Direkte Win32-Nachricht 0x03B5 (kein "F-Taste"-Dialog!)
    if (process.platform === 'win32') {
      const res = await runWindowsKarasControl(action);
      return NextResponse.json(
        { ok: res.ok, action, message: res.message },
        { status: res.ok ? 200 : 404 }
      );
    }

    if (process.platform !== 'linux') {
      return NextResponse.json({
        ok: false,
        skipped: true,
        message: 'KaRaS-Fernsteuerung wird nur unter Linux und Windows unterstuetzt.',
      });
    }

    const installed = await hasXdotool();
    if (!installed) {
      return NextResponse.json(
        {
          ok: false,
          message: 'xdotool fehlt. Im Terminal installieren: sudo apt install -y xdotool',
        },
        { status: 503 }
      );
    }

    const karasWin = await findKarasMainWindow();
    if (!karasWin) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Kein offenes KaRaS-Fenster gefunden. Bitte karas.exe zuerst starten.',
        },
        { status: 404 }
      );
    }

    if (action === 'open_starter') {
      await runXdotool(['windowactivate', '--sync', karasWin]);
      await sleep(120);
      await runXdotool(['key', '--clearmodifiers', 'F12']);
      return NextResponse.json({
        ok: true,
        action,
        message: 'Starterfenster (F12) in KaRaS geoeffnet.',
      });
    }

    if (action === 'start') {
      const starterWins = await findWindowIds('Rennen Starter');
      await runXdotool(['windowactivate', '--sync', karasWin]);
      await sleep(140);

      if (starterWins.length === 0) {
        await runXdotool(['key', '--clearmodifiers', 'F12']);
        await waitForWindow('Rennen Starter', 1200);
        await runXdotool(['windowactivate', '--sync', karasWin]);
        await sleep(140);
      }

      await runXdotool(['key', '--clearmodifiers', 'F5']);
      const confirmed = await confirmFTasteDialog();

      return NextResponse.json({
        ok: true,
        action,
        confirmed,
        message: confirmed
          ? 'KaRaS Rennstart (F5) gesendet & Dialog automatisch bestaetigt.'
          : 'KaRaS F5 gesendet (kein F-Taste-Dialog erkannt oder bereits gestartet).',
      });
    }

    // action === 'stop'
    await runXdotool(['windowactivate', '--sync', karasWin]);
    await sleep(140);
    await runXdotool(['key', '--clearmodifiers', 'F6']);
    const confirmed = await confirmFTasteDialog();

    return NextResponse.json({
      ok: true,
      action,
      confirmed,
      message: confirmed
        ? 'KaRaS Rennstopp (F6) gesendet & Dialog automatisch bestaetigt.'
        : 'KaRaS F6 gesendet (kein F-Taste-Dialog erkannt oder Rennen schon beendet).',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unbekannter Fehler';
    return NextResponse.json(
      { ok: false, message: `KaRaS-Steuerung fehlgeschlagen: ${msg}` },
      { status: 500 }
    );
  }
}
