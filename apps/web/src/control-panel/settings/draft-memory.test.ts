import { describe, expect, it } from "vitest";

import { NO_DRAFT_MEMORY, createDraftMemory } from "./draft-memory.js";

describe("draft memory", () => {
  it("ST-05 peeks at the latest draft of an editor that is gone and ignores the draft of a live editor", () => {
    const memory = createDraftMemory();
    const live = Symbol("live");
    const gone = Symbol("gone");
    const alsoGone = Symbol("also gone");
    expect(memory.peek("device-1")).toBeUndefined();
    memory.remember("device-1", live, { profileId: "factory", draft: { a: 1 } });
    expect(memory.peek("device-1")).toBeUndefined();
    memory.remember("device-1", gone, { profileId: "als-training", draft: { b: 2 } });
    memory.remember("device-1", alsoGone, { profileId: "aed-training", draft: { c: 3 } });
    memory.remember("device-2", gone, { profileId: "factory", draft: { d: 4 } });
    memory.release(gone);
    memory.release(alsoGone);
    memory.release(Symbol("never wrote"));
    expect(memory.peek("device-1")?.profileId).toBe("aed-training");
    expect(memory.peek("device-1")?.profileId).toBe("aed-training");
    memory.release(live);
    memory.remember("device-1", live, { profileId: "factory", draft: { a: 5 } });
    expect(memory.peek("device-1")?.profileId).toBe("aed-training");
  });

  it("ST-05 forgets only the draft of the editor that asks", () => {
    const memory = createDraftMemory();
    const left = Symbol("left");
    const right = Symbol("right");
    memory.remember("device-1", left, { profileId: "factory", draft: { a: 1 } });
    memory.remember("device-1", right, { profileId: "als-training", draft: { b: 2 } });
    memory.remember("device-1", left, undefined);
    memory.release(left);
    memory.release(right);
    expect(memory.peek("device-1")?.profileId).toBe("als-training");
    memory.remember("device-1", right, undefined);
    expect(memory.peek("device-1")).toBeUndefined();
  });

  it("ST-05 hands a draft to the editor that adopts it, once, and the new owner forgets it", () => {
    const memory = createDraftMemory();
    const gone = Symbol("gone");
    const next = Symbol("next");
    memory.remember("device-1", gone, { profileId: "factory", draft: { a: 1 } });
    memory.release(gone);
    expect(memory.adopt("device-1", next)).toEqual({ profileId: "factory", draft: { a: 1 } });
    expect(memory.adopt("device-1", Symbol("second"))).toBeUndefined();
    expect(memory.adopt("device-2", next)).toBeUndefined();
    memory.remember("device-1", next, undefined);
    memory.release(next);
    expect(memory.peek("device-1")).toBeUndefined();
  });

  it("ST-05 keeps nothing outside a run screen", () => {
    const owner = Symbol("owner");
    NO_DRAFT_MEMORY.remember("device-1", owner, { profileId: "factory", draft: {} });
    NO_DRAFT_MEMORY.release(owner);
    expect(NO_DRAFT_MEMORY.peek("device-1")).toBeUndefined();
    expect(NO_DRAFT_MEMORY.adopt("device-1", owner)).toBeUndefined();
  });
});
