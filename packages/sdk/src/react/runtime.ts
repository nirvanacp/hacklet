import { createContext, useContext, useMemo, useRef, useSyncExternalStore } from "react";
import type { Watch } from "../client/context.js";
import type { Genesis } from "../client/session.js";
import type { CurrentScreen, Router } from "../router/router.js";

/** What every hook of `@nirvanacp/sdk/react` reads from the surrounding `GenesisProvider`. */
export interface Runtime {
  genesis: Genesis;
  router: Router | null;
  /** Watches opened by `useWatch`, by context and id, so `useRecord` can read them. */
  watches: Registry;
  /** Scroll positions by screen key, with the URL of the entry they were recorded on. */
  scroll: Map<string, { url: string; top: number }>;
}

export interface Registry {
  get(context: string, id: string): Watch | undefined;
  add(context: string, watch: Watch): () => void;
  subscribe(listener: () => void): () => void;
}

export const RuntimeContext = createContext<Runtime | null>(null);

export function useRuntime(): Runtime {
  const runtime = useContext(RuntimeContext);
  if (!runtime) throw new Error("Genesis hooks need mount or GenesisProvider");
  return runtime;
}

export const noSubscribe = () => () => {};

export function requireRouter(router: Router | null, hook: string): Router {
  if (!router) throw new Error(`${hook} needs a router: pass \`router\` to mount or GenesisProvider`);
  return router;
}

// ---- Screen gates -------------------------------------------------------------------------------

/**
 * Whether the screen a component belongs to is the one in front. A `ScreenStack` gives each
 * screen its own gate and opens only the front one; outside a stack the gate is always open.
 * While a gate is closed the SDK hooks under it hold their updates, so a covered screen does not
 * re-render, and they deliver them when it opens again.
 */
export interface Gate {
  active: boolean;
  /** Hook listeners that heard an update while the gate was closed. */
  readonly held: Set<() => void>;
  /** Listeners of the gate itself, for `useScreenActive`. */
  readonly listeners: Set<() => void>;
}

export const OPEN_GATE: Gate = { active: true, held: new Set(), listeners: new Set() };

export function createGate(active: boolean): Gate {
  return { active, held: new Set(), listeners: new Set() };
}

/** Opens or closes a gate. Opening it delivers the updates it held. */
export function setGate(gate: Gate, active: boolean) {
  if (gate === OPEN_GATE || gate.active === active) return;
  gate.active = active;
  if (active) {
    const held = [...gate.held];
    gate.held.clear();
    for (const listener of held) listener();
  }
  for (const listener of [...gate.listeners]) listener();
}

export const GateContext = createContext<Gate>(OPEN_GATE);

/** The screen a component of a `ScreenStack` belongs to, or null outside a stack. */
export const StackScreenContext = createContext<CurrentScreen | null>(null);

/** `subscribe`, holding its updates while the surrounding screen's gate is closed. */
export function useGated(subscribe: (listener: () => void) => () => void): (listener: () => void) => () => void {
  const gate = useContext(GateContext);
  return useMemo(() => {
    if (gate === OPEN_GATE) return subscribe;
    return (listener: () => void) => {
      const stop = subscribe(() => {
        if (gate.active) listener();
        else gate.held.add(listener);
      });
      return () => {
        stop();
        gate.held.delete(listener);
      };
    };
  }, [gate, subscribe]);
}

/**
 * Whether the screen this component belongs to is in front: false while another screen of a
 * `ScreenStack` covers it, or while it leaves. Always true outside a stack.
 */
export function useScreenActive(): boolean {
  const gate = useContext(GateContext);
  const subscribe = useMemo(() => (listener: () => void) => {
    gate.listeners.add(listener);
    return () => { gate.listeners.delete(listener); };
  }, [gate]);
  return useSyncExternalStore(subscribe, () => gate.active);
}

/**
 * A value derived from the router, re-rendering only when `same` says it changed. The value
 * returned stays the same object while it is unchanged.
 */
export function useRouterValue<T>(router: Router, select: (router: Router) => T, same: (a: T, b: T) => boolean = Object.is): T {
  const last = useRef<{ value: T } | null>(null);
  const snapshot = () => {
    const value = select(router);
    if (last.current && same(last.current.value, value)) return last.current.value;
    last.current = { value };
    return value;
  };
  return useSyncExternalStore(useGated(router.subscribe), snapshot);
}
