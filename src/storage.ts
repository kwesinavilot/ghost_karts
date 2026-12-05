import { isMode, type Mode } from './modes';
import { createProfile, normalizeProfile, type Profile } from './profile';

// Best lap persistence. Every call is safe when storage is missing or throws.
const PREFIX = 'ghostprix.best.';
const OLD_PREFIX = 'miniprix.best.';

export function loadBest(trackId: string): number | null {
  try {
    let raw = localStorage.getItem(PREFIX + trackId);
    if (raw === null) {
      // Migrate a best lap saved under the old key so it is not lost.
      raw = localStorage.getItem(OLD_PREFIX + trackId);
      if (raw !== null) {
        try {
          localStorage.setItem(PREFIX + trackId, raw);
        } catch {
          // Migration is best effort.
        }
      }
    }
    const v = parseFloat(raw ?? '');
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
  /** Last mode picked on the start screen, or null. */
  mode: Mode | null;
  /** Hazards toggle for free play on spooky tracks. */
  hazards: boolean;
}

const SETTINGS_KEY = 'ghostprix.settings';
const OLD_SETTINGS_KEY = 'miniprix.settings';

export function loadSettings(): Settings {
  const out: Settings = { muted: false, mode: null, hazards: true };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem(OLD_SETTINGS_KEY) ?? '{}') as Partial<Settings> | null;
    if (raw && typeof raw.muted === 'boolean') out.muted = raw.muted;
    if (raw && isMode(raw.mode)) out.mode = raw.mode;
    if (raw && typeof raw.hazards === 'boolean') out.hazards = raw.hazards;
  } catch {
    // Missing, blocked or corrupt storage falls back to defaults.
  }
  return out;
}

/** Save some settings, keeping the others as stored. */
export function saveSettings(s: Partial<Settings>): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSettings(), ...s }));
  } catch {
    // Ignore storage failures.
  }
}

const PROFILE_KEY = 'ghostprix.profile';
const PROFILE_VERSION = 1;

/** Load the profile. Missing, blocked, corrupt or wrong version data gives a fresh profile. */
export function loadProfile(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as { v?: number; profile?: unknown } | null;
    if (raw && raw.v === PROFILE_VERSION) return normalizeProfile(raw.profile);
  } catch {
    // Fall through to a new profile.
  }
  return createProfile();
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ v: PROFILE_VERSION, profile: p }));
  } catch {
    // Storage may be blocked or full. Progress then lasts for the session only.
  }
}
