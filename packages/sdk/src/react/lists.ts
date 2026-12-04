// Only type imports, so the tests run this module directly.
import type { CommandResult } from "../client/context.js";

export type LoadMoreState = "idle" | "loading" | "failed" | "done";

/** The end of a collection by default: the command returned `false` or `{ done: true }`. */
export function loadMoreDone(value: unknown): boolean {
  return value === false || (typeof value === "object" && value !== null && (value as { done?: unknown }).done === true);
}

/** The state a load-more command's result leaves: `done` → idle, or done at the end; `failed` → failed; `retry` → idle. */
export function loadMoreAfter(result: CommandResult, isDone: (value: unknown) => boolean = loadMoreDone): LoadMoreState {
  if (result.outcome === "done") return isDone(result.value) ? "done" : "idle";
  return result.outcome === "failed" ? "failed" : "idle";
}

/**
 * The height of each row of a virtual list: a list row's measured height, or in grid mode the
 * tallest measured cell of the row plus the gap below it (none below the last row). A row with no
 * measured cell counts `estimate`.
 */
export function rowHeights(keys: readonly string[], columns: number, gap: number, measured: (key: string) => number | undefined, estimate: number): number[] {
  const rows = Math.ceil(keys.length / columns);
  const out: number[] = new Array(rows);
  for (let row = 0; row < rows; row++) {
    let height = 0;
    let any = false;
    for (let i = row * columns; i < Math.min(keys.length, (row + 1) * columns); i++) {
      const value = measured(keys[i]!);
      if (value === undefined) continue;
      any = true;
      if (value > height) height = value;
    }
    out[row] = (any ? height : estimate) + (columns > 1 && row < rows - 1 ? gap : 0);
  }
  return out;
}
