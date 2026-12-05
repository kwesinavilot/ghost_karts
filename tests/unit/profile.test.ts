import { describe, expect, it } from 'vitest';
import { DEFAULT_KART_STATS, KART_STATS, NAME_MAX } from '../../src/constants';
import { KARTS, KART_COLORS, STARTER_KART } from '../../src/karts';
import { createProfile, isUnlocked, normalizeProfile, recordRace, sanitizeName, selectKart } from '../../src/profile';
import { CHAPTERS, SPOOKY_CHAPTERS, currentChapter, goalMet } from '../../src/story';
import { TRACKS } from '../../src/track/data';
import { createKartState, createInput, step } from '../../src/kart/physics';
import { AI_DRIVERS } from '../../src/ai';

describe('sanitizeName', () => {
  it('trims, filters and caps', () => {
    expect(sanitizeName('  Ada  ')).toBe('Ada');
    expect(sanitizeName('a<b>c!d')).toBe('abcd');
    expect(sanitizeName('x'.repeat(40)).length).toBe(NAME_MAX);
    expect(sanitizeName('Ghost_1-up')).toBe('Ghost_1-up');
  });
  it('falls back to the default', () => {
    expect(sanitizeName('')).toBe('Racer');
    expect(sanitizeName('   ')).toBe('Racer');
    expect(sanitizeName('<>!')).toBe('Racer');
    expect(sanitizeName(42)).toBe('Racer');
  });
});

describe('garage', () => {
  it('starts with only the starter kart', () => {
    const p = createProfile();
    expect(p.kart).toBe(STARTER_KART);
    expect(p.unlocked).toEqual([STARTER_KART]);
    expect(KARTS.filter((k) => isUnlocked(p, k.id)).length).toBe(1);
  });
  it('refuses locked and unknown karts', () => {
    const p = createProfile();
    expect(selectKart(p, 'phantom')).toBe(false);
    expect(selectKart(p, 'nope')).toBe(false);
    expect(p.kart).toBe('wisp');
  });
  it('stats are modest and the starter is neutral', () => {
    expect(KART_STATS.wisp).toEqual({ topSpeed: 1, accel: 1, turn: 1, grip: 1 });
    for (const k of KARTS) for (const v of Object.values(k.stats)) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(1.1);
      }
  });
});

describe('story and unlocks', () => {
  it('has 3 to 4 chapters ending in distinct rewards for every locked kart', () => {
    expect(CHAPTERS.length).toBeGreaterThanOrEqual(3);
    expect(CHAPTERS.length).toBeLessThanOrEqual(4);
    expect(new Set(CHAPTERS.map((c) => c.reward)).size).toBe(CHAPTERS.length);
    expect(CHAPTERS.some((c) => c.reward === STARTER_KART)).toBe(false);
  });
  it('contains no em dashes', () => {
    const all = JSON.stringify(CHAPTERS) + JSON.stringify(KARTS);
    expect(all.includes('\u2014')).toBe(false);
  });
  it('goalMet checks rank and finish', () => {
    expect(goalMet({ place: 3 }, 3, true)).toBe(true);
    expect(goalMet({ place: 3 }, 4, true)).toBe(false);
    expect(goalMet({ place: 3 }, 1, false)).toBe(false);
  });
  it('clearing a chapter unlocks its reward once and advances', () => {
    const p = createProfile();
    const ch = CHAPTERS[0];
    const miss = recordRace(p, ch.track, 6, true, 'story');
    expect(miss.chapterCleared).toBe(false);
    expect(p.chapter).toBe(0);
    const hit = recordRace(p, ch.track, 1, true, 'story');
    expect(hit.chapterCleared).toBe(true);
    expect(hit.unlockedKart).toBe(ch.reward);
    expect(p.chapter).toBe(1);
    expect(selectKart(p, ch.reward as string)).toBe(true);
    expect(p.kart).toBe(ch.reward);
  });
  it('free play and wrong track never advance the story', () => {
    const p = createProfile();
    recordRace(p, CHAPTERS[0].track, 1, true, null);
    expect(p.chapter).toBe(0);
    recordRace(p, CHAPTERS[0].track === 'sunny' ? 'spooky' : 'sunny', 1, true, 'story');
    expect(p.chapter).toBe(0);
    expect(p.points).toBeGreaterThan(0);
    expect(p.best[CHAPTERS[0].track]).toBe(1);
  });
  it('full run unlocks every kart', () => {
    const p = createProfile();
    for (const c of CHAPTERS) recordRace(p, c.track, 1, true, 'story');
    expect(currentChapter(p.chapter)).toBeNull();
    expect(KARTS.every((k) => isUnlocked(p, k.id))).toBe(true);
  });
  it('DNF earns nothing', () => {
    const p = createProfile();
    expect(recordRace(p, 'sunny', 1, false, 'story').points).toBe(0);
    expect(p.races).toBe(0);
  });
});

describe('normalizeProfile', () => {
  it('survives garbage', () => {
    expect(normalizeProfile(null)).toEqual(createProfile());
    expect(normalizeProfile('x')).toEqual(createProfile());
    const p = normalizeProfile({ name: '<b>Zed</b>', kart: 'phantom', chapter: 99, unlocked: ['nope', 'gloam'], points: -5 });
    expect(p.name).toBe('bZedb');
    expect(p.kart).toBe('phantom');
    expect(p.chapter).toBe(CHAPTERS.length);
    expect(p.points).toBe(0);
    expect(isUnlocked(p, 'phantom')).toBe(true);
  });
  it('does not select a locked kart from a save', () => {
    expect(normalizeProfile({ kart: 'phantom' }).kart).toBe('wisp');
  });
});

describe('stat application', () => {
  function run(stats = DEFAULT_KART_STATS): number {
    const s = createKartState();
    const i = createInput();
    i.gas = true;
    for (let t = 0; t < 600; t++) step(s, i, false, 1 / 60, stats);
    return s.speed;
  }
  it('default stats equal the no-argument behaviour', () => {
    const a = createKartState();
    const b = createKartState();
    const i = createInput();
    i.gas = true;
    i.steer = 0.5;
    for (let t = 0; t < 300; t++) {
      step(a, i, false, 1 / 60);
      step(b, i, false, 1 / 60, DEFAULT_KART_STATS);
    }
    expect(a).toEqual(b);
  });
  it('better karts are faster but never more than 10 percent', () => {
    const base = run();
    const top = run(KART_STATS.phantom);
    expect(top).toBeGreaterThan(base);
    expect(top).toBeLessThan(base * 1.1);
  });
  it('AI balance is untouched', () => {
    expect(AI_DRIVERS.map((d) => d.name)).toEqual(['Rex', 'Mina', 'Bolt', 'Juno', 'Pip']);
    expect(AI_DRIVERS.map((d) => d.skill)).toEqual([0.95, 0.94, 0.96, 0.93, 0.92]);
  });
});

describe('profile with more tracks', () => {
  it('loads an old save with only sunny and spooky bests and fills the new tracks with 0', () => {
    const p = normalizeProfile({ name: 'Ann', best: { sunny: 2, spooky: 3 } });
    expect(p.best.sunny).toBe(2);
    expect(p.best.spooky).toBe(3);
    expect(p.best.harbor).toBe(0);
    expect(p.best.crypt).toBe(0);
  });
  it('ignores unknown track ids and keeps new ones', () => {
    const p = normalizeProfile({ best: { nowhere: 1, patch: 4, marsh: 99 } });
    expect(p.best.patch).toBe(4);
    expect(p.best.marsh).toBe(6);
    expect((p.best as Record<string, number>).nowhere).toBeUndefined();
  });
  it('accepts any valid kart colour index and refuses out of range', () => {
    expect(normalizeProfile({ color: KART_COLORS.length - 1 }).color).toBe(KART_COLORS.length - 1);
    expect(normalizeProfile({ color: KART_COLORS.length }).color).toBe(createProfile().color);
  });
  it('records a best finish on a new track', () => {
    const p = createProfile();
    recordRace(p, 'harbor', 3, true, null);
    expect(p.best.harbor).toBe(3);
  });
});

describe('spooky story arc', () => {
  it('has 4 chapters on spooky tracks with badges, original text and no em dashes', () => {
    expect(SPOOKY_CHAPTERS.length).toBe(4);
    expect(new Set(SPOOKY_CHAPTERS.map((c) => c.badge)).size).toBe(4);
    for (const c of SPOOKY_CHAPTERS) {
      expect(TRACKS.find((t) => t.id === c.track)?.spooky).toBe(true);
      expect(c.reward).toBeUndefined();
    }
    const places = SPOOKY_CHAPTERS.map((c) => c.goal.place);
    expect(places[places.length - 1]).toBe(1);
    expect(JSON.stringify(SPOOKY_CHAPTERS).includes('\u2014')).toBe(false);
  });
  it('clearing a chapter earns a badge and only advances the spooky arc', () => {
    const p = createProfile();
    const ch = SPOOKY_CHAPTERS[0];
    const out = recordRace(p, ch.track, 1, true, 'spooky');
    expect(out.chapterCleared).toBe(true);
    expect(out.badge).toBe(ch.badge);
    expect(out.unlockedKart).toBeNull();
    expect(p.spookyChapter).toBe(1);
    expect(p.chapter).toBe(0);
    expect(p.unlocked).toEqual(['wisp']);
  });
  it('wrong track, missed goal and free play do not clear', () => {
    const p = createProfile();
    const ch = SPOOKY_CHAPTERS[0];
    expect(recordRace(p, 'sunny', 1, true, 'spooky').chapterCleared).toBe(false);
    expect(recordRace(p, ch.track, 6, true, 'spooky').chapterCleared).toBe(false);
    expect(recordRace(p, ch.track, 1, true, null).chapterCleared).toBe(false);
    expect(p.spookyChapter).toBe(0);
  });
  it('the story arc does not clear on a spooky track and vice versa', () => {
    const p = createProfile();
    expect(recordRace(p, SPOOKY_CHAPTERS[0].track, 1, true, 'story').chapterCleared).toBe(false);
    expect(recordRace(p, CHAPTERS[0].track, 1, true, 'spooky').chapterCleared).toBe(false);
  });
  it('a full run completes the arc', () => {
    const p = createProfile();
    for (const c of SPOOKY_CHAPTERS) recordRace(p, c.track, 1, true, 'spooky');
    expect(currentChapter(p.spookyChapter, 'spooky')).toBeNull();
    expect(p.spookyChapter).toBe(4);
  });
  it('old saves default to 0 and bad values are clamped', () => {
    expect(normalizeProfile({ name: 'Old', chapter: 2 }).spookyChapter).toBe(0);
    expect(normalizeProfile({ spookyChapter: 99 }).spookyChapter).toBe(4);
    expect(normalizeProfile({ spookyChapter: -3 }).spookyChapter).toBe(0);
    expect(normalizeProfile({ spookyChapter: 'x' }).spookyChapter).toBe(0);
    expect(normalizeProfile({ spookyChapter: 1.9 }).spookyChapter).toBe(1);
  });
});
