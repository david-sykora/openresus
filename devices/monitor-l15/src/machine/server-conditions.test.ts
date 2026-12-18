import { describe, expect, it } from "vitest";

import { powerOn, send, snapshotOf, startMachine } from "./harness.test-support.js";

describe("conditions of the instructor kept by the machine", () => {
  it("starts with the cable connected and no override of the next decision", () => {
    const harness = startMachine();
    expect(snapshotOf(harness).context.cableOk).toBe(true);
    expect(snapshotOf(harness).context.decisionOverride).toBe("auto");
  });

  it("stores the cable condition and the override in the off state and when on", () => {
    const harness = startMachine();
    send(harness, { type: "server.cableFault" });
    send(harness, { type: "server.forceDecision", decision: "shock" });
    expect(snapshotOf(harness).context.cableOk).toBe(false);
    expect(snapshotOf(harness).context.decisionOverride).toBe("shock");
    powerOn(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(snapshotOf(harness).context.cableOk).toBe(false);
    expect(snapshotOf(harness).context.decisionOverride).toBe("shock");
    send(harness, { type: "server.cableOk" });
    send(harness, { type: "server.forceDecision", decision: "auto" });
    expect(snapshotOf(harness).context.cableOk).toBe(true);
    expect(snapshotOf(harness).context.decisionOverride).toBe("auto");
  });

  it("leaves the screen messages and the tones alone", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(3000);
    const before = snapshotOf(harness).context.messages;
    harness.tones.length = 0;
    send(harness, { type: "server.cableFault" });
    send(harness, { type: "server.forceDecision", decision: "noShock" });
    expect(snapshotOf(harness).context.messages).toEqual(before);
    expect(harness.tones).toEqual([]);
  });
});
