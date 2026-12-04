// Garage data. Pure, no Three.js. Stat multipliers live in constants.ts (KART_STATS).
import { KART_STATS, type KartStats } from './constants';

export interface KartDef {
  id: KartId;
  name: string;
  /** Index into KART_COLORS in kart/model.ts. */
  colorIndex: number;
  stats: KartStats;
  blurb: string;
}

export type KartId = keyof typeof KART_STATS;

export const STARTER_KART: KartId = 'wisp';

export const KARTS: readonly KartDef[] = [
  { id: 'wisp', name: 'Wisp', colorIndex: 0, stats: KART_STATS.wisp, blurb: 'Balanced starter. Every ghost begins here.' },
  { id: 'gloam', name: 'Gloam', colorIndex: 3, stats: KART_STATS.gloam, blurb: 'Quick off the line.' },
  { id: 'lantern', name: 'Lantern', colorIndex: 2, stats: KART_STATS.lantern, blurb: 'Sharp turns and sticky grip.' },
  { id: 'banshee', name: 'Banshee', colorIndex: 4, stats: KART_STATS.banshee, blurb: 'Fast and eager.' },
  { id: 'phantom', name: 'Phantom', colorIndex: 1, stats: KART_STATS.phantom, blurb: 'The best kart in the Prix.' },
];

export function kartById(id: string): KartDef | undefined {
  return KARTS.find((k) => k.id === id);
}

export function isKartId(id: unknown): id is KartId {
  return typeof id === 'string' && KARTS.some((k) => k.id === id);
}

/** Short stat line for the garage, as percent over the starter. */
export function statLine(k: KartDef): string {
  const pct = (v: number): string => (v === 1 ? 'base' : `+${Math.round((v - 1) * 100)}%`);
  return `Speed ${pct(k.stats.topSpeed)}, Accel ${pct(k.stats.accel)}, Turn ${pct(k.stats.turn)}, Grip ${pct(k.stats.grip)}`;
}
