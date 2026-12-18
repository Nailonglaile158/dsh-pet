/**
 * 本地音乐点歌台路由：`GET /music`、`POST /music/folder`、`POST /music/pick`、`GET /music/stream`。
 * @module dsh-pet/src/host/routes/music
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { MIME, type RouteResult } from '../http.ts';
import { failResult, invalidJson, methodNotAllowed, okResult } from './result.ts';
import type { PetRouteDeps, RouteInput } from './types.ts';

const execFileAsync = promisify(execFile);

const AUDIO_EXTS = new Set(['.mp3', '.flac', '.m4a', '.wav', '.ogg', '.aac', '.opus']);
const MAX_TRACKS = 1000;
const MAX_DEPTH = 4;

export interface MusicTrack {
  id: string;
  name: string;
  ext: string;
  file: string;
}

export interface LyricLine {
  time: number;
  text: string;
}

function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const tagRe = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const row of raw.split(/\r?\n/)) {
    const matches = [...row.matchAll(tagRe)];
    if (!matches.length) continue;
    const text = row.replace(tagRe, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const msRaw = m[3] ?? '0';
      const ms = Number(msRaw.padEnd(3, '0').slice(0, 3)) / 1000;
      lines.push({ time: min * 60 + sec + ms, text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

async function fetchOnlineLrc(trackName: string, lrcPath: string, targetDurSec?: number): Promise<string | null> {
  try {
    const cleaned = trackName
      .replace(/\+/g, ' ')
      .replace(/\(feat\.[^)]*\)/gi, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const url = 'https://lrclib.net/api/search?q=' + encodeURIComponent(cleaned);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    const res = await fetch(url, {
      signal: ac.signal,
      headers: { 'user-agent': 'dsh-pet-music/1.0' },
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return null;
    const arr = (await res.json()) as Array<{ syncedLyrics?: string; duration?: number }>;
    const candidates = Array.isArray(arr)
      ? arr.filter((x) => typeof x.syncedLyrics === 'string' && x.syncedLyrics.trim())
      : [];
    if (candidates.length === 0) return null;
    let hit = candidates[0];
    if (targetDurSec && targetDurSec > 10) {
      candidates.sort(
        (a, b) =>
          Math.abs((a.duration ?? targetDurSec) - targetDurSec) - Math.abs((b.duration ?? targetDurSec) - targetDurSec),
      );
      hit = candidates[0];
    }
    if (!hit?.syncedLyrics) return null;
    try {
      writeFileSync(lrcPath, hit.syncedLyrics, 'utf8');
    } catch {
      // ignore cache write failure
    }
    return hit.syncedLyrics;
  } catch {
    return null;
  }
}

function configFileOf(deps: PetRouteDeps): string {
  return join(dirname(deps.configPaths.userFile), 'music-config.json');
}

function defaultMusicDir(): string {
  const downloadsMusic = join(homedir(), 'Downloads', 'music');
  if (existsSync(downloadsMusic)) return downloadsMusic;
  const candidate = join(homedir(), 'Music');
  return existsSync(candidate) ? candidate : homedir();
}

function loadMusicDir(deps: PetRouteDeps): string {
  try {
    const raw = readFileSync(configFileOf(deps), 'utf8');
    const parsed = JSON.parse(raw) as { dir?: unknown };
    if (typeof parsed.dir === 'string' && parsed.dir.trim() && existsSync(parsed.dir)) {
      return resolve(parsed.dir);
    }
  } catch {
    // ignore missing or corrupt config
  }
  return defaultMusicDir();
}

function saveMusicDir(deps: PetRouteDeps, dir: string): void {
  const cfgPath = configFileOf(deps);
  mkdirSync(dirname(cfgPath), { recursive: true });
  writeFileSync(cfgPath, JSON.stringify({ dir }, null, 2), 'utf8');
}

function scanTracks(rootDir: string): MusicTrack[] {
  const tracks: MusicTrack[] = [];
  if (!existsSync(rootDir)) return tracks;

  function walk(dir: string, depth: number): void {
    if (depth > MAX_DEPTH || tracks.length >= MAX_TRACKS) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (tracks.length >= MAX_TRACKS) break;
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (!AUDIO_EXTS.has(ext)) continue;
        tracks.push({
          id: Buffer.from(full, 'utf8').toString('base64url'),
          name: basename(entry.name, extname(entry.name)),
          ext: ext.slice(1).toUpperCase(),
          file: full,
        });
      }
    }
  }

  walk(rootDir, 0);
  tracks.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return tracks;
}

async function pickNativeFolder(initialDir: string): Promise<string | null> {
  if (process.platform === 'darwin') {
    const escaped = initialDir.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const script = `tell application "System Events"\nactivate\nPOSIX path of (choose folder with prompt "选择本地音乐文件夹" default location POSIX file "${escaped}")\nend tell`;
    try {
      const { stdout } = await execFileAsync('/usr/bin/osascript', ['-e', script], { timeout: 60000 });
      const picked = stdout.trim().replace(/\/+$/, '');
      return picked || null;
    } catch {
      return null;
    }
  }
  if (process.platform === 'win32') {
    const ps = `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = '选择本地音乐文件夹'; if ($d.ShowDialog() -eq 'OK') { Write-Output $d.SelectedPath }`;
    try {
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', ps], { timeout: 60000 });
      return stdout.trim() || null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function handleMusicRoutes(deps: PetRouteDeps, input: RouteInput): Promise<RouteResult | undefined> {
  const { body, method, rest, url } = input;
  if (rest !== 'music' && !rest.startsWith('music/')) return undefined;

  if (rest === 'music') {
    if (method !== 'GET') return methodNotAllowed();
    const dir = loadMusicDir(deps);
    const tracks = scanTracks(dir).map(({ id, name, ext }) => ({ id, name, ext }));
    return okResult({ ok: true, dir, tracks });
  }

  if (rest === 'music/folder') {
    if (method !== 'POST') return methodNotAllowed();
    let parsed: { dir?: unknown };
    try {
      parsed = JSON.parse(body ?? '') as { dir?: unknown };
    } catch {
      return invalidJson();
    }
    const dir = typeof parsed.dir === 'string' ? resolve(parsed.dir.trim()) : '';
    if (!dir || !existsSync(dir) || !statSync(dir).isDirectory()) {
      return failResult('bad-request', '音乐文件夹不存在或不可访问');
    }
    saveMusicDir(deps, dir);
    const tracks = scanTracks(dir).map(({ id, name, ext }) => ({ id, name, ext }));
    return okResult({ ok: true, dir, tracks });
  }

  if (rest === 'music/pick') {
    if (method !== 'POST') return methodNotAllowed();
    const curDir = loadMusicDir(deps);
    const picked = await pickNativeFolder(curDir);
    if (!picked) return okResult({ ok: false, cancelled: true, dir: curDir });
    const dir = resolve(picked);
    saveMusicDir(deps, dir);
    const tracks = scanTracks(dir).map(({ id, name, ext }) => ({ id, name, ext }));
    return okResult({ ok: true, dir, tracks });
  }

  if (rest === 'music/lyrics') {
    if (method !== 'GET') return methodNotAllowed();
    const id = url.searchParams.get('id') ?? '';
    if (!id) return failResult('bad-request', 'missing track id');
    const dir = loadMusicDir(deps);
    const tracks = scanTracks(dir);
    const hit = tracks.find((t) => t.id === id);
    if (!hit) return okResult({ ok: true, lines: [] });
    const lrcPath = join(dirname(hit.file), hit.name + '.lrc');
    let rawLrc: string | null = null;
    if (existsSync(lrcPath)) {
      try {
        rawLrc = readFileSync(lrcPath, 'utf8');
      } catch {
        rawLrc = null;
      }
    }
    if (!rawLrc) {
      const durParam = Number(url.searchParams.get('dur') ?? '0');
      rawLrc = await fetchOnlineLrc(hit.name, lrcPath, Number.isFinite(durParam) ? durParam : undefined);
    }
    const lines = rawLrc ? parseLrc(rawLrc) : [];
    return okResult({ ok: true, lines });
  }

  if (rest === 'music/stream') {
    if (method !== 'GET') return methodNotAllowed();
    const id = url.searchParams.get('id') ?? '';
    if (!id) return failResult('bad-request', 'missing track id');
    const dir = loadMusicDir(deps);
    const tracks = scanTracks(dir);
    const hit = tracks.find((t) => t.id === id);
    if (!hit || !existsSync(hit.file)) {
      return { kind: 'text', status: 404, body: 'Track not found' };
    }
    const ext = extname(hit.file).toLowerCase();
    const contentType = MIME[ext] ?? 'application/octet-stream';
    return { kind: 'file', file: hit.file, contentType };
  }

  return undefined;
}
