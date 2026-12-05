// Player profile: name, garage, story progress. Pure, no Three.js, no DOM.
import { NAME_DEFAULT, NAME_MAX, RACE_POINTS } from './constants';
import { isKartId, kartById, KART_COLORS, STARTER_KART, type KartId } from './karts';
import { TRACKS, type TrackId } from './track/data';
import { CHAPTERS, SPOOKY_CHAPTERS, currentChapter, goalMet, type Arc } from './story';

export interface Profile {
  name: string;
  kart: KartId;
  /** Index into KART_COLORS. */
  color: number;
  unlocked: KartId[];
  /** Number of story chapters cleared. */
  chapter: number;
  /** Number of spooky story chapters cleared (each earns a badge). */
  spookyChapter: number;
  points: number;
  races: number;
  /** Best finishing place per track, 0 when none. */
  best: Record<TrackId, number>;
}

/** Trim, keep letters, digits, space, underscore and hyphen, cap the length. Empty becomes the default. */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return NAME_DEFAULT;
  const s = raw.replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return s || NAME_DEFAULT;
}

function emptyBest(): Record<TrackId, number> {
  const b = {} as Record<TrackId, number>;
  for (const t of TRACKS) b[t.id] = 0;
  return b;
}

export function createProfile(): Profile {
  const k = kartById(STARTER_KART);
  return {
    name: NAME_DEFAULT,
    kart: STARTER_KART,
    color: k ? k.colorIndex : 0,
    unlocked: [STARTER_KART],
    chapter: 0,
    spookyChapter: 0,
    points: 0,
    races: 0,
    best: emptyBest(),
  };
}

export function isUnlocked(p: Profile, id: string): boolean {
  return (p.unlocked as string[]).includes(id);
}

/** Select a kart. Locked or unknown karts are refused and the profile stays as it was. */
export function selectKart(p: Profile, id: string): boolean {
  if (!isKartId(id) || !isUnlocked(p, id)) return false;
  const k = kartById(id);
  if (!k) return false;
  p.kart = id;
  p.color = k.colorIndex;
  return true;
}

export function unlockKart(p: Profile, id: KartId): boolean {
  if (isUnlocked(p, id)) return false;
  p.unlocked.push(id);
  return true;
}

export interface RaceOutcome {
  points: number;
  /** Set only for story races. */
  chapterCleared: boolean;
  /** Kart earned by this race, if any. */
  unlockedKart: KartId | null;
  /** Badge earned by this race, if any. */
  badge: string | null;
}

/** Chapters cleared in an arc. */
export function arcProgress(p: Profile, arc: Arc): number {
  return arc === 'spooky' ? p.spookyChapter : p.chapter;
}

/** Record a finished race. `arc` is the story arc the race was started from, or null for free play. */
export function recordRace(p: Profile, track: TrackId, rank: number, finished: boolean, arc: Arc | null): RaceOutcome {
  const out: RaceOutcome = { points: 0, chapterCleared: false, unlockedKart: null, badge: null };
  if (!finished) return out;
  p.races++;
  out.points = RACE_POINTS[Math.min(RACE_POINTS.length, Math.max(1, rank)) - 1];
  p.points += out.points;
  const prev = p.best[track];
  if (prev === 0 || rank < prev) p.best[track] = rank;
  if (arc) {
    const ch = currentChapter(arcProgress(p, arc), arc);
    if (ch && ch.track === track && goalMet(ch.goal, rank, finished)) {
      if (arc === 'spooky') p.spookyChapter++;
      else p.chapter++;
      out.chapterCleared = true;
      if (ch.reward && unlockKart(p, ch.reward)) out.unlockedKart = ch.reward;
      if (ch.badge) out.badge = ch.badge;
    }
  }
  return out;
}

/** Validate untrusted data (from storage) into a safe profile. */
export function normalizeProfile(raw: unknown): Profile {
  const p = createProfile();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Record<string, unknown>;
  p.name = sanitizeName(r.name);
  const num = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  p.chapter = num(r.chapter, CHAPTERS.length);
  p.spookyChapter = num(r.spookyChapter, SPOOKY_CHAPTERS.length);
  p.points = num(r.points, 1e9);
  p.races = num(r.races, 1e9);
  if (r.best && typeof r.best === 'object') {
    const b = r.best as Record<string, unknown>;
    for (const t of TRACKS) p.best[t.id] = num(b[t.id], 6);
  }
  if (Array.isArray(r.unlocked)) for (const id of r.unlocked) if (isKartId(id)) unlockKart(p, id);
  // Rewards of cleared chapters are always owned, so a hand edited save cannot lose them.
  for (let i = 0; i < p.chapter; i++) {
    const reward = CHAPTERS[i].reward;
    if (reward) unlockKart(p, reward);
  }
  if (typeof r.kart === 'string') selectKart(p, r.kart);
  if (typeof r.color === 'number' && Number.isInteger(r.color) && r.color >= 0 && r.color < KART_COLORS.length) p.color = r.color;
  return p;
}
