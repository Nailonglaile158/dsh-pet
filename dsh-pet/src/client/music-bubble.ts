/**
 * 点歌台面板的气泡外壳：把共享面板塞进气泡槽，显隐由槽位决定。
 * @module dsh-pet/src/client/music-bubble
 */
import { createMusicPanel } from '../shared/music/panel.ts';
import type * as ReactNS from 'react';
import type { jsx } from 'react/jsx-runtime';

export interface MusicBubbleRuntime {
  h: typeof jsx;
  useRef: <T>(initial: T) => ReactNS.MutableRefObject<T>;
  useEffect: (effect: ReactNS.EffectCallback, deps?: ReactNS.DependencyList) => void;
}

export interface MusicBubbleProps {
  on: boolean;
  onClose: () => void;
}

export function makeMusicBubble(rt: MusicBubbleRuntime) {
  const { h, useRef, useEffect } = rt;

  return function MusicBubble({ on, onClose }: MusicBubbleProps) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    useEffect(() => {
      const host = hostRef.current;
      if (host === null) return;
      const panel = createMusicPanel({
        onClose: () => closeRef.current(),
        keepOpenOn: (target) => target instanceof Element && target.closest('.dsh-pet-hit') !== null,
      });
      host.appendChild(panel.el);
      return () => panel.dispose();
    }, []);

    return h('div', {
      ref: hostRef,
      className: 'dsh-pet-bubble dsh-pet-music-bubble' + (on ? ' is-on' : ''),
    });
  };
}
