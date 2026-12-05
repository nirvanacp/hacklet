/**
 * Runs `flush` once changes stop for `quietMs`, and at the latest `maxDelayMs` after the first
 * change it has not flushed yet, however busy the page stays.
 */
export function debounce(flush: () => void, quietMs: number, maxDelayMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let first: number | undefined;
  const run = () => {
    clearTimeout(timer);
    timer = undefined;
    first = undefined;
    flush();
  };
  return {
    schedule() {
      const now = Date.now();
      first ??= now;
      clearTimeout(timer);
      timer = setTimeout(run, Math.min(quietMs, Math.max(0, first + maxDelayMs - now)));
    },
    /** Runs a scheduled flush now. */
    now() { if (timer !== undefined) run(); },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      first = undefined;
    },
  };
}

/** What the first-value window needs of a watch. */
export interface FirstWait {
  idle: boolean;
  /** Until when (`Date.now()` time) the window lasts; 0 once it ended, null while a new view settles. */
  firstUntil: number | null;
}

/**
 * Whether a read ends a watch's first-value window: it found the watch's root, or it failed.
 * Its value does not matter, so a list that is empty or a value that is null or false ends the
 * window too. A read that finds no root has read nothing yet; the page has not rendered the region.
 */
export function readCompleted(state: { status: string }, root: unknown): boolean {
  return state.status === "error" || (root !== null && root !== undefined);
}

/** The watches still in their first-value window at `now`, which a change reads at once. */
export function waitingFirst<T extends FirstWait>(watches: Iterable<T>, now: number): T[] {
  const waiting: T[] = [];
  for (const watch of watches) if (!watch.idle && watch.firstUntil !== null && watch.firstUntil > now) waiting.push(watch);
  return waiting;
}
