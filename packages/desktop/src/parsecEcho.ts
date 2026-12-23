import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * A Parsec host streams the computer's whole audio mix to its guests, so a guest
 * who is also in a Lume call hears their own voice coming back. Parsec can leave
 * exactly one application out of that mix and defaults to Discord. The key below
 * is Parsec's own "Echo Selection" setting; its UI only lists a few known apps.
 */
const KEY = 'echo_app_selection';
const LUME = 'lume.exe';

export interface ParsecEchoStatus {
  installed: boolean;
  running: boolean;
  excludesLume: boolean;
}
export type ParsecEchoResult = 'ok' | 'running' | 'unavailable';

type ParsecSettings = Record<string, unknown>;

/** Parsec stores `[comment, { setting: { value } }]`. Returns null for any other shape. */
function parse(text: string): { document: unknown[]; settings: ParsecSettings } | null {
  try {
    const document: unknown = JSON.parse(text);
    if (!Array.isArray(document)) return null;
    const settings: unknown = document.find(item => typeof item === 'object' && item !== null && !Array.isArray(item));
    return settings ? { document, settings: settings as ParsecSettings } : null;
  } catch {
    return null;
  }
}

export function parsecExcludesLume(text: string): boolean {
  const entry = parse(text)?.settings[KEY];
  const value = typeof entry === 'object' && entry !== null ? (entry as { value?: unknown }).value : undefined;
  return typeof value === 'string' && value.toLowerCase() === LUME;
}

export function withLumeExcluded(text: string): string | null {
  const parsed = parse(text);
  if (!parsed) return null;
  parsed.settings[KEY] = { value: LUME };
  return `${JSON.stringify(parsed.document, null, '\t')}\n`;
}

function configPath(): string | null {
  return process.platform === 'win32' && process.env.APPDATA ? path.join(process.env.APPDATA, 'Parsec', 'config.json') : null;
}

async function readConfig(): Promise<{ file: string; text: string } | null> {
  const file = configPath();
  if (!file) return null;
  try { return { file, text: await fs.promises.readFile(file, 'utf8') }; }
  catch { return null; }
}

function isParsecRunning(): Promise<boolean> {
  return new Promise(resolve => {
    execFile('tasklist.exe', ['/FI', 'IMAGENAME eq parsecd.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 },
      // An unreadable process list must not lead to editing a file Parsec has open.
      (error, stdout) => resolve(error ? true : /parsecd\.exe/i.test(stdout)));
  });
}

export async function getParsecEchoStatus(): Promise<ParsecEchoStatus> {
  const config = await readConfig();
  if (!config || !parse(config.text)) return { installed: false, running: false, excludesLume: false };
  return { installed: true, running: await isParsecRunning(), excludesLume: parsecExcludesLume(config.text) };
}

/** Only while Parsec is closed: it keeps settings in memory and may write them back. */
export async function excludeLumeFromParsec(): Promise<ParsecEchoResult> {
  if (!configPath()) return 'unavailable';
  if (await isParsecRunning()) return 'running';
  const config = await readConfig();
  const updated = config && withLumeExcluded(config.text);
  if (!config || !updated) return 'unavailable';
  const temporary = `${config.file}.lume-tmp`;
  try {
    await fs.promises.writeFile(`${config.file}.lume-backup`, config.text, 'utf8');
    await fs.promises.writeFile(temporary, updated, 'utf8');
    await fs.promises.rename(temporary, config.file);
    return 'ok';
  } catch (error) {
    console.warn('[Parsec] Could not update echo setting:', error);
    await fs.promises.rm(temporary, { force: true }).catch(() => {});
    return 'unavailable';
  }
}
