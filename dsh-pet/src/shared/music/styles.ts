/**
 * 本地音乐点歌台面板样式：与待办/笔记气泡面板保持一致的圆角白底与字号缩放。
 * @module dsh-pet/src/shared/music/styles
 */
export const MUSIC_CSS = [
  '.dsh-pet-bubble.dsh-pet-music-bubble,.pet-bubble.dsh-pet-music-bubble{padding:0;',
  'width:max(248px,calc(var(--f)*15.6));max-width:calc(100vw - 16px);pointer-events:auto;cursor:default}',
  '.dsh-pet-music{--p:13px;font-size:var(--p);color:#1f2328;display:flex;flex-direction:column;width:100%;user-select:none}',
  '.dsh-pet-music-head{display:flex;align-items:center;justify-content:space-between;gap:6px;',
  'padding:0.72em 0.85em 0.56em;border-bottom:1px solid rgba(0,0,0,0.06)}',
  '.dsh-pet-music-title{font-weight:700;font-size:1.05em;display:flex;align-items:center;gap:4px}',
  '.dsh-pet-music-actions{display:flex;align-items:center;gap:4px}',
  '.dsh-pet-music-iconbtn{border:1px solid rgba(0,0,0,0.08);background:rgba(0,0,0,0.03);',
  'color:#333;border-radius:6px;padding:2px 7px;font-size:0.86em;cursor:pointer;line-height:1.4}',
  '.dsh-pet-music-iconbtn:hover{background:rgba(59,130,246,0.1);border-color:rgba(59,130,246,0.3);color:#1d4ed8}',
  '.dsh-pet-music-now{padding:0.6em 0.85em;background:linear-gradient(180deg,rgba(59,130,246,0.06),rgba(236,72,153,0.03));',
  'border-bottom:1px solid rgba(0,0,0,0.06);display:flex;flex-direction:column;gap:5px}',
  '.dsh-pet-music-song{font-size:0.95em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#111827}',
  '.dsh-pet-music-ctrl{display:flex;align-items:center;justify-content:space-between;gap:6px}',
  '.dsh-pet-music-btns{display:flex;align-items:center;gap:4px}',
  '.dsh-pet-music-cbtn{border:none;background:rgba(0,0,0,0.06);color:#1f2328;border-radius:7px;',
  'width:26px;height:24px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px}',
  '.dsh-pet-music-cbtn:hover{background:rgba(59,130,246,0.16);color:#1d4ed8}',
  '.dsh-pet-music-cbtn.primary{background:#2563eb;color:#fff;width:30px}',
  '.dsh-pet-music-cbtn.primary:hover{background:#1d4ed8;color:#fff}',
  '.dsh-pet-music-vol{display:flex;align-items:center;gap:4px;font-size:0.85em;color:#555}',
  '.dsh-pet-music-vol input{width:54px;accent-color:#2563eb;cursor:pointer}',
  '.dsh-pet-music-prog{display:flex;align-items:center;gap:6px;font-size:0.8em;color:#6b7280;font-variant-numeric:tabular-nums}',
  '.dsh-pet-music-prog input{flex:1;accent-color:#2563eb;cursor:pointer;height:4px}',
  '.dsh-pet-music-lrcbar{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:0.78em;color:#4b5563}',
  '.dsh-pet-music-mood{padding:1px 6px;border-radius:999px;background:rgba(59,130,246,0.1);color:#1d4ed8;font-weight:600}',
  '.dsh-pet-music-offset{display:flex;align-items:center;gap:3px}',
  '.dsh-pet-music-obtn{border:1px solid rgba(0,0,0,0.08);background:#fff;border-radius:5px;padding:1px 5px;font-size:0.95em;cursor:pointer;color:#374151}',
  '.dsh-pet-music-obtn:hover{background:rgba(59,130,246,0.1);color:#1d4ed8}',
  '.dsh-pet-music-search{padding:0.5em 0.85em 0.35em;display:flex;gap:5px;align-items:center}',
  '.dsh-pet-music-input{flex:1;min-width:0;border:1px solid rgba(0,0,0,0.12);border-radius:7px;',
  'padding:4px 8px;font-size:0.9em;outline:none;background:#fff;color:#111;user-select:text}',
  '.dsh-pet-music-input:focus{border-color:#3b82f6}',
  '.dsh-pet-music-list{max-height:165px;overflow-y:auto;padding:0.25em 0.55em 0.55em;display:flex;flex-direction:column;gap:2px}',
  '.dsh-pet-music-item{display:flex;align-items:center;justify-content:space-between;gap:6px;',
  'padding:5px 8px;border-radius:7px;cursor:pointer;font-size:0.9em;color:#374151;transition:background 0.12s}',
  '.dsh-pet-music-item:hover{background:rgba(59,130,246,0.08)}',
  '.dsh-pet-music-item.active{background:rgba(37,99,235,0.13);color:#1d4ed8;font-weight:600}',
  '.dsh-pet-music-iname{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.dsh-pet-music-iext{font-size:0.75em;padding:1px 5px;border-radius:4px;background:rgba(0,0,0,0.06);color:#6b7280}',
  '.dsh-pet-music-empty{padding:16px 8px;text-align:center;color:#6b7280;font-size:0.88em;line-height:1.5}',
  '.dsh-pet-music-foot{padding:0.3em 0.85em 0.55em;font-size:0.78em;color:#6b7280;',
  'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-top:1px solid rgba(0,0,0,0.05)}',
].join('');

const STYLE_ID = 'dsh-pet-music-css';
let injected = false;

export function ensureMusicCss(): void {
  if (injected || typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) {
    injected = true;
    return;
  }
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = MUSIC_CSS;
  document.head.appendChild(st);
  injected = true;
}
