import { createEffect, createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { testSnapshot } from "./fixtures.test-support.js";
import { createSnapshotStore } from "./snapshot-store.js";

describe("snapshot store", () => {
  it("starts without a snapshot", () => {
    expect(createSnapshotStore().snapshot()).toBeUndefined();
  });

  it("keeps the first snapshot, whatever its seq", () => {
    const store = createSnapshotStore();
    expect(store.offer(testSnapshot(0))).toBe(true);
    expect(store.snapshot()?.seq).toBe(0);
  });

  it("keeps a snapshot with a greater seq", () => {
    const store = createSnapshotStore();
    store.offer(testSnapshot(3));
    expect(store.offer(testSnapshot(4))).toBe(true);
    expect(store.snapshot()?.seq).toBe(4);
  });

  it("drops a snapshot with the same seq", () => {
    const store = createSnapshotStore();
    const first = testSnapshot(5);
    store.offer(first);
    expect(store.offer(testSnapshot(5))).toBe(false);
    expect(store.snapshot()).toBe(first);
  });

  it("drops a snapshot with a smaller seq", () => {
    const store = createSnapshotStore();
    const first = testSnapshot(5);
    store.offer(first);
    expect(store.offer(testSnapshot(4))).toBe(false);
    expect(store.snapshot()).toBe(first);
  });

  it("replaces the snapshot with an authoritative one of a smaller seq", () => {
    const store = createSnapshotStore();
    store.offer(testSnapshot(90));
    store.replace(testSnapshot(2));
    expect(store.snapshot()?.seq).toBe(2);
    expect(store.offer(testSnapshot(3))).toBe(true);
  });

  it("exposes a Solid signal that notifies on every kept snapshot only", () => {
    const store = createSnapshotStore();
    const seen: (number | undefined)[] = [];
    const dispose = createRoot((disposeRoot) => {
      createEffect(() => {
        seen.push(store.snapshot()?.seq);
      });
      return disposeRoot;
    });
    store.offer(testSnapshot(1));
    store.offer(testSnapshot(1));
    store.offer(testSnapshot(2));
    dispose();
    expect(seen).toEqual([undefined, 1, 2]);
  });
});
