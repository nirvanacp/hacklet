import type { PageRecord } from "./engine/diff.js";
import type { FeedHandle, PageModule, PageRecordInput, PageRuntime } from "./module.js";

/**
 * Feeds: readers a page module writes from its `start` hook instead of reading the DOM, such as
 * records parsed from the website's own network responses. A feed keeps its last state for the
 * life of the document, with or without an open watch, and across same-document navigations;
 * a watch on it emits that state.
 */

/** What a feed holds. `published` stays false until the first `publish` or `set`. */
export interface FeedState {
  shape: "list" | "value";
  published: boolean;
  records: PageRecord[];
  value: unknown;
  complete?: boolean;
}

export interface Feeds {
  /** The state of the feed reader `name`, or undefined when the module has none. */
  get(name: string): FeedState | undefined;
  /** The handle `start` writes the feed `name` with. */
  handle(name: string): FeedHandle;
  /** Calls `listener` after any feed changes. Returns an unsubscribe. */
  listen(listener: () => void): () => void;
}

export function createFeeds(module?: PageModule): Feeds {
  const states = new Map<string, FeedState>();
  for (const [name, reader] of Object.entries(module?.readers ?? {})) {
    if (reader.kind === "feed") states.set(name, { shape: reader.shape ?? "list", published: false, records: [], value: null });
  }
  const listeners = new Set<() => void>();
  const changed = () => { for (const listener of [...listeners]) listener(); };

  function handle(name: string): FeedHandle {
    const state = states.get(name);
    if (!state) throw new Error(`The page module has no feed reader ${name}`);
    return {
      publish(records, options) {
        if (state.shape !== "list") throw new Error(`The feed ${name} holds a value; use set`);
        state.records = toRecords(name, records);
        state.complete = typeof options?.complete === "boolean" ? options.complete : undefined;
        state.published = true;
        changed();
      },
      set(value) {
        if (state.shape !== "value") throw new Error(`The feed ${name} holds a list; use publish`);
        state.value = value === undefined ? null : value;
        state.published = true;
        changed();
      },
    };
  }

  return {
    get: name => states.get(name),
    handle,
    listen(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/**
 * The records a watch keeps, `{ key, data }`, checked. Always new record objects: the watch's diff
 * compares their JSON with what it sent, so a value the module changed in place is still seen.
 */
function toRecords(name: string, input: PageRecordInput[]): PageRecord[] {
  if (!Array.isArray(input)) throw new Error(`The feed ${name} takes an array of { key, value } records`);
  const seen = new Set<string>();
  return input.map(record => {
    const key = record?.key;
    if (typeof key !== "string" || key === "") throw new Error(`A record of the feed ${name} needs a non-empty string key`);
    if (seen.has(key)) throw new Error(`The feed ${name} has the key ${key} twice`);
    seen.add(key);
    return { key, data: record.value === undefined ? null : record.value };
  });
}

/** The page's own network, as the engine's bridge offers it (GeckoView's extension). */
interface NativeNet {
  tap(patterns: string[], handler: (response: unknown) => void): () => void;
  block(types: string[]): void;
}

const BLOCKABLE = new Set(["image", "media", "font"]);

/** `PageRuntime.net` over the engine's bridge, or a no-op with `supported: false` without one. */
export function createNet(native: NativeNet | undefined): PageRuntime["net"] {
  if (!native) return { supported: false, tap: () => () => {}, block() {} };
  return {
    supported: true,
    tap(patterns, handler) {
      if (!Array.isArray(patterns) || patterns.some(pattern => typeof pattern !== "string" || pattern === "")) {
        throw new Error("net.tap takes an array of non-empty strings");
      }
      if (typeof handler !== "function") throw new Error("net.tap takes a handler function");
      return native.tap([...patterns], response => {
        try {
          handler(response as Parameters<typeof handler>[0]);
        } catch (error) {
          console.error("Genesis: a net.tap handler failed", error);
        }
      });
    },
    block(types) {
      if (!Array.isArray(types) || types.some(type => !BLOCKABLE.has(type))) throw new Error('net.block takes an array of "image", "media" or "font"');
      native.block([...types]);
    },
  };
}
