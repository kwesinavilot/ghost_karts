import { afterEach, describe, expect, it } from 'vitest';
import { loadBest, loadSettings, saveBest, saveSettings } from '../../src/storage';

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
    expect(loadSettings()).toEqual({ muted: false });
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
