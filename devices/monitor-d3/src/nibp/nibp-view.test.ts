import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { pressKey, selectStat } from "./nibp-commands.js";
import { FRESH_NIBP } from "./nibp-model.js";
import {
  NIBP_INTERVALS,
  initialNibpSettings,
  intervalMsOf,
  nibpSettingsAfterCategory,
} from "./nibp-settings.js";
import { nibpFactsOfState, nibpStatusOf } from "./nibp-signals.js";
import { cuffPressureOf, modeTextOf, nibpViewOf } from "./nibp-view.js";
import { inputOf, runTo, stepOf } from "./nibp.test-support.js";

const input = inputOf();

/** The wall clock is ahead of the session clock: a result at 27 s was at 16:08:27. */
const WALL_OFFSET_MS = Date.UTC(2020, 7, 14, 16, 8, 0);

describe("MonitorD3 NIBP view and facts", () => {
  it("D3-NBP-002 before the first result: no value, no time, the prompt, mode Manual and no Cuff", () => {
    expect(nibpViewOf(FRESH_NIBP, input.settings, 1000, WALL_OFFSET_MS)).toEqual({
      shown: undefined,
      modeText: "manual",
      resultEpochMs: undefined,
      prompt: true,
      cuffMmHg: undefined,
    });
  });

  it("D3-NBP-001 D3-NBP-002 OQ-2440 a result shows its values and the wall clock time of its end and the prompt goes", () => {
    const done = runTo(pressKey(stepOf(), input, 0), input, 27_000);
    expect(nibpViewOf(done.state, input.settings, 27_000, WALL_OFFSET_MS)).toMatchObject({
      shown: { systolic: 120, diastolic: 80, mean: 93 },
      resultEpochMs: 27_000 + WALL_OFFSET_MS,
      prompt: false,
      cuffMmHg: 70,
    });
    expect(nibpViewOf(done.state, input.settings, 28_400, WALL_OFFSET_MS).cuffMmHg).toBe(0);
    expect(
      nibpViewOf(runTo(done, input, 28_400).state, input.settings, 28_400, WALL_OFFSET_MS).cuffMmHg,
    ).toBeUndefined();
  });

  it("D3-NBP-003 while measuring Cuff shows the live pressure: Cuff 0 at the start, rising at 20 mmHg/s, the step pressure while deflating", () => {
    const step = pressKey(stepOf(), input, 0);
    expect(cuffPressureOf(step.state, 0)).toBe(0);
    const inflating = runTo(step, input, 5000);
    expect(cuffPressureOf(inflating.state, 5000)).toBe(80);
    expect(cuffPressureOf(inflating.state, 5250)).toBe(85);
    expect(cuffPressureOf(runTo(step, input, 9000).state, 9000)).toBe(150);
  });

  it("D3-NBP-003 the previous values stay shown while the next measurement runs", () => {
    const done = runTo(pressKey(stepOf(), input, 0), input, 28_400);
    const again = pressKey(done, input, 40_000);
    expect(nibpViewOf(again.state, input.settings, 41_000, WALL_OFFSET_MS).shown).toEqual({
      systolic: 120,
      diastolic: 80,
      mean: 93,
    });
  });

  it("D3-NBP-029 D3-NBP-041 after a failure or a pulseless snapshot no value shows and the time of the last result stays", () => {
    const done = runTo(pressKey(stepOf(), input, 0), input, 28_400);
    const pulseless = inputOf({ patient: { systolic: undefined } });
    const failed = runTo(pressKey(done, pulseless, 40_000), pulseless, 70_000);
    expect(nibpViewOf(failed.state, input.settings, 70_000, WALL_OFFSET_MS)).toMatchObject({
      shown: undefined,
      resultEpochMs: 27_000 + WALL_OFFSET_MS,
      prompt: false,
    });
  });

  it("D3-NBP-005 OQ-2437 the mode text is Manual, Auto while Interval is not Manual, STAT while STAT runs", () => {
    expect(modeTextOf(FRESH_NIBP, inputOf().settings)).toBe("manual");
    expect(modeTextOf(FRESH_NIBP, inputOf({ interval: 2.5 }).settings)).toBe("auto");
    const stat = selectStat(stepOf(), inputOf({ interval: 5 }), 0);
    expect(modeTextOf(stat.state, inputOf({ interval: 5 }).settings)).toBe("stat");
    const over = runTo(stat, inputOf({ interval: 5 }), 6 * 60_000);
    expect(modeTextOf(over.state, inputOf({ interval: 5 }).settings)).toBe("auto");
  });

  it("D3-NBP-004 the unit is always mmHg: the settings carry no unit", () => {
    expect(Object.keys(input.settings).sort()).toEqual(["initialPressureMmHg", "interval"]);
  });

  it("D3-NBP-050 the status reports measuring and the interval in minutes, 2.5 included, null for Manual", () => {
    const running = pressKey(stepOf(), inputOf({ interval: 2.5 }), 0);
    expect(nibpStatusOf(running.state, inputOf({ interval: 2.5 }).settings)).toEqual({
      measuring: true,
      intervalMin: 2.5,
    });
    expect(nibpStatusOf(FRESH_NIBP, input.settings)).toEqual({
      measuring: false,
      intervalMin: null,
    });
    const venting = runTo(pressKey(stepOf(), input, 0), input, 27_500);
    expect(nibpStatusOf(venting.state, input.settings).measuring).toBe(false);
  });

  it("D3-NBP-011 the facts: measuring, the last result, the condition and its start time, how the last one ended", () => {
    expect(nibpFactsOfState(FRESH_NIBP)).toEqual({
      measuring: false,
      lastResult: undefined,
      valuesShown: false,
      condition: undefined,
      lastEnd: undefined,
    });
    const noCuff = inputOf({ patient: { cuffOn: false } });
    const loose = runTo(pressKey(stepOf(), noCuff, 0), noCuff, 10_000);
    expect(nibpFactsOfState(loose.state)).toMatchObject({
      measuring: false,
      condition: { key: "nibpLooseCuff", sinceMs: 10_000 },
      lastEnd: { kind: "cuffLoose" },
    });
    const done = runTo(pressKey(stepOf(), input, 0), input, 27_000);
    expect(nibpFactsOfState(done.state)).toMatchObject({
      valuesShown: true,
      lastResult: { systolic: 120 },
      lastEnd: { kind: "result" },
    });
  });

  it("D3-SET-140 D3-NBP-031 the settings start from the profile's Interval and the factory pressure of the category", () => {
    expect(initialNibpSettings(monitorD3FactoryProfile)).toEqual({
      interval: "manual",
      initialPressureMmHg: 160,
    });
    const ped = {
      ...monitorD3FactoryProfile,
      general: { ...monitorD3FactoryProfile.general, patientCategory: "pediatric" as const },
    };
    expect(initialNibpSettings(ped).initialPressureMmHg).toBe(140);
    expect(
      initialNibpSettings({ ...monitorD3FactoryProfile, nibp: { interval: 2.5 } }).interval,
    ).toBe(2.5);
  });

  it("D3-NBP-031 a category change returns Initial Pressure to the factory value of the category and keeps Interval", () => {
    const changed = nibpSettingsAfterCategory(
      { interval: 5, initialPressureMmHg: 200 },
      "pediatric",
    );
    expect(changed).toEqual({ interval: 5, initialPressureMmHg: 140 });
    expect(nibpSettingsAfterCategory(changed, "adult").initialPressureMmHg).toBe(160);
  });

  it("D3-NBP-051 Interval lists Manual and the fifteen intervals in order", () => {
    expect(NIBP_INTERVALS).toEqual([
      "manual",
      1,
      2,
      2.5,
      3,
      5,
      10,
      15,
      20,
      30,
      60,
      90,
      120,
      180,
      240,
      480,
    ]);
    expect(intervalMsOf("manual")).toBeUndefined();
    expect(intervalMsOf(2.5)).toBe(150_000);
  });
});
