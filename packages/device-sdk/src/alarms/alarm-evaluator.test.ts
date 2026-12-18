import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";

import { AlarmError } from "./alarm-error.js";
import { evaluateAlarms } from "./alarm-evaluator.js";
import { EMPTY_ALARM_STATE, instanceOf } from "./alarm-state.js";

import type { AlarmDefinition, AlarmInput } from "./alarm-evaluator.js";
import type { AlarmPriority } from "./alarm-priority.js";
import type { AlarmInstance, AlarmSetState } from "./alarm-state.js";

const IMMEDIATE: AlarmDefinition = { id: "a", onsetDelayMs: 0, latches: false };
const DELAYED: AlarmDefinition = { id: "d", onsetDelayMs: 5000, latches: false };
const LATCHING: AlarmDefinition = { id: "l", onsetDelayMs: 0, latches: true };

function input(id: string, condition: boolean, extra: Partial<AlarmInput> = {}): AlarmInput {
  return { id, condition, enabled: true, priority: "medium", ...extra };
}

function run(
  definition: AlarmDefinition,
  steps: readonly (readonly [number, AlarmInput])[],
  from: AlarmSetState = EMPTY_ALARM_STATE,
): AlarmSetState {
  return steps.reduce(
    (state, [nowMs, current]) => evaluateAlarms([definition], [current], state, nowMs).state,
    from,
  );
}

function expectInvariants(
  instance: AlarmInstance,
  definitions: readonly AlarmDefinition[],
  previous: AlarmSetState,
): void {
  const definition = definitions.find((candidate) => candidate.id === instance.id);
  if (instance.status !== "pending") {
    expect(instance.activeSinceMs).toBeDefined();
    expect((instance.activeSinceMs ?? 0) - instance.conditionSinceMs).toBeGreaterThanOrEqual(
      definition?.onsetDelayMs ?? 0,
    );
  }
  if (instance.status === "latched") {
    expect(definition?.latches).toBe(true);
    expect(["latched", "active"]).toContain(instanceOf(previous, instance.id)?.status);
  }
  expect(["pending", "active", "latched"]).toContain(instance.status);
}

describe("evaluateAlarms", () => {
  it("a condition that holds starts an alarm in the same evaluation with a delay of 0 ms", () => {
    const state = run(IMMEDIATE, [[1000, input("a", true)]]);
    expect(instanceOf(state, "a")).toEqual({
      id: "a",
      status: "active",
      priority: "medium",
      conditionSinceMs: 1000,
      activeSinceMs: 1000,
    });
  });

  it("an alarm with a delay is pending until the condition has held for the delay", () => {
    const first = run(DELAYED, [[1000, input("d", true)]]);
    expect(instanceOf(first, "d")?.status).toBe("pending");
    const before = run(DELAYED, [[5999, input("d", true)]], first);
    expect(instanceOf(before, "d")?.status).toBe("pending");
    const at = run(DELAYED, [[6000, input("d", true)]], before);
    expect(instanceOf(at, "d")).toMatchObject({ status: "active", activeSinceMs: 6000 });
  });

  it("a false condition while pending returns the alarm to inactive", () => {
    const pending = run(DELAYED, [[1000, input("d", true)]]);
    const gone = run(DELAYED, [[2000, input("d", false)]], pending);
    expect(instanceOf(gone, "d")).toBeUndefined();
    const again = run(DELAYED, [[3000, input("d", true)]], gone);
    expect(instanceOf(again, "d")).toMatchObject({ status: "pending", conditionSinceMs: 3000 });
  });

  it("an input with enabled false removes the alarm in any state", () => {
    const active = run(IMMEDIATE, [[0, input("a", true)]]);
    expect(run(IMMEDIATE, [[1, input("a", true, { enabled: false })]], active).instances).toEqual(
      [],
    );
    const latched = run(LATCHING, [
      [0, input("l", true)],
      [1, input("l", false)],
    ]);
    expect(instanceOf(latched, "l")?.status).toBe("latched");
    expect(run(LATCHING, [[2, input("l", false, { enabled: false })]], latched).instances).toEqual(
      [],
    );
    const pending = run(DELAYED, [[0, input("d", true)]]);
    expect(run(DELAYED, [[1, input("d", true, { enabled: false })]], pending).instances).toEqual(
      [],
    );
  });

  it("an alarm without an input is removed and an input without a definition is ignored", () => {
    const active = run(IMMEDIATE, [[0, input("a", true)]]);
    expect(evaluateAlarms([IMMEDIATE], [], active, 1).state.instances).toEqual([]);
    expect(evaluateAlarms([], [input("x", true)], active, 1).state.instances).toEqual([]);
  });

  it("the same inputs and the same time give the same result", () => {
    const inputs = [input("a", true), input("d", true)];
    const first = evaluateAlarms([IMMEDIATE, DELAYED], inputs, EMPTY_ALARM_STATE, 5);
    const second = evaluateAlarms([IMMEDIATE, DELAYED], inputs, EMPTY_ALARM_STATE, 5);
    expect(second).toEqual(first);
  });

  it("an onset delay below 0 ms throws an AlarmError", () => {
    const bad: AlarmDefinition = { id: "x", onsetDelayMs: -1, latches: false };
    expect(() => evaluateAlarms([bad], [], EMPTY_ALARM_STATE, 0)).toThrow(AlarmError);
    try {
      evaluateAlarms([bad], [], EMPTY_ALARM_STATE, 0);
    } catch (error) {
      // The test inspects the machine-readable code of the error.
      expect(error).toMatchObject({ code: "INVALID_ONSET_DELAY" });
    }
  });

  it("an onset delay of NaN throws an AlarmError", () => {
    const bad: AlarmDefinition = { id: "x", onsetDelayMs: Number.NaN, latches: false };
    expect(() => evaluateAlarms([bad], [], EMPTY_ALARM_STATE, 0)).toThrow(AlarmError);
  });

  it("an active alarm of a latching definition becomes latched when its condition ends", () => {
    const latched = run(LATCHING, [
      [0, input("l", true)],
      [1, input("l", false)],
    ]);
    expect(instanceOf(latched, "l")).toMatchObject({ status: "latched", activeSinceMs: 0 });
  });

  it("an active alarm of a definition that does not latch ends with its condition", () => {
    const state = run(IMMEDIATE, [
      [0, input("a", true)],
      [1, input("a", false)],
    ]);
    expect(state.instances).toEqual([]);
  });

  it("a latched alarm whose condition holds again is the same instance, active again", () => {
    const state = run(LATCHING, [
      [0, input("l", true)],
      [1, input("l", false)],
      [2, input("l", true)],
    ]);
    expect(state.instances).toHaveLength(1);
    expect(instanceOf(state, "l")).toMatchObject({ status: "active", activeSinceMs: 0 });
  });

  it("a latched alarm stays latched while its condition stays false", () => {
    const state = run(LATCHING, [
      [0, input("l", true)],
      [1, input("l", false)],
      [9000, input("l", false)],
    ]);
    expect(instanceOf(state, "l")?.status).toBe("latched");
  });

  it("an acknowledged alarm whose condition ends goes inactive without latching", () => {
    const acknowledged: AlarmSetState = {
      instances: [
        {
          id: "l",
          status: "acknowledged",
          priority: "high",
          conditionSinceMs: 0,
          activeSinceMs: 0,
        },
      ],
    };
    expect(run(LATCHING, [[5, input("l", false)]], acknowledged).instances).toEqual([]);
  });

  it("a deactivated alarm stays removed while its condition holds and ends with it", () => {
    const deactivated: AlarmSetState = {
      instances: [
        {
          id: "a",
          status: "deactivated",
          priority: "medium",
          conditionSinceMs: 0,
          activeSinceMs: 0,
        },
      ],
    };
    const still = run(IMMEDIATE, [[1, input("a", true)]], deactivated);
    expect(instanceOf(still, "a")?.status).toBe("deactivated");
    const ended = run(IMMEDIATE, [[2, input("a", false)]], still);
    expect(ended.instances).toEqual([]);
    const recurrence = run(IMMEDIATE, [[3, input("a", true)]], ended);
    expect(instanceOf(recurrence, "a")).toMatchObject({ status: "active", conditionSinceMs: 3 });
  });

  it("the priority of an instance is the priority of the latest input", () => {
    const first = run(IMMEDIATE, [[0, input("a", true, { priority: "low" })]]);
    expect(instanceOf(first, "a")?.priority).toBe("low");
    const second = run(IMMEDIATE, [[1, input("a", true, { priority: "high" })]], first);
    expect(instanceOf(second, "a")?.priority).toBe("high");
    const third = run(IMMEDIATE, [[2, input("a", true, { priority: "medium" })]], second);
    expect(instanceOf(third, "a")?.priority).toBe("medium");
  });

  it("the ids whose priority rose are listed as escalated", () => {
    const first = evaluateAlarms([IMMEDIATE], [input("a", true)], EMPTY_ALARM_STATE, 0);
    expect(first.escalated).toEqual([]);
    const raised = evaluateAlarms(
      [IMMEDIATE],
      [input("a", true, { priority: "high" })],
      first.state,
      1,
    );
    expect(raised.escalated).toEqual(["a"]);
    const same = evaluateAlarms(
      [IMMEDIATE],
      [input("a", true, { priority: "high" })],
      raised.state,
      2,
    );
    expect(same.escalated).toEqual([]);
    const lowered = evaluateAlarms(
      [IMMEDIATE],
      [input("a", true, { priority: "low" })],
      same.state,
      3,
    );
    expect(lowered.escalated).toEqual([]);
  });

  it("a new alarm and a pending alarm that becomes active are not escalations", () => {
    const started = evaluateAlarms(
      [IMMEDIATE],
      [input("a", true, { priority: "high" })],
      EMPTY_ALARM_STATE,
      0,
    );
    expect(started.escalated).toEqual([]);
    const pending = evaluateAlarms(
      [DELAYED],
      [input("d", true, { priority: "low" })],
      EMPTY_ALARM_STATE,
      0,
    );
    const active = evaluateAlarms(
      [DELAYED],
      [input("d", true, { priority: "high" })],
      pending.state,
      5000,
    );
    expect(active.escalated).toEqual([]);
  });

  it("a raised priority of a latched alarm that ended counts as an escalation", () => {
    const latched = run(LATCHING, [
      [0, input("l", true, { priority: "medium" })],
      [1, input("l", false, { priority: "medium" })],
    ]);
    const raised = evaluateAlarms(
      [LATCHING],
      [input("l", false, { priority: "high" })],
      latched,
      2,
    );
    expect(raised.escalated).toEqual(["l"]);
  });

  it("random condition sequences keep the invariants of the evaluator", () => {
    const rng = createSeededRng(20261121);
    const definitions: readonly AlarmDefinition[] = [IMMEDIATE, DELAYED, LATCHING];
    const priorities: readonly AlarmPriority[] = ["high", "medium", "low"];
    let state = EMPTY_ALARM_STATE;
    let nowMs = 0;
    for (let step = 0; step < 400; step += 1) {
      nowMs += rng.int(0, 3000);
      const inputs = definitions.map((definition) =>
        input(definition.id, rng.next() < 0.5, {
          enabled: rng.next() < 0.9,
          priority: rng.pick(priorities),
        }),
      );
      const previous = state;
      state = evaluateAlarms(definitions, inputs, previous, nowMs).state;
      for (const instance of state.instances) {
        expectInvariants(instance, definitions, previous);
      }
      expect(new Set(state.instances.map((instance) => instance.id)).size).toBe(
        state.instances.length,
      );
    }
  });
});
