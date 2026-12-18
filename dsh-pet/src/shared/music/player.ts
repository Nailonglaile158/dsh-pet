/**
 * 全局单例本地音乐播放器：支持顺序/随机/单曲循环、LRC 歌词偏移微调与歌词意境情绪识别。
 * @module dsh-pet/src/shared/music/player
 */
import type { LyricLine, MusicSnapshot, MusicTrack, PlayMode, SingMood } from './types.ts';

type Listener = (snap: MusicSnapshot) => void;
type TrackChangeHook = (track: MusicTrack) => void;
type LyricHook = (text: string, track: MusicTrack | null, mood: SingMood) => void;
type PlayStateHook = (playing: boolean, mood: SingMood) => void;
type MoodHook = (mood: SingMood) => void;

export interface MusicPlayer {
  configure(baseUrl: string, onTrackChange?: TrackChangeHook): void;
  onLyric(fn: LyricHook): () => void;
  onPlayState(fn: PlayStateHook): () => void;
  onMood(fn: MoodHook): () => void;
  snapshot(): MusicSnapshot;
  subscribe(fn: Listener): () => void;
  refresh(): Promise<void>;
  pickFolder(): Promise<void>;
  setFolder(dir: string): Promise<void>;
  playTrack(id: string): void;
  togglePlay(): void;
  prev(): void;
  next(): void;
  seek(sec: number): void;
  setVolume(v: number): void;
  cycleMode(): void;
  nudgeLyricOffset(deltaSec: number): void;
}

const SAD_RE =
  /\b(cry|crying|tear|tears|lonely|alone|hurt|pain|broken|goodbye|sorry|miss|lost|gone|sad|regret|regretting|never|leave|leaving|empty|cold|dark|lie|lying|wrong|forget|forgot|fault|torturing|get away|let you go|no hope)\b|哭|泪|痛|伤|心碎|离开|再见|想念|寂寞|孤独|遗憾|后悔|难过|失去|错过|放手|忘记|背叛|讨厌|对不起/i;
const HAPPY_RE =
  /\b(happy|smile|laugh|love|sweet|sunshine|dance|kiss|joy|bright|dream|party|forever|shine|good|baby)\b|爱|笑|甜|开心|快乐|喜欢|心动|阳光|拥抱|幸福|跳舞|闪耀|美梦|浪漫|撒花/i;
const HYPE_RE =
  /\b(fire|burn|run|fly|rock|boom|crazy|wild|scream|shout|jump|beat|power|fight|free|tonight)\b|燃|冲|飞|狂|跳|炸|热血|呐喊|奔跑|自由|今夜|节拍/i;

function detectMood(text: string, fallback: SingMood = 'calm'): SingMood {
  if (!text) return fallback;
  if (SAD_RE.test(text)) return 'sad';
  if (HYPE_RE.test(text)) return 'hype';
  if (HAPPY_RE.test(text)) return 'happy';
  return fallback;
}

function detectSongBaseMood(lines: LyricLine[], title: string): SingMood {
  let sad = 0,
    happy = 0,
    hype = 0;
  for (const l of lines) {
    if (SAD_RE.test(l.text)) sad++;
    if (HAPPY_RE.test(l.text)) happy++;
    if (HYPE_RE.test(l.text)) hype++;
  }
  if (sad >= happy && sad >= hype && sad > 0) return 'sad';
  if (hype > happy && hype > sad) return 'hype';
  if (happy > 0) return 'happy';
  return detectMood(title, 'calm');
}

function createPlayer(): MusicPlayer {
  let audio: HTMLAudioElement | null = null;
  let baseUrl = '';
  let dir = '';
  let tracks: MusicTrack[] = [];
  let currentId: string | null = null;
  let playing = false;
  let currentTime = 0;
  let duration = 0;
  let volume = 0.75;
  let mode: PlayMode = 'list';
  let loading = false;
  let error = '';
  let lyrics: LyricLine[] = [];
  let lastLyricIdx = -1;
  let lyricLine = '';
  let lyricOffset = 0; // seconds (+ = show lyrics earlier)
  try {
    const savedOff = Number(typeof localStorage !== 'undefined' ? localStorage.getItem('dsh_pet_lyric_offset') : '0');
    if (Number.isFinite(savedOff)) lyricOffset = savedOff;
  } catch {
    /* ignore */
  }
  let baseMood: SingMood = 'calm';
  let singMood: SingMood = 'calm';
  let fallbackTick = 0;
  let rafId = 0;

  const listeners = new Set<Listener>();
  const lyricHooks = new Set<LyricHook>();
  const playHooks = new Set<PlayStateHook>();
  const moodHooks = new Set<MoodHook>();
  let onTrackChange: TrackChangeHook | null = null;

  const currentTrack = (): MusicTrack | null => tracks.find((t) => t.id === currentId) ?? null;

  const snapshot = (): MusicSnapshot => ({
    dir,
    tracks,
    currentId,
    playing,
    currentTime,
    duration,
    volume,
    mode,
    loading,
    error,
    lyricLine,
    lyricOffset,
    singMood,
  });

  const emit = (): void => {
    const snap = snapshot();
    for (const fn of listeners) fn(snap);
  };

  const setMood = (m: SingMood): void => {
    if (m === singMood) return;
    singMood = m;
    for (const fn of moodHooks) fn(m);
  };

  const emitLyric = (text: string): void => {
    lyricLine = text;
    const nextMood = detectMood(text, baseMood);
    setMood(nextMood);
    const tr = currentTrack();
    for (const fn of lyricHooks) fn(text, tr, singMood);
  };

  const emitPlayState = (isPlaying: boolean): void => {
    for (const fn of playHooks) fn(isPlaying, singMood);
  };

  const syncLyricAt = (t: number): void => {
    const eff = t + lyricOffset;
    if (lyrics.length > 0) {
      let idx = -1;
      for (let i = 0; i < lyrics.length; i++) {
        if (lyrics[i].time <= eff + 0.15) idx = i;
        else break;
      }
      if (idx !== -1 && idx !== lastLyricIdx) {
        lastLyricIdx = idx;
        emitLyric(lyrics[idx].text);
      }
    } else if (playing && t - fallbackTick >= 5.2) {
      fallbackTick = t;
      const tr = currentTrack();
      if (tr) emitLyric(`♪ ${tr.name.replace(/\+/g, ' ')} ~`);
    }
  };

  const stopLyricClock = (): void => {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = 0;
  };

  const startLyricClock = (): void => {
    stopLyricClock();
    if (typeof requestAnimationFrame !== 'function') return;
    const tick = (): void => {
      if (!playing || !audio) {
        rafId = 0;
        return;
      }
      syncLyricAt(audio.currentTime || 0);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  };

  const loadLyrics = async (id: string, title: string, dur: number): Promise<void> => {
    lyrics = [];
    lastLyricIdx = -1;
    lyricLine = '';
    fallbackTick = 0;
    baseMood = detectMood(title, 'calm');
    setMood(baseMood);
    if (!baseUrl) return;
    try {
      const q = 'id=' + encodeURIComponent(id) + (dur > 0 ? '&dur=' + Math.round(dur) : '');
      const res = await fetch(baseUrl + '/lyrics?' + q);
      const data = (await res.json()) as { ok?: boolean; lines?: LyricLine[] };
      if (currentId === id && data.ok && Array.isArray(data.lines)) {
        lyrics = data.lines;
        baseMood = detectSongBaseMood(lyrics, title);
        setMood(baseMood);
        if (lyrics.length > 0 && audio) {
          syncLyricAt(audio.currentTime || 0);
        }
        emit();
      }
    } catch {
      // ignore lyrics failure
    }
  };

  const playRandom = (): void => {
    if (tracks.length === 0) return;
    if (tracks.length === 1) {
      playTrack(tracks[0].id);
      return;
    }
    let idx = Math.floor(Math.random() * tracks.length);
    if (tracks[idx].id === currentId) idx = (idx + 1) % tracks.length;
    playTrack(tracks[idx].id);
  };

  const next = (): void => {
    if (tracks.length === 0) return;
    if (mode === 'shuffle' && tracks.length > 1) {
      playRandom();
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentId);
    const nextIdx = idx < 0 || idx >= tracks.length - 1 ? 0 : idx + 1;
    playTrack(tracks[nextIdx].id);
  };

  const handleEnded = (): void => {
    if (mode === 'single' && currentId) {
      playTrack(currentId);
      return;
    }
    next();
  };

  const ensureAudio = (): HTMLAudioElement | null => {
    if (typeof Audio === 'undefined') return null;
    if (audio) return audio;
    const a = new Audio();
    a.preload = 'metadata';
    a.volume = volume;
    a.addEventListener('timeupdate', () => {
      currentTime = a.currentTime || 0;
      duration = Number.isFinite(a.duration) ? a.duration : 0;
      syncLyricAt(currentTime);
      emit();
    });
    a.addEventListener('loadedmetadata', () => {
      duration = Number.isFinite(a.duration) ? a.duration : 0;
      const tr = currentTrack();
      if (tr && lyrics.length === 0 && duration > 10) {
        void loadLyrics(tr.id, tr.name, duration);
      }
      emit();
    });
    a.addEventListener('play', () => {
      playing = true;
      startLyricClock();
      emitPlayState(true);
      emit();
    });
    a.addEventListener('pause', () => {
      playing = false;
      stopLyricClock();
      emitPlayState(false);
      emit();
    });
    a.addEventListener('ended', handleEnded);
    a.addEventListener('error', () => {
      playing = false;
      stopLyricClock();
      error = '音频解码失败或文件已移动';
      emitPlayState(false);
      emit();
    });
    audio = a;
    return a;
  };

  function playTrack(id: string): void {
    const track = tracks.find((t) => t.id === id);
    if (!track || !baseUrl) return;
    const a = ensureAudio();
    if (!a) return;
    error = '';
    currentId = track.id;
    currentTime = 0;
    duration = 0;
    void loadLyrics(track.id, track.name, 0);
    a.src = baseUrl + '/stream?id=' + encodeURIComponent(track.id);
    void a.play().catch(() => {
      playing = false;
      error = '无法自动播放，请再点一次 ▶';
      emitPlayState(false);
      emit();
    });
    onTrackChange?.(track);
    emit();
  }

  return {
    configure(url: string, hook?: TrackChangeHook): void {
      baseUrl = url.replace(/\/+$/, '');
      if (hook) onTrackChange = hook;
    },
    onLyric(fn: LyricHook): () => void {
      lyricHooks.add(fn);
      return () => lyricHooks.delete(fn);
    },
    onPlayState(fn: PlayStateHook): () => void {
      playHooks.add(fn);
      return () => playHooks.delete(fn);
    },
    onMood(fn: MoodHook): () => void {
      moodHooks.add(fn);
      return () => moodHooks.delete(fn);
    },
    snapshot,
    subscribe(fn: Listener): () => void {
      listeners.add(fn);
      fn(snapshot());
      return () => listeners.delete(fn);
    },
    async refresh(): Promise<void> {
      if (!baseUrl) return;
      loading = true;
      error = '';
      emit();
      try {
        const res = await fetch(baseUrl);
        const data = (await res.json()) as { ok?: boolean; dir?: string; tracks?: MusicTrack[]; reason?: string };
        if (!data.ok) {
          error = data.reason || '读取音乐目录失败';
        } else {
          dir = data.dir || '';
          tracks = Array.isArray(data.tracks) ? data.tracks : [];
        }
      } catch {
        error = '连接点歌服务失败';
      } finally {
        loading = false;
        emit();
      }
    },
    async pickFolder(): Promise<void> {
      if (!baseUrl) return;
      loading = true;
      error = '';
      emit();
      try {
        const res = await fetch(baseUrl + '/pick', { method: 'POST' });
        const data = (await res.json()) as { ok?: boolean; dir?: string; tracks?: MusicTrack[] };
        if (data.ok && Array.isArray(data.tracks)) {
          dir = data.dir || '';
          tracks = data.tracks;
        }
      } catch {
        error = '打开文件夹选择器失败';
      } finally {
        loading = false;
        emit();
      }
    },
    async setFolder(newDir: string): Promise<void> {
      if (!baseUrl) return;
      loading = true;
      error = '';
      emit();
      try {
        const res = await fetch(baseUrl + '/folder', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ dir: newDir }),
        });
        const data = (await res.json()) as { ok?: boolean; dir?: string; tracks?: MusicTrack[]; reason?: string };
        if (data.ok && Array.isArray(data.tracks)) {
          dir = data.dir || '';
          tracks = data.tracks;
        } else {
          error = data.reason || '目录无效';
        }
      } catch {
        error = '设置音乐目录失败';
      } finally {
        loading = false;
        emit();
      }
    },
    playTrack,
    togglePlay(): void {
      const a = ensureAudio();
      if (!a) return;
      if (!currentId) {
        if (tracks.length > 0) playTrack(tracks[0].id);
        return;
      }
      if (a.paused) void a.play().catch(() => {});
      else a.pause();
    },
    prev(): void {
      if (tracks.length === 0) return;
      if (mode === 'shuffle' && tracks.length > 1) {
        playRandom();
        return;
      }
      const idx = tracks.findIndex((t) => t.id === currentId);
      const nextIdx = idx <= 0 ? tracks.length - 1 : idx - 1;
      playTrack(tracks[nextIdx].id);
    },
    next,
    seek(sec: number): void {
      if (!audio || !Number.isFinite(sec)) return;
      audio.currentTime = Math.max(0, Math.min(duration || sec, sec));
      lastLyricIdx = -1;
      fallbackTick = audio.currentTime;
      syncLyricAt(audio.currentTime);
    },
    setVolume(v: number): void {
      volume = Math.max(0, Math.min(1, v));
      if (audio) audio.volume = volume;
      emit();
    },
    cycleMode(): void {
      const order: PlayMode[] = ['list', 'shuffle', 'single'];
      const i = order.indexOf(mode);
      mode = order[(i + 1) % order.length];
      emit();
    },
    nudgeLyricOffset(deltaSec: number): void {
      lyricOffset = Math.round((lyricOffset + deltaSec) * 10) / 10;
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem('dsh_pet_lyric_offset', String(lyricOffset));
      } catch {
        /* ignore */
      }
      lastLyricIdx = -1;
      if (audio) syncLyricAt(audio.currentTime || 0);
      emit();
    },
  };
}

let singleton: MusicPlayer | null = null;

export function getMusicPlayer(): MusicPlayer {
  if (!singleton) singleton = createPlayer();
  return singleton;
}
