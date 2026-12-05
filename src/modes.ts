// Game modes shown on the start screen. Pure, no DOM.
import type { Arc } from './story';

export type Mode = 'story' | 'free' | 'spooky';

export const MODES: readonly Mode[] = ['story', 'free', 'spooky'];

export function isMode(v: unknown): v is Mode {
  return v === 'story' || v === 'free' || v === 'spooky';
}

/** The story arc a mode plays, or null for free play. */
export function arcOf(m: Mode): Arc | null {
  return m === 'free' ? null : m;
}
