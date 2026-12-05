import assert from "node:assert/strict";
import { describe, test } from "node:test";
// diff.ts has only type imports, so Node runs it directly by stripping the types.
import { assignKeys, diffRegion, keepNear, mergeVirtualized } from "../src/page/engine/diff.ts";

const record = (key, data = { title: key }) => ({ key, data });
const collection = (items, extra = {}) => ({ kind: "collection", status: "ready", items, complete: true, ...extra });

describe("diffRegion", () => {
  test("two equal record maps yield nothing", () => {
    assert.equal(diffRegion(collection([record("a"), record("b")]), collection([record("a"), record("b")])), null);
  });

  test("a changed record yields only its key", () => {
    const patch = diffRegion(
      collection([record("a"), record("b"), record("c")]),
      collection([record("a"), record("b", { title: "changed" }), record("c")]),
    );
    assert.deepEqual(patch, { kind: "collection", upsert: [record("b", { title: "changed" })] });
  });

  test("an added record is upserted and the new order sent", () => {
    const patch = diffRegion(collection([record("a")]), collection([record("a"), record("b")]));
    assert.deepEqual(patch, { kind: "collection", upsert: [record("b")], order: ["a", "b"] });
  });

  test("a removed record is removed and the new order sent", () => {
    const patch = diffRegion(collection([record("a"), record("b")]), collection([record("b")]));
    assert.deepEqual(patch, { kind: "collection", remove: ["a"], order: ["b"] });
  });

  test("a reorder sends only the order", () => {
    const patch = diffRegion(collection([record("a"), record("b")]), collection([record("b"), record("a")]));
    assert.deepEqual(patch, { kind: "collection", order: ["b", "a"] });
  });

  test("complete, status and error changes are carried; a cleared error is null", () => {
    const error = { code: "INVALID_ARGUMENT", message: "broken" };
    assert.deepEqual(
      diffRegion(collection([]), collection([], { complete: false, status: "error", error })),
      { kind: "collection", complete: false, status: "error", error },
    );
    assert.deepEqual(
      diffRegion(collection([], { status: "error", error }), collection([])),
      { kind: "collection", status: "ready", error: null },
    );
  });

  test("an ephemeral region is replaced whole", () => {
    const next = collection([record("0"), record("1")], { ephemeral: true });
    assert.deepEqual(diffRegion(collection([record("a")]), next), { kind: "replace", region: next });
    assert.equal(diffRegion(next, collection([record("0"), record("1")], { ephemeral: true })), null);
  });

  test("a single region sends its record when it changes", () => {
    const single = data => ({ kind: "single", status: "ready", record: data === null ? null : record("post", data) });
    assert.equal(diffRegion(single({ n: 1 }), single({ n: 1 })), null);
    assert.deepEqual(diffRegion(single({ n: 1 }), single({ n: 2 })), { kind: "single", record: record("post", { n: 2 }) });
    assert.deepEqual(diffRegion(single({ n: 1 }), single(null)), { kind: "single", record: null });
  });

  test("a kind change replaces the region", () => {
    const next = { kind: "single", status: "ready", record: null };
    assert.deepEqual(diffRegion(collection([]), next), { kind: "replace", region: next });
  });
});

describe("mergeVirtualized", () => {
  const keys = records => records.map(r => r.key);

  test("keys that left the DOM stay, and records read again replace old ones", () => {
    const merged = mergeVirtualized([record("a"), record("b"), record("c")], [record("c", { title: "new" }), record("d")]);
    assert.deepEqual(keys(merged), ["a", "b", "c", "d"]);
    assert.deepEqual(merged[2].data, { title: "new" });
  });

  test("a new key goes after its earlier neighbour", () => {
    assert.deepEqual(keys(mergeVirtualized([record("a"), record("c")], [record("a"), record("b"), record("c")])), ["a", "b", "c"]);
  });

  test("a new key with no earlier neighbour goes before its later one", () => {
    assert.deepEqual(keys(mergeVirtualized([record("b"), record("c")], [record("a"), record("c")])), ["b", "a", "c"]);
  });

  test("past the cap the records farthest from the DOM ones go", () => {
    const previous = ["a", "b", "c", "d", "e", "f"].map(key => record(key));
    assert.deepEqual(keys(mergeVirtualized(previous, [record("e"), record("f"), record("g")], 4)), ["d", "e", "f", "g"]);
    assert.deepEqual(keys(mergeVirtualized(previous, [record("c")], 3)), ["b", "c", "d"]);
  });
});

describe("mergeVirtualized, linear", () => {
  const keys = records => records.map(r => r.key);
  // The quadratic merge it replaced, kept as the reference for its order.
  function reference(previous, dom, max = Infinity) {
    const merged = previous.slice();
    const position = key => merged.findIndex(record => record.key === key);
    let anchor = -1;
    for (const [i, record] of dom.entries()) {
      const known = position(record.key);
      if (known !== -1) { merged[known] = record; anchor = known; continue; }
      let at = anchor + 1;
      if (anchor === -1) at = dom.slice(i + 1).map(next => position(next.key)).find(index => index !== -1) ?? merged.length;
      merged.splice(at, 0, record);
      anchor = at;
    }
    return merged.length > max ? keepNear(merged, new Set(dom.map(record => record.key)), max) : merged;
  }
  // A small seeded generator, so a failure repeats.
  const random = seed => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

  test("places every record where the earlier merge did, for shuffled, overlapping and new keys", () => {
    const next = random(7);
    for (let round = 0; round < 500; round++) {
      const pool = Array.from({ length: 12 }, (_, i) => `k${i}`);
      const pick = () => pool.filter(() => next() < 0.5).sort(() => next() - 0.5);
      const previous = pick().map(key => record(key));
      const dom = pick().map(key => record(key, { title: `${key}!` }));
      const max = next() < 0.3 ? Math.floor(next() * 12) + 1 : Infinity;
      assert.deepEqual(mergeVirtualized(previous, dom, max), reference(previous, dom, max), `round ${round}`);
    }
  });

  test("merges long lists without a quadratic cost", () => {
    const previous = Array.from({ length: 20000 }, (_, i) => record(`p${i}`));
    const dom = Array.from({ length: 20000 }, (_, i) => record(i % 2 ? `p${i}` : `n${i}`));
    const merged = mergeVirtualized(previous, dom);
    assert.equal(merged.length, 30000);
    assert.deepEqual(keys(merged.slice(0, 4)), ["p0", "n0", "p1", "n2"]);
  });
});

describe("keepNear", () => {
  const keys = records => records.map(r => r.key);
  const items = ["a", "b", "c", "d", "e"].map(key => record(key));

  test("keeps the shown records and those nearest them", () => {
    assert.deepEqual(keys(keepNear(items, new Set(["a"]), 2)), ["a", "b"]);
    assert.deepEqual(keys(keepNear(items, new Set(["e"]), 2)), ["d", "e"]);
    assert.deepEqual(keys(keepNear(items, new Set(["c"]), 3)), ["b", "c", "d"]);
  });

  test("never drops a shown record, and keeps the first ones when none is shown", () => {
    assert.deepEqual(keys(keepNear(items, new Set(["b", "d"]), 2)), ["b", "c", "d"]);
    assert.deepEqual(keys(keepNear(items, new Set(), 2)), ["a", "b"]);
    assert.equal(keepNear(items, new Set(), 9), items);
  });
});

describe("assignKeys", () => {
  test("unique keys are kept", () => {
    assert.deepEqual(assignKeys(["a", "b"]), { keys: ["a", "b"], ephemeral: false });
  });

  test("a repeated key makes every key positional", () => {
    assert.deepEqual(assignKeys(["a", "b", "a"]), { keys: ["0", "1", "2"], ephemeral: true });
  });
});
