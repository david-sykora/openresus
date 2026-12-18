import { describe, expect, it } from "vitest";

import { createTimerHandle } from "./timer-handle.js";

describe("createTimerHandle", () => {
  it("returns a distinct opaque object on every call", () => {
    const first = createTimerHandle();
    const second = createTimerHandle();

    expect(typeof first).toBe("object");
    expect(first).not.toBe(second);
  });

  it("returns a frozen handle that can be used as a map key", () => {
    const handle = createTimerHandle();
    const registry = new Map([[handle, "timer"]]);

    expect(Object.isFrozen(handle)).toBe(true);
    expect(registry.get(handle)).toBe("timer");
  });
});
