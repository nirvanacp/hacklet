/**
 * Runs `flush` once changes stop for `quietMs`, and at the latest `maxDelayMs` after the first
 * change it has not flushed yet, however busy the page stays. `schedule(quiet)` waits `quiet`
 * instead of `quietMs` for this change, such as 0 for a change that may bring a first value.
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
    schedule(quiet = quietMs) {
      const now = Date.now();
      first ??= now;
      clearTimeout(timer);
      timer = setTimeout(run, Math.min(quiet, Math.max(0, first + maxDelayMs - now)));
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

/**
 * Whether a published watch state is its first value, which ends the watch's wait: a list with a
 * record, a value that is neither null nor false (a ready reader turns true), or an error. An
 * empty list or a null value is the page still filling.
 */
export function isFirstValue(state: { status: string; value: unknown; records: readonly unknown[] }, list: boolean): boolean {
  if (state.status === "error") return true;
  return list ? state.records.length > 0 : state.value !== null && state.value !== undefined && state.value !== false;
}
