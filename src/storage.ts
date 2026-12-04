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
