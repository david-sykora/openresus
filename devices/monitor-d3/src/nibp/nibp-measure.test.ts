import { describe, expect, it } from "vitest";

import { failNow, pressKey } from "./nibp-commands.js";
import { pressureAt } from "./nibp-cuff.js";
import { beginMeasurement } from "./nibp-measure.js";
import { FRESH_NIBP, isMeasuring } from "./nibp-model.js";
import { cuffPressureOf } from "./nibp-view.js";
import { inputOf, runTo, stepOf } from "./nibp.test-support.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput } from "./nibp-model.js";

/** A measurement started at 0 s on the patient of D3-NBP-025, run to a time. */
function measured(atMs: number, input: NibpInput = inputOf()): NibpStep {
  return runTo(beginMeasurement(stepOf(), input, 0), input, atMs);
}

const cuffAt = (step: NibpStep, atMs: number): number =>
  Math.round(pressureAt(step.state.cuff, atMs));

describe("MonitorD3 NIBP measurement timeline", () => {
  it("D3-NBP-020 NB01 the start shows Cuff 0 in the frame of the start and the pump follows 1.0 s later", () => {
    const input = inputOf();
    const started = beginMeasurement(stepOf(), input, 5000);
    expect(started.state.phase).toBe("starting");
    expect(isMeasuring(started.state)).toBe(true);
    expect(pressureAt(started.state.cuff, 5000)).toBe(0);
    expect(started.state.eventAt).toBe(6000);
    expect(runTo(started, input, 5999).state.phase).toBe("starting");
    expect(runTo(started, input, 6000).state.phase).toBe("inflating");
  });

  it("D3-NBP-021 NB07 the cuff inflates at 20 mmHg/s to the initial pressure of the settings", () => {
    const inflating = measured(5000);
    expect(inflating.state.phase).toBe("inflating");
    expect(cuffAt(inflating, 5000)).toBe(80);
    expect(inflating.state.eventAt).toBe(9000);
    const ped = measured(1000, inputOf({ initialPressureMmHg: 140 }));
    expect(ped.state.eventAt).toBe(8000);
  });

  it("D3-NBP-025 NB08 NB09 NB10 the example: inflation 1.0 to 9.0 s, steps of 2.0 s, result at 27.0 s, cuff empty at 28.4 s", () => {
    const input = inputOf();
    expect(measured(8999).state.phase).toBe("inflating");
    const deflating = measured(9000);
    expect(deflating.state.phase).toBe("deflating");
    expect(cuffAt(deflating, 9000)).toBe(150);
    expect(cuffAt(measured(10_999), 10_999)).toBe(150);
    expect(cuffAt(measured(11_000), 11_000)).toBe(140);
    expect(cuffAt(measured(25_000), 25_000)).toBe(70);
    expect(measured(26_999).state.phase).toBe("deflating");
    const result = measured(27_000, input);
    expect(result.state.phase).toBe("venting");
    expect(isMeasuring(result.state)).toBe(false);
    expect(result.state.lastResult).toEqual({
      systolic: 120,
      diastolic: 80,
      mean: 93,
      atMs: 27_000,
    });
    expect(result.state.eventAt).toBe(28_400);
    expect(measured(28_399).state.phase).toBe("venting");
    expect(measured(28_400).state.phase).toBe("idle");
    expect(cuffAt(measured(28_400), 28_400)).toBe(0);
  });

  it("D3-NBP-026 D3-NBP-027 D3-NBP-028 NB10 the result sends nibpMeasured with the displayed values and plans the tone once", () => {
    const result = measured(27_000);
    expect(result.effects).toEqual([
      { kind: "measured", systolic: 120, diastolic: 80, mean: 93, atMs: 27_000 },
      { kind: "done" },
    ]);
    expect(result.state.dashes).toBe(false);
    expect(measured(60_000).effects).toHaveLength(2);
  });

  it("D3-NBP-026 the values are a snapshot of the moment of the result, not of the start", () => {
    const input = inputOf();
    const early = runTo(beginMeasurement(stepOf(), input, 0), input, 10_000);
    const later = inputOf({ patient: { systolic: 118, mean: undefined } });
    const done = runTo(early, later, 27_000);
    expect(done.state.lastResult).toMatchObject({ systolic: 118, diastolic: 80, mean: 93 });
  });

  it("D3-NBP-024 the deflation ends at the first step at or below the diastolic minus 10: diastolic 81 still ends at the step 70, 79 only at 60", () => {
    const at81 = inputOf({ patient: { diastolic: 81 } });
    expect(measured(27_000, at81).state.phase).toBe("venting");
    expect(measured(26_999, at81).state.phase).toBe("deflating");
    const at79 = inputOf({ patient: { diastolic: 79 } });
    expect(measured(27_000, at79).state.phase).toBe("deflating");
    expect(measured(29_000, at79).state.phase).toBe("venting");
  });

  it("D3-NBP-024 the deflation ends at 40 mmHg while the diastolic is null", () => {
    const input = inputOf({ patient: { diastolic: undefined, systolic: 120 } });
    const done = measured(9000 + 2000 * 12 - 1, input);
    expect(done.state.phase).toBe("deflating");
    expect(measured(9000 + 2000 * 12, input).state.phase).toBe("venting");
    expect(measured(9000 + 2000 * 12, input).state.lastResult).toBeUndefined();
  });

  it("D3-NBP-022 NB09 a systolic at the initial pressure minus 10 re-inflates once after the first step to systolic + 30 rounded up", () => {
    const input = inputOf({ patient: { systolic: 150, diastolic: 80 } });
    const first = measured(9000, input);
    expect(cuffAt(first, 9000)).toBe(150);
    const reinflating = measured(11_000, input);
    expect(reinflating.state.run?.reinflating).toBe(true);
    expect(cuffAt(reinflating, 12_000)).toBe(170);
    expect(reinflating.state.eventAt).toBe(12_500);
    const second = measured(12_500, input);
    expect(second.state.phase).toBe("deflating");
    expect(cuffAt(second, 12_500)).toBe(170);
    expect(second.state.run?.searchMmHg).toBeUndefined();
    expect(measured(14_500, input).state.run?.stepMmHg).toBe(160);
  });

  it("D3-NBP-022 a systolic one below the limit (149 for 160) does not re-inflate", () => {
    const input = inputOf({ patient: { systolic: 149 } });
    expect(measured(11_000, input).state.run?.reinflating).toBe(false);
    expect(cuffAt(measured(11_000, input), 11_000)).toBe(140);
  });

  it("D3-NBP-022 the re-inflation never passes 210 mmHg for Ped", () => {
    const input = inputOf({
      category: "pediatric",
      initialPressureMmHg: 210,
      patient: { systolic: 205, diastolic: 80 },
    });
    const reinflating = measured(1000 + 10_500 + 2000, input);
    expect(reinflating.state.run?.searchMmHg).toBe(210);
  });

  it("D3-NBP-023 the hold of a step follows the heart rate read at the step", () => {
    const fast = inputOf({ patient: { hr: 120 } });
    expect(measured(9000 + 1000, fast).state.run?.stepMmHg).toBe(140);
    const slow = inputOf({ patient: { hr: 39 } });
    expect(measured(9000 + 2999, slow).state.run?.stepMmHg).toBe(150);
    expect(measured(9000 + 3000, slow).state.run?.stepMmHg).toBe(140);
  });

  it("D3-NBP-043 NB02 NB06 a start with the cuff off keeps Cuff 0 for 10 s, then the measurement ends with NIBP Loose Cuff and no action", () => {
    const input = inputOf({ patient: { cuffOn: false } });
    const waiting = measured(9999, input);
    expect(waiting.state.phase).toBe("noCuff");
    expect(isMeasuring(waiting.state)).toBe(true);
    expect(cuffAt(waiting, 9999)).toBe(0);
    const ended = measured(10_000, input);
    expect(ended.state.phase).toBe("idle");
    expect(ended.state.condition).toEqual({ key: "nibpLooseCuff", sinceMs: 10_000 });
    expect(ended.effects).toEqual([]);
    expect(ended.state.lastResult).toBeUndefined();
  });

  it("D3-NBP-029 NB10 a pulseless snapshot at the result: no value, NIBP Measure Failed, no tone, no action", () => {
    const input = inputOf({ patient: { systolic: undefined } });
    const done = measured(27_000, input);
    expect(done.state.phase).toBe("venting");
    expect(done.state.dashes).toBe(true);
    expect(done.state.condition?.key).toBe("nibpMeasureFailed");
    expect(done.effects).toEqual([]);
    expect(done.state.lastEnd?.kind).toBe("pulseless");
  });

  it("D3-NBP-042 the start of the next measurement removes the condition of the last one", () => {
    const input = inputOf({ patient: { diastolic: undefined, systolic: undefined } });
    const failed = measured(60_000, input);
    expect(failed.state.condition).toBeDefined();
    const again = beginMeasurement(failed, inputOf(), 60_000);
    expect(again.state.condition).toBeUndefined();
  });

  it("OQ-2444 a measurement has ended in the frame of its result, failure and stop: it no longer runs, Cuff shows until the cuff is empty", () => {
    const input = inputOf();
    const result = measured(27_000);
    expect(isMeasuring(result.state)).toBe(false);
    expect(cuffPressureOf(result.state, 27_700)).toBe(35);
    const stopped = pressKey(measured(12_000), input, 12_000);
    expect(isMeasuring(stopped.state)).toBe(false);
    expect(stopped.state.phase).toBe("venting");
    expect(cuffPressureOf(stopped.state, 12_500)).toBeGreaterThan(0);
    const failed = failNow(measured(12_000), input, "motion", 12_000);
    expect(isMeasuring(failed.state)).toBe(false);
    expect(cuffPressureOf(runTo(failed, input, 29_000).state, 29_000)).toBeUndefined();
  });

  it("D3-NBP-002 D3-NBP-011 a fresh NIBP has no result, nothing running and an empty cuff", () => {
    expect(FRESH_NIBP.lastResult).toBeUndefined();
    expect(isMeasuring(FRESH_NIBP)).toBe(false);
    expect(pressureAt(FRESH_NIBP.cuff, 100)).toBe(0);
  });
});
