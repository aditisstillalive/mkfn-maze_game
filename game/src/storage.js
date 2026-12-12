// The best run, kept in localStorage: fastest run time and its stars. Storage may be off (a private
// window), in which case the best lasts only this visit.
import { BEST_KEY } from './config.js';

export function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const best = raw ? JSON.parse(raw) : null;
    return best && Number.isFinite(best.time) ? best : null;
  } catch {
    return null;
  }
}

/** Keep `run` if it beats the stored best on time; returns the best after the comparison. */
export function recordRun(time, stars) {
  const best = readBest();
  if (best && best.time <= time) return best;
  const next = { time, stars };
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(next));
  } catch {
    // No storage: the best lives only in this page.
  }
  return next;
}
