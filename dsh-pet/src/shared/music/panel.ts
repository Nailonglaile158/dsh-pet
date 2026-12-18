/**
 * 本地音乐点歌台面板 UI：搜索、选文件夹、播放控制、歌单点播。
 * @module dsh-pet/src/shared/music/panel
 */
import { getMusicPlayer } from './player.ts';
import { ensureMusicCss } from './styles.ts';
import type { MusicSnapshot, MusicTrack } from './types.ts';

export interface MusicPanelOptions {
  baseUrl?: string;
  onClose: () => void;
  keepOpenOn?: (target: EventTarget | null) => boolean;
  onPlayTrack?: (track: MusicTrack) => void;
}

export interface MusicPanelHandle {
  el: HTMLElement;
  dispose: () => void;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

const MODE_ICON = { list: '🔁', shuffle: '🔀', single: '🔂' } as const;
const MODE_TITLE = { list: '列表循环', shuffle: '随机播放', single: '单曲循环' } as const;

export function createMusicPanel(options: MusicPanelOptions): MusicPanelHandle {
  ensureMusicCss();
  const player = getMusicPlayer();
  player.configure(options.baseUrl ?? '/dsh-pet-7340/music', options.onPlayTrack);

  const root = document.createElement('div');
  root.className = 'dsh-pet-music';
  root.setAttribute('aria-label', '点歌台');

  // Header
  const head = document.createElement('div');
  head.className = 'dsh-pet-music-head';
  const title = document.createElement('span');
  title.className = 'dsh-pet-music-title';
  title.textContent = '🎵 点歌台';
  const actions = document.createElement('div');
  actions.className = 'dsh-pet-music-actions';
  const pickBtn = document.createElement('button');
  pickBtn.className = 'dsh-pet-music-iconbtn';
  pickBtn.type = 'button';
  pickBtn.textContent = '📁 选文件夹';
  pickBtn.title = '选择本地音乐文件夹';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'dsh-pet-music-iconbtn';
  closeBtn.type = 'button';
  closeBtn.textContent = '✕';
  closeBtn.title = '收起面板（音乐继续播放）';
  actions.append(pickBtn, closeBtn);
  head.append(title, actions);

  // Now playing + controls
  const nowBox = document.createElement('div');
  nowBox.className = 'dsh-pet-music-now';
  const songTitle = document.createElement('div');
  songTitle.className = 'dsh-pet-music-song';
  songTitle.textContent = '未在播放';

  const ctrl = document.createElement('div');
  ctrl.className = 'dsh-pet-music-ctrl';
  const btns = document.createElement('div');
  btns.className = 'dsh-pet-music-btns';
  const prevBtn = document.createElement('button');
  prevBtn.className = 'dsh-pet-music-cbtn';
  prevBtn.type = 'button';
  prevBtn.textContent = '⏮';
  prevBtn.title = '上一首';
  const playBtn = document.createElement('button');
  playBtn.className = 'dsh-pet-music-cbtn primary';
  playBtn.type = 'button';
  playBtn.textContent = '▶';
  const nextBtn = document.createElement('button');
  nextBtn.className = 'dsh-pet-music-cbtn';
  nextBtn.type = 'button';
  nextBtn.textContent = '⏭';
  nextBtn.title = '下一首';
  const modeBtn = document.createElement('button');
  modeBtn.className = 'dsh-pet-music-cbtn';
  modeBtn.type = 'button';
  modeBtn.textContent = '🔁';
  btns.append(prevBtn, playBtn, nextBtn, modeBtn);

  const volWrap = document.createElement('label');
  volWrap.className = 'dsh-pet-music-vol';
  volWrap.textContent = '🔊';
  const volInput = document.createElement('input');
  volInput.type = 'range';
  volInput.min = '0';
  volInput.max = '100';
  volInput.value = '75';
  volWrap.appendChild(volInput);
  ctrl.append(btns, volWrap);

  const prog = document.createElement('div');
  prog.className = 'dsh-pet-music-prog';
  const curSpan = document.createElement('span');
  curSpan.textContent = '00:00';
  const seekInput = document.createElement('input');
  seekInput.type = 'range';
  seekInput.min = '0';
  seekInput.max = '100';
  seekInput.value = '0';
  const durSpan = document.createElement('span');
  durSpan.textContent = '00:00';
  prog.append(curSpan, seekInput, durSpan);

  const lrcBar = document.createElement('div');
  lrcBar.className = 'dsh-pet-music-lrcbar';
  const moodTag = document.createElement('span');
  moodTag.className = 'dsh-pet-music-mood';
  moodTag.textContent = '🌸 抒情';
  const offBox = document.createElement('div');
  offBox.className = 'dsh-pet-music-offset';
  const offMinus = document.createElement('button');
  offMinus.type = 'button';
  offMinus.className = 'dsh-pet-music-obtn';
  offMinus.textContent = '歌词 -0.5s';
  const offVal = document.createElement('span');
  offVal.textContent = '0.0s';
  const offPlus = document.createElement('button');
  offPlus.type = 'button';
  offPlus.className = 'dsh-pet-music-obtn';
  offPlus.textContent = '+0.5s';
  offBox.append(offMinus, offVal, offPlus);
  lrcBar.append(moodTag, offBox);

  nowBox.append(songTitle, ctrl, prog, lrcBar);

  // Search box
  const searchRow = document.createElement('div');
  searchRow.className = 'dsh-pet-music-search';
  const searchInput = document.createElement('input');
  searchInput.className = 'dsh-pet-music-input';
  searchInput.type = 'text';
  searchInput.placeholder = '输入歌名搜索本地曲库...';
  searchRow.appendChild(searchInput);

  // Track list
  const listEl = document.createElement('div');
  listEl.className = 'dsh-pet-music-list';

  // Footer
  const foot = document.createElement('div');
  foot.className = 'dsh-pet-music-foot';
  foot.textContent = '目录：加载中...';

  root.append(head, nowBox, searchRow, listEl, foot);

  let query = '';
  let seeking = false;
  let lastListKey = '';

  const render = (snap: MusicSnapshot): void => {
    const curTrack = snap.tracks.find((t) => t.id === snap.currentId);
    songTitle.textContent = curTrack ? `${snap.playing ? '🎶 ' : '⏸ '}${curTrack.name}` : '点击下方歌曲开始点歌';
    playBtn.textContent = snap.playing ? '⏸' : '▶';
    modeBtn.textContent = MODE_ICON[snap.mode];
    modeBtn.title = MODE_TITLE[snap.mode];
    volInput.value = String(Math.round(snap.volume * 100));

    curSpan.textContent = fmtTime(snap.currentTime);
    durSpan.textContent = fmtTime(snap.duration);
    const MOOD_LABEL = { sad: '🌧️ 伤感', calm: '🌸 抒情', happy: '✨ 欢快', hype: '🔥 高燃' } as const;
    moodTag.textContent = MOOD_LABEL[snap.singMood] || '🌸 抒情';
    offVal.textContent = (snap.lyricOffset >= 0 ? '+' : '') + snap.lyricOffset.toFixed(1) + 's';
    if (!seeking) {
      seekInput.max = String(Math.max(1, Math.floor(snap.duration || 100)));
      seekInput.value = String(Math.floor(snap.currentTime || 0));
    }

    foot.textContent = snap.error ? '⚠️ ' + snap.error : `目录：${snap.dir || '未选择'}（共 ${snap.tracks.length} 首）`;

    const q = query.trim().toLowerCase();
    const filtered = q ? snap.tracks.filter((t) => t.name.toLowerCase().includes(q)) : snap.tracks;
    const listKey = `${snap.loading}|${snap.currentId}|${q}|${filtered.length}|${snap.dir}`;
    if (listKey === lastListKey) return;
    lastListKey = listKey;

    listEl.replaceChildren();
    if (snap.loading && snap.tracks.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'dsh-pet-music-empty';
      emp.textContent = '正在扫描本地音乐...';
      listEl.appendChild(emp);
      return;
    }
    if (filtered.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'dsh-pet-music-empty';
      emp.textContent =
        snap.tracks.length === 0
          ? '当前文件夹还没有找到音频文件（支持 MP3/FLAC/M4A/WAV）\n点右上角「📁 选文件夹」挑一个目录吧~'
          : '没有搜到匹配的歌曲';
      listEl.appendChild(emp);
      return;
    }

    for (const t of filtered) {
      const row = document.createElement('div');
      row.className = 'dsh-pet-music-item' + (t.id === snap.currentId ? ' active' : '');
      const nameSpan = document.createElement('span');
      nameSpan.className = 'dsh-pet-music-iname';
      nameSpan.textContent = (t.id === snap.currentId ? '▶ ' : '') + t.name;
      const extSpan = document.createElement('span');
      extSpan.className = 'dsh-pet-music-iext';
      extSpan.textContent = t.ext;
      row.append(nameSpan, extSpan);
      row.addEventListener('click', () => player.playTrack(t.id));
      listEl.appendChild(row);
    }
  };

  const unsub = player.subscribe(render);
  void player.refresh();

  pickBtn.addEventListener('click', () => void player.pickFolder());
  closeBtn.addEventListener('click', () => options.onClose());
  prevBtn.addEventListener('click', () => player.prev());
  playBtn.addEventListener('click', () => player.togglePlay());
  nextBtn.addEventListener('click', () => player.next());
  modeBtn.addEventListener('click', () => player.cycleMode());
  offMinus.addEventListener('click', () => player.nudgeLyricOffset(-0.5));
  offPlus.addEventListener('click', () => player.nudgeLyricOffset(0.5));
  volInput.addEventListener('input', () => player.setVolume(Number(volInput.value) / 100));
  seekInput.addEventListener('pointerdown', () => {
    seeking = true;
  });
  seekInput.addEventListener('change', () => {
    seeking = false;
    player.seek(Number(seekInput.value));
  });
  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    lastListKey = '';
    render(player.snapshot());
  });

  // Stop pointerdown propagation so dragging pet isn't triggered inside panel
  root.addEventListener('pointerdown', (e) => e.stopPropagation());

  const onDocPointerDown = (e: PointerEvent): void => {
    if (root.contains(e.target as Node)) return;
    if (options.keepOpenOn?.(e.target)) return;
    options.onClose();
  };
  document.addEventListener('pointerdown', onDocPointerDown, true);

  return {
    el: root,
    dispose: () => {
      unsub();
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      root.remove();
    },
  };
}
