import type { Connection } from "../bridge.js";
import { debug, flush, startDebug } from "../debug.js";

export { debug } from "../debug.js";

/** `page.timing` goes this long after the agent starts, once per document. */
const TIMING_MS = 20_000;

let timing = false;

/**
 * Starts this website page's debug log when the user has the applet's log on: batches go to the
 * host with `debug.log`. The connection retires on `pagehide`, so what is left goes just before.
 */
export function startPageDebug(connection: Connection): void {
  debug.on = connection.bound.limits.debugLog === true;
  if (!debug.on) return;
  startDebug(entries => { connection.request("debug.log", { entries }).catch(() => {}); });
  connection.on("pagehide", flush);
  startTiming();
}

/**
 * Logs `page.timing` once per document, `TIMING_MS` after the agent first starts: Navigation Timing's
 * `responseEnd`, `domContentLoaded` and `load` in ms from the navigation's start (null before they
 * happen), the count of resource entries, and the summed long-task time (null where the engine does
 * not report long tasks). No URLs and no names.
 */
function startTiming(): void {
  if (timing || typeof performance === "undefined") return;
  timing = true;
  let longTaskMs = 0;
  const longTasks = typeof PerformanceObserver === "function" && PerformanceObserver.supportedEntryTypes?.includes("longtask") === true;
  if (longTasks) {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) longTaskMs += entry.duration;
    }).observe({ type: "longtask", buffered: true });
  }
  setTimeout(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const ms = (value: number | undefined) => (value ? Math.round(value) : null);
    debug.add("page.timing", {
      responseEnd: ms(nav?.responseEnd),
      domContentLoaded: ms(nav?.domContentLoadedEventEnd),
      load: ms(nav?.loadEventEnd),
      resources: performance.getEntriesByType("resource").length,
      longTaskMs: longTasks ? Math.round(longTaskMs) : null,
    });
  }, TIMING_MS);
}
