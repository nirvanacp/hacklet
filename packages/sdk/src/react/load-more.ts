import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadMoreAfter, type LoadMoreState } from "./lists.js";
import { useContextHandle } from "./runtime.js";

export type { LoadMoreState } from "./lists.js";

export interface LoadMore {
  state: LoadMoreState;
  /** Asks for the next page. A call while `loading`, or after `done`, does nothing. */
  load(): void;
}

/**
 * Runs a page module command that loads the next page of a list, at most one at a time, within
 * its deadline, and says where it stands: `idle`, `loading`, `failed` or `done` (the end was
 * reached). A navigation of the context, or the screen leaving, resets it to `idle` and drops
 * the running call's result.
 */
export function useLoadMore(command: string, options: {
  deadlineMs?: number;
  context?: string;
  args?: unknown;
  /** The command's value that means the end was reached. Default: `value === false` or `value?.done === true`. */
  isDone?(value: unknown): boolean;
} = {}): LoadMore {
  const handle = useContextHandle(options.context);
  const [state, setState] = useState<LoadMoreState>("idle");
  // The state as the next `load` sees it, before React renders it.
  const now = useRef<LoadMoreState>("idle");
  // Grows on every reset and call, so a dropped call's result is ignored.
  const run = useRef(0);
  const latest = useRef(options);
  latest.current = options;
  const move = useCallback((next: LoadMoreState) => {
    now.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    const reset = () => {
      run.current++;
      move("idle");
    };
    reset();
    const stop = handle.onNavigated(reset);
    return () => {
      stop();
      run.current++;
    };
  }, [handle, command, move]);

  const load = useCallback(() => {
    if (now.current === "loading" || now.current === "done") return;
    const mine = ++run.current;
    move("loading");
    const { deadlineMs, args, isDone } = latest.current;
    void handle.command(command, args, { onNavigate: "cancel", ...(deadlineMs !== undefined ? { deadlineMs } : {}) }).then(result => {
      if (run.current === mine) move(loadMoreAfter(result, isDone));
    });
  }, [handle, command, move]);

  return useMemo(() => ({ state, load }), [state, load]);
}
