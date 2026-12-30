import type { SetInfo } from '../shared/look';
import ENTRADAS from './entradas.json';

/** Lo del player de YouTube que comparten la tele del boliche y el reproductor del escritorio. */
export interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  getVolume(): number;
  unMute(): void;
  mute(): void;
  isMuted(): boolean;
  getPlayerState(): number;
  getCurrentTime(): number;
  getDuration(): number;
  getPlaybackRate(): number;
}
interface YTNamespace {
  Player: new (el: HTMLElement, o: Record<string, unknown>) => YTPlayer;
}

let apiPromise: Promise<YTNamespace> | null = null;
export function loadApi(): Promise<YTNamespace> {
  apiPromise ??= new Promise((resolve, reject) => {
    const w = window as unknown as { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };
    w.onYouTubeIframeAPIReady = () => resolve(w.YT!);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => reject(new Error('No cargó YouTube'));
    document.head.append(s);
  });
  return apiPromise;
}

const entradas = ENTRADAS as unknown as Record<string, [number, number]>;
/** En qué segundo entra la música de un set, salteando la charla del principio (lo saca `npm run luces`). El que no está analizado, al minuto. */
export const entradaDe = (id: string) => entradas[id]?.[0] ?? 60;
/** El tempo de verdad de un set, o el aproximado de su género. */
export const bpmDe = (s: SetInfo) => entradas[s.id]?.[1] ?? s.bpm;

/** Lo que venía sonando sigue al pasar del escritorio al boliche y al volver. */
const SIGUE = 'dr-sigue';
export function anotarSigue(id: string, t: number) {
  try { sessionStorage.setItem(SIGUE, JSON.stringify([id, Math.floor(t), Date.now()])); } catch { /* sin memoria */ }
}
export function queSigue(): { id: string; t: number } | null {
  try {
    const [id, t, cuando] = JSON.parse(sessionStorage.getItem(SIGUE) ?? 'null') as [string, number, number];
    return Date.now() - cuando < 5 * 60_000 ? { id, t } : null;
  } catch { return null; }
}
