import { afterEach, describe, expect, it } from 'vitest';
import { createProfile, recordRace, selectKart } from '../../src/profile';
import { loadBest, loadProfile, loadSettings, saveBest, saveProfile, saveSettings } from '../../src/storage';

const g = globalThis as unknown as { localStorage?: unknown };

afterEach(() => {
  delete g.localStorage;
});

function throwing(): unknown {
  const boom = (): never => {
    throw new Error('blocked');
  };
  return { getItem: boom, setItem: boom, removeItem: boom };
}

describe('storage with a throwing backend', () => {
  it('never throws and returns defaults', () => {
    g.localStorage = throwing();
    expect(loadBest('sunny')).toBeNull();
    expect(() => saveBest('sunny', 40)).not.toThrow();
    expect(loadSettings()).toEqual({ muted: false, mode: null, hazards: true });
    expect(() => saveSettings({ muted: true })).not.toThrow();
  });
  it('works when localStorage is missing', () => {
    expect(loadBest('sunny')).toBeNull();
    expect(() => saveBest('sunny', 40)).not.toThrow();
    expect(loadSettings().muted).toBe(false);
  });

  it('migrates old miniprix keys', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    m.set('miniprix.best.sunny', '47.5');
    m.set('miniprix.settings', '{"muted":true}');
    expect(loadBest('sunny')).toBe(47.5);
    expect(m.get('ghostprix.best.sunny')).toBe('47.5');
    expect(loadSettings().muted).toBe(true);
  });
});

describe('storage with a working backend', () => {
  it('round trips best laps and settings and rejects garbage', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveBest('spooky', 51.25);
    expect(loadBest('spooky')).toBe(51.25);
    expect(loadBest('sunny')).toBeNull();
    saveSettings({ muted: true });
    expect(loadSettings().muted).toBe(true);
    m.set('ghostprix.best.sunny', 'abc');
    m.set('ghostprix.settings', '{bad');
    expect(loadBest('sunny')).toBeNull();
    expect(loadSettings().muted).toBe(false);
  });

  it('migrates old miniprix keys', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    m.set('miniprix.best.sunny', '47.5');
    m.set('miniprix.settings', '{"muted":true}');
    expect(loadBest('sunny')).toBe(47.5);
    expect(m.get('ghostprix.best.sunny')).toBe('47.5');
    expect(loadSettings().muted).toBe(true);
  });
});

describe('profile storage', () => {
  it('is safe when storage throws or is missing', () => {
    expect(loadProfile()).toEqual(createProfile());
    expect(() => saveProfile(createProfile())).not.toThrow();
    g.localStorage = throwing();
    expect(loadProfile()).toEqual(createProfile());
    expect(() => saveProfile(createProfile())).not.toThrow();
  });
  it('round trips and ignores corrupt or other version data', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const p = createProfile();
    p.name = 'Ada';
    recordRace(p, 'sunny', 1, true, 'story');
    expect(selectKart(p, 'gloam')).toBe(true);
    saveProfile(p);
    expect(loadProfile()).toEqual(p);
    m.set('ghostprix.profile', '{bad');
    expect(loadProfile()).toEqual(createProfile());
    m.set('ghostprix.profile', JSON.stringify({ v: 99, profile: p }));
    expect(loadProfile()).toEqual(createProfile());
  });
});

describe('settings fields', () => {
  it('round trips mode and hazards and merges partial saves', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveSettings({ mode: 'spooky' });
    saveSettings({ hazards: false });
    saveSettings({ muted: true });
    expect(loadSettings()).toEqual({ muted: true, mode: 'spooky', hazards: false });
  });
  it('ignores invalid values', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    m.set('ghostprix.settings', JSON.stringify({ muted: 1, mode: 'hard', hazards: 'yes' }));
    expect(loadSettings()).toEqual({ muted: false, mode: null, hazards: true });
    m.set('ghostprix.settings', '{bad');
    expect(loadSettings()).toEqual({ muted: false, mode: null, hazards: true });
  });
  it('profile round trip keeps spookyChapter', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const p = createProfile();
    recordRace(p, 'harbor', 1, true, 'spooky');
    saveProfile(p);
    expect(loadProfile().spookyChapter).toBe(1);
  });
});
