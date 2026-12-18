/**
 * 本地音乐点歌台共享类型。
 * @module dsh-pet/src/shared/music/types
 */

export interface MusicTrack {
  id: string;
  name: string;
  ext: string;
}

export interface LyricLine {
  time: number;
  text: string;
}

export type PlayMode = 'list' | 'shuffle' | 'single';
export type SingMood = 'happy' | 'sad' | 'calm' | 'hype';

export interface MusicSnapshot {
  dir: string;
  tracks: MusicTrack[];
  currentId: string | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  mode: PlayMode;
  loading: boolean;
  error: string;
  lyricLine: string;
  lyricOffset: number;
  singMood: SingMood;
}
