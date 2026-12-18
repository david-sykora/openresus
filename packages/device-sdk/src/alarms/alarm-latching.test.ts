import { describe, expect, it } from "vitest";

import { acknowledge, clearLatched, deactivate, restore } from "./alarm-latching.js";
import { instanceOf } from "./alarm-state.js";

import type { AlarmSetState, AlarmStatus } from "./alarm-state.js";

function state(...entries: readonly (readonly [string, AlarmStatus])[]): AlarmSetState {
  return {
    instances: entries.map(([id, status]) => ({
      id,
      status,
      priority: "medium",
      conditionSinceMs: 0,
      activeSinceMs: 0,
    })),
  };
}

describe("acknowledgement functions", () => {
  it("acknowledge turns the listed active alarms into acknowledged ones", () => {
    const result = acknowledge(state(["a", "active"], ["b", "active"]), ["a"]);
    expect(instanceOf(result, "a")?.status).toBe("acknowledged");
    expect(instanceOf(result, "b")?.status).toBe("active");
  });

  it("acknowledge leaves pending, latched and deactivated alarms alone", () => {
    const before = state(["p", "pending"], ["l", "latched"], ["d", "deactivated"]);
    expect(acknowledge(before, ["p", "l", "d"])).toEqual(before);
  });

  it("restore turns every acknowledged alarm back into an active one", () => {
    const result = restore(state(["a", "acknowledged"], ["b", "latched"], ["c", "active"]));
    expect(instanceOf(result, "a")?.status).toBe("active");
    expect(instanceOf(result, "b")?.status).toBe("latched");
    expect(instanceOf(result, "c")?.status).toBe("active");
  });

  it("clearLatched removes only the latched alarms", () => {
    const result = clearLatched(state(["a", "latched"], ["b", "active"], ["c", "acknowledged"]));
    expect(result.instances.map((instance) => instance.id)).toEqual(["b", "c"]);
  });

  it("deactivate removes the listed active and acknowledged alarms until their condition ends", () => {
    const result = deactivate(state(["a", "active"], ["b", "acknowledged"], ["c", "active"]), [
      "a",
      "b",
    ]);
    expect(instanceOf(result, "a")?.status).toBe("deactivated");
    expect(instanceOf(result, "b")?.status).toBe("deactivated");
    expect(instanceOf(result, "c")?.status).toBe("active");
  });

  it("deactivate leaves a latched or pending alarm alone", () => {
    const before = state(["l", "latched"], ["p", "pending"]);
    expect(deactivate(before, ["l", "p"])).toEqual(before);
  });

  it("the functions do not change their argument", () => {
    const before = state(["a", "active"]);
    acknowledge(before, ["a"]);
    expect(before.instances[0]?.status).toBe("active");
  });
});
