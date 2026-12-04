// Best lap persistence. Every call is safe when storage is missing or throws.
const PREFIX = 'miniprix.best.';

export function loadBest(trackId: string): number | null {
  try {
    const v = parseFloat(localStorage.getItem(PREFIX + trackId) ?? '');
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function saveBest(trackId: string, seconds: number): void {
  try {
    localStorage.setItem(PREFIX + trackId, String(seconds));
  } catch {
    // Storage may be blocked or full. Play continues without saving.
  }
}

export interface Settings {
  muted: boolean;
}

const SETTINGS_KEY = 'miniprix.settings';

export function loadSettings(): Settings {
  const out: Settings = { muted: false };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings> | null;
    if (raw && typeof raw.muted === 'boolean') out.muted = raw.muted;
  } catch {
    // Missing, blocked or corrupt storage falls back to defaults.
  }
  return out;
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage failures.
  }
}
