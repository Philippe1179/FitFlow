/** After this long, someone opening the workout wants a fresh session. */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const storageKey = (workoutId: string) => `fitflow-hiit-progress-${workoutId}`;

/** Remembers which segment a running session is on, on this device only. */
export const saveHiitProgress = (workoutId: string, segments: unknown[], index: number) => {
  try {
    localStorage.setItem(
      storageKey(workoutId),
      JSON.stringify({ index, segments: JSON.stringify(segments), savedAt: Date.now() })
    );
  } catch {
    // Storage can be blocked or full; the session just can't be continued later.
  }
};

/** Returns the segment to continue from, or null if there's nothing worth continuing. */
export const loadHiitProgress = (workoutId: string, segments: unknown[]): number | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(workoutId)) ?? 'null');
    if (!saved || Date.now() - saved.savedAt > MAX_AGE_MS) return null;
    // The workout was edited since, so the saved position may point elsewhere.
    if (saved.segments !== JSON.stringify(segments)) return null;
    // Nothing is lost by starting over from the first segment.
    return saved.index > 0 && saved.index < segments.length ? saved.index : null;
  } catch {
    return null;
  }
};

export const clearHiitProgress = (workoutId: string) => {
  try {
    localStorage.removeItem(storageKey(workoutId));
  } catch {}
};
