import { describe, expect, it } from "vitest";

import type { NibpFailureKind } from "@openresus/protocol";

import { armFailure, failNow, observeCuff, pressKey } from "./nibp-commands.js";
import { conditionOfFailure } from "./nibp-ends.js";
import { inputOf, runTo, stepOf } from "./nibp.test-support.js";

import type { NibpConditionKey } from "./nibp-model.js";

const KINDS: readonly (readonly [NibpFailureKind, NibpConditionKey])[] = [
  ["weakPulse", "nibpWeakSignal"],
  ["motion", "nibpExcessiveMotion"],
  ["timeOut", "nibpTimeOut"],
  ["overpressure", "nibpResetForErr"],
  ["airLeak", "nibpAirLeak"],
];

const input = inputOf();

/** A measurement started by the key at 0 s. */
function started(armed?: NibpFailureKind): ReturnType<typeof stepOf> {
  return pressKey(armFailure(stepOf(), armed), input, 0);
}

describe("MonitorD3 NIBP failures", () => {
  it.each(KINDS)(
    "D3-NBP-040 D3-NBP-041 NB11 an armed %s failure is consumed at the result: no value, %s, nibpFailed, no tone, armed cleared",
    (kind, condition) => {
      const step = runTo(started(kind), input, 27_000);
      expect(step.state.phase).toBe("venting");
      expect(step.state.lastResult).toBeUndefined();
      expect(step.state.dashes).toBe(true);
      expect(step.state.condition).toEqual({ key: condition, sinceMs: 27_000 });
      expect(step.effects).toEqual([{ kind: "failed", failure: kind, atMs: 27_000 }]);
      expect(step.armed).toBeUndefined();
      expect(step.state.lastEnd).toMatchObject({ kind: "failed", failure: kind });
    },
  );

  it("D3-NBP-041 the five failure kinds map onto five different conditions", () => {
    expect(new Set(KINDS.map(([kind]) => conditionOfFailure(kind))).size).toBe(5);
  });

  it("D3-NBP-040 an armed failure does not touch a measurement before its result", () => {
    const step = runTo(started("motion"), input, 26_999);
    expect(step.armed).toBe("motion");
    expect(step.effects).toEqual([]);
  });

  it("D3-NBP-041 the cuff empties at 50 mmHg/s after a failure", () => {
    const step = runTo(started("airLeak"), input, 27_000);
    expect(step.state.eventAt).toBe(28_400);
    expect(runTo(step, input, 28_400).state.phase).toBe("idle");
  });

  it("D3-NBP-040 D3-NBP-011 a stop does not consume an armed failure", () => {
    const stopped = pressKey(runTo(started("timeOut"), input, 12_000), input, 12_000);
    expect(stopped.armed).toBe("timeOut");
    expect(stopped.effects).toEqual([]);
    expect(stopped.state.lastEnd?.kind).toBe("stopped");
  });

  it("D3-NBP-040 NB12 failNibpNow in starting, inflating and deflating fails at once with its own kind and clears the armed failure (OQ-2443)", () => {
    for (const atMs of [500, 5000, 15_000]) {
      const step = failNow(runTo(started("timeOut"), input, atMs), input, "motion", atMs);
      // At 0.5 s the cuff is empty already (NB15 in the same frame); later it vents first.
      expect(step.state.phase).toBe(atMs === 500 ? "idle" : "venting");
      expect(step.state.condition).toEqual({ key: "nibpExcessiveMotion", sinceMs: atMs });
      expect(step.effects).toEqual([{ kind: "failed", failure: "motion", atMs }]);
      expect(step.armed).toBeUndefined();
    }
  });

  it("D3-NBP-040 failNibpNow with no armed failure fails the running measurement and leaves nothing armed", () => {
    const step = failNow(runTo(started(), input, 5000), input, "weakPulse", 5000);
    expect(step.armed).toBeUndefined();
    expect(step.state.condition?.key).toBe("nibpWeakSignal");
  });

  it("D3-NBP-040 NB12 failNibpNow while no measurement runs changes nothing, the armed failure included (OQ-2443)", () => {
    const idle = armFailure(stepOf(), "airLeak");
    const step = failNow(idle, input, "motion", 100);
    expect(step.armed).toBe("airLeak");
    expect(step.state).toEqual(idle.state);
    expect(step.effects).toEqual([]);
  });

  it("D3-NBP-040 NB12 failNibpNow while the cuff empties after a result changes nothing", () => {
    const venting = runTo(started(), input, 27_500);
    expect(venting.state.phase).toBe("venting");
    const step = failNow(venting, input, "motion", 27_500);
    expect(step.state).toEqual(venting.state);
    expect(step.effects).toEqual(venting.effects);
  });

  it("D3-NBP-040 NB12 noCuff has no row: failNibpNow there changes nothing", () => {
    const noCuff = inputOf({ patient: { cuffOn: false } });
    const waiting = armFailure(pressKey(stepOf(), noCuff, 0), "motion");
    expect(waiting.state.phase).toBe("noCuff");
    const step = failNow(waiting, noCuff, "timeOut", 4000);
    expect(step.state).toEqual(waiting.state);
    expect(step.armed).toBe("motion");
  });

  it("D3-NBP-043 an armed failure stays armed through a start with the cuff off", () => {
    const noCuff = inputOf({ patient: { cuffOn: false } });
    const step = runTo(pressKey(armFailure(stepOf(), "motion"), noCuff, 0), noCuff, 10_000);
    expect(step.state.condition?.key).toBe("nibpLooseCuff");
    expect(step.armed).toBe("motion");
    expect(step.effects).toEqual([]);
  });

  it("D3-NBP-044 NB14 the cuff taken off during a measurement ends it at once: pressure 0, NIBP Loose Cuff, previous values stay, no action, armed stays", () => {
    const done = runTo(started(), input, 29_000);
    const second = pressKey(armFailure({ ...done, effects: [] }, "overpressure"), input, 30_000);
    const mid = runTo(second, input, 36_000);
    const off = inputOf({ patient: { cuffOn: false } });
    const step = observeCuff(mid, off, 36_500);
    expect(step.state.phase).toBe("idle");
    expect(step.state.condition).toEqual({ key: "nibpLooseCuff", sinceMs: 36_500 });
    expect(step.state.lastResult).toMatchObject({ systolic: 120 });
    expect(step.state.dashes).toBe(false);
    expect(step.effects).toEqual([]);
    expect(step.armed).toBe("overpressure");
  });

  it("D3-NBP-044 the cuff off while no measurement runs gives no text", () => {
    const off = inputOf({ patient: { cuffOn: false } });
    const step = observeCuff(stepOf(), off, 1000);
    expect(step.state.condition).toBeUndefined();
  });

  it("D3-NBP-029 D3-NBP-040 a pulseless snapshot does not consume an armed failure (OQ-2442)", () => {
    const pulseless = inputOf({ patient: { systolic: undefined } });
    const step = runTo(pressKey(armFailure(stepOf(), "motion"), pulseless, 0), pulseless, 27_000);
    expect(step.state.condition?.key).toBe("nibpMeasureFailed");
    expect(step.armed).toBe("motion");
    expect(step.effects).toEqual([]);
  });

  it("D3-NBP-042 a failure text stays after the cuff is empty and until the next start", () => {
    const failed = runTo(started("motion"), input, 40_000);
    expect(failed.state.phase).toBe("idle");
    expect(failed.state.condition?.key).toBe("nibpExcessiveMotion");
    const next = pressKey(failed, input, 41_000);
    expect(next.state.condition).toBeUndefined();
  });
});
