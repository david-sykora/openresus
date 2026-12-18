import { describe, expect, it } from "vitest";

import { failNow, pressStart } from "./nibp-commands.js";
import { nibpDeadline, advanceNibp } from "./nibp-step.js";
import { cuffShownAt, freshStep, inputWith, SECOND } from "./nibp.test-support.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput } from "./nibp-model.js";

/** Starts a manual measurement at a time. */
function started(input: NibpInput, atMs = 0): NibpStep {
  return pressStart(freshStep(), input, atMs);
}

/** The times of the events of a measurement from its start until it is idle again. */
function timeline(step: NibpStep, input: NibpInput): readonly number[] {
  const times: number[] = [];
  let current = step;
  let due = nibpDeadline(current.state);
  while (due !== undefined) {
    times.push(due);
    current = advanceNibp(current, input, due);
    due = nibpDeadline(current.state);
  }
  return times;
}

describe("MonitorB8 NIBP: the timeline of one measurement", () => {
  it("B8-NBP-026 the example 126/81, HR 60, target 135: pump at 1.0 s, 135 mmHg at 6.4 s, steps 125 to 65 of 2.0 s, result at 20.4 s, cuff empty at 21.7 s, to the millisecond", () => {
    const input = inputWith();
    expect(timeline(started(input), input)).toEqual([
      1000, 6400, 8400, 10_400, 12_400, 14_400, 16_400, 18_400, 20_400, 21_700,
    ]);
  });

  it("B8-NBP-020 Cuff 0 shows in the frame of the start and the pump starts 1.0 s later", () => {
    const input = inputWith();
    const step = started(input, 5000);
    expect(step.state.phase).toBe("starting");
    expect(cuffShownAt(step, input, 5000)).toBe(0);
    expect(cuffShownAt(step, input, 5999)).toBe(0);
    expect(advanceNibp(step, input, 5999).state.phase).toBe("starting");
    expect(advanceNibp(step, input, 6000).state.phase).toBe("inflating");
  });

  it("B8-NBP-021 the cuff inflates at 25 mmHg/s: 100 mmHg 4 s after the pump starts, 135 mmHg at the end", () => {
    const input = inputWith();
    const step = started(input);
    expect(cuffShownAt(step, input, 1000)).toBe(0);
    expect(cuffShownAt(step, input, 2000)).toBe(25);
    expect(cuffShownAt(step, input, 5000)).toBe(100);
    expect(cuffShownAt(step, input, 6399)).toBe(135);
    expect(advanceNibp(step, input, 6399).state.phase).toBe("inflating");
    expect(advanceNibp(step, input, 6400).state.phase).toBe("deflating");
  });

  it("B8-NBP-023 B8-NBP-026 Cuff shows the step pressure: 125 from 6.4 s, then 10 mmHg lower every 2.0 s down to 65", () => {
    const input = inputWith();
    const step = started(input);
    const shown = [6400, 8400, 10_400, 12_400, 14_400, 16_400, 18_400, 20_399].map((at) =>
      cuffShownAt(step, input, at),
    );
    expect(shown).toEqual([125, 115, 105, 95, 85, 75, 65, 65]);
  });

  it.each([
    [undefined, 2000],
    [0, 2000],
    [39, 3000],
    [40, 3000],
    [60, 2000],
    [120, 1000],
    [121, 1000],
  ])("B8-NBP-023 at the server heart rate %s the first step is held for %s ms", (hr, hold) => {
    const input = inputWith({ hr });
    const times = timeline(started(input), input);
    expect(times.slice(1, 3)).toEqual([6400, 6400 + hold]);
  });

  it("B8-NBP-023 the hold of a step follows the heart rate at the start of that step", () => {
    const step = started(inputWith({ hr: 60 }));
    const first = advanceNibp(step, inputWith({ hr: 60 }), 6400);
    expect(nibpDeadline(first.state)).toBe(8400);
    const second = advanceNibp(first, inputWith({ hr: 120 }), 8400);
    expect(nibpDeadline(second.state)).toBe(9400);
  });

  it("B8-NBP-025 the steps end at the first step at or below the diastolic - 10: with a diastolic of 80 the end is 70, and 75 is not yet at it", () => {
    const input = inputWith({ diastolic: 80, systolic: 120 });
    const times = timeline(started(input), input);
    expect(times.at(-2)).toBe(20_400);
    expect(advanceNibp(started(input), input, 18_400).state.phase).toBe("deflating");
    expect(advanceNibp(started(input), input, 20_400).state.phase).toBe("venting");
  });

  it("B8-NBP-025 B8-NBP-030 with a null diastolic the steps end at 40 mmHg and the snapshot is pulseless", () => {
    const input = inputWith({ diastolic: undefined });
    const step = started(input);
    const times = timeline(step, input);
    expect(times.at(-2)).toBe(26_400);
    const ended = advanceNibp(step, input, 26_400);
    expect(ended.state.lastEnd?.kind).toBe("pulseless");
    expect(cuffShownAt(step, input, 26_399)).toBe(35);
  });

  it("B8-NBP-013 B8-NBP-025 after the result the cuff empties at 50 mmHg/s from the step pressure: Cuff goes when it reaches 0", () => {
    const input = inputWith();
    const step = started(input);
    expect(cuffShownAt(step, input, 20_400)).toBe(65);
    expect(cuffShownAt(step, input, 21_050)).toBe(33);
    expect(advanceNibp(step, input, 21_699).state.phase).toBe("venting");
    expect(advanceNibp(step, input, 21_700).state.phase).toBe("idle");
    expect(cuffShownAt(step, input, 21_700)).toBeUndefined();
  });
});

describe("MonitorB8 NIBP: the systolic search", () => {
  it("B8-NBP-024 a server systolic above the target - 5 at the end of the inflation re-inflates once after the first step at 25 mmHg/s to the systolic + 30 rounded to 5, then the steps continue", () => {
    const input = inputWith({ systolic: 150 });
    const step = started(input);
    expect(cuffShownAt(step, input, 6400)).toBe(125);
    expect(cuffShownAt(step, input, 8400)).toBe(125);
    expect(cuffShownAt(step, input, 9400)).toBe(150);
    expect(cuffShownAt(step, input, 10_600)).toBe(170);
    expect(timeline(step, input).slice(0, 5)).toEqual([1000, 6400, 8400, 10_600, 12_600]);
  });

  it("B8-NBP-024 the search happens once: after the re-inflation the steps go down without another one", () => {
    const input = inputWith({ systolic: 150 });
    const times = timeline(started(input), input);
    expect(times.filter((time) => time === 8400)).toHaveLength(1);
    expect(times.at(-2)).toBe(32_600);
    expect(times.at(-1)).toBe(34_000);
  });

  it("B8-NBP-024 a systolic equal to the target - 5 does not search", () => {
    const input = inputWith({ systolic: 130 });
    expect(timeline(started(input), input)[2]).toBe(8400);
    expect(cuffShownAt(started(input), input, 8400)).toBe(115);
  });

  it("B8-NBP-024 the searched pressure is at most 280 mmHg", () => {
    const input = inputWith({ systolic: 250, diastolic: 80 });
    const step = started(input);
    expect(cuffShownAt(step, input, 8400)).toBe(125);
    expect(cuffShownAt(step, input, 14_599)).toBe(280);
    expect(cuffShownAt(step, input, 14_600)).toBe(270);
  });
});

describe("MonitorB8 NIBP: the result", () => {
  it("B8-NBP-027 B8-NBP-028 B8-NBP-029 the result is the snapshot of the result frame: displayed values, the mean, the report and the completed tone", () => {
    const early = inputWith();
    const step = started(early);
    const before = advanceNibp(step, early, 20_399);
    expect(before.effects).toEqual([]);
    const late = inputWith({ systolic: 140, diastolic: 90, mean: 100 });
    const after = advanceNibp(before, late, 20_400);
    expect(after.state.lastResult).toEqual({
      systolic: 140,
      diastolic: 90,
      mean: 100,
      atMs: 20_400,
      mode: "manual",
    });
    expect(after.effects).toEqual([
      { kind: "measured", systolic: 140, diastolic: 90, mean: 100, atMs: 20_400 },
      { kind: "done", volume: 3 },
    ]);
  });

  it("B8-NBP-027 the mean is round((systolic + 2 x diastolic) / 3) while the server mean is null", () => {
    const input = inputWith();
    const ended = advanceNibp(started(input), input, 20_400);
    expect(ended.state.lastResult?.mean).toBe(96);
  });

  it("B8-NBP-027 B8-NBP-028 fractional server values are displayed and reported as whole mmHg", () => {
    const input = inputWith({ systolic: 125.6, diastolic: 80.4, mean: 95.5 });
    const ended = advanceNibp(started(input), input, 20_400);
    expect(ended.effects[0]).toEqual({
      kind: "measured",
      systolic: 126,
      diastolic: 80,
      mean: 96,
      atMs: 20_400,
    });
  });

  it("B8-NBP-029 the completed tone carries the Completed NIBP Volume of the settings", () => {
    const input = inputWith({}, { completedVolume: 10 });
    const ended = advanceNibp(started(input), input, 20_400);
    expect(ended.effects.at(-1)).toEqual({ kind: "done", volume: 10 });
  });

  it("B8-NBP-030 a pulseless snapshot (systolic null) gives dashes, Weak pulsation, no tone, no nibpMeasured and no nibpFailed", () => {
    const input = inputWith();
    const step = advanceNibp(started(input), input, 20_399);
    const ended = advanceNibp(step, inputWith({ systolic: undefined }), 20_400);
    expect(ended.effects).toEqual([]);
    expect(ended.state.dashes).toBe(true);
    expect(ended.state.message).toBe("nibpWeakPulsation");
    expect(ended.state.lastEnd).toEqual({ kind: "pulseless", failure: undefined, atMs: 20_400 });
    expect(ended.state.lastResult).toBeUndefined();
  });

  it("B8-NBP-004 the values are dashes before the first result and after a pulseless snapshot, and the result shows them again", () => {
    const input = inputWith();
    expect(freshStep().state.dashes).toBe(true);
    const first = advanceNibp(started(input), input, 21_700);
    expect(first.state.dashes).toBe(false);
  });

  it("B8-NBP-022 the next measurement inflates to the previous systolic + 30 rounded to 5, the first one to the initial pressure", () => {
    const input = inputWith();
    const first = advanceNibp(started(input), input, 21_700);
    const second = pressStart(first, input, 40_000);
    expect(cuffShownAt(second, input, 47_199)).toBe(155);
    expect(timeline(second, input)[1]).toBe(47_200);
  });

  it("B8-NBP-022 B8-SET-125 with Auto Initial Inflate off the first measurement inflates to Init. Pressure: 100 and 250 mmHg", () => {
    const low = inputWith({}, { autoInitialInflate: false, initPressureMmHg: 100 });
    expect(timeline(started(low), low)[1]).toBe(1000 + 4000);
    const high = inputWith({}, { autoInitialInflate: false, initPressureMmHg: 250 });
    expect(timeline(started(high), high)[1]).toBe(1000 + 10_000);
  });

  it("B8-NBP-006 B8-NBP-025 the cuff pressure is a function of the clock: a redraw every 250 ms reads the live value", () => {
    const input = inputWith();
    const step = started(input);
    const readings = [1000, 1250, 1500, 1750, 2000].map((at) => cuffShownAt(step, input, at));
    expect(readings).toEqual([0, 6, 13, 19, 25]);
    expect(SECOND).toBe(1000);
  });
});

describe("MonitorB8 NIBP: cancel", () => {
  it("B8-NBP-013 a cancel while inflating vents from the pressure at 50 mmHg/s, gives no result, no tone and no device action and keeps the previous values", () => {
    const input = inputWith();
    const done = advanceNibp(started(input), input, 21_700);
    const second = pressStart(done, input, 40_000);
    const cancelled = pressStart(advanceNibp(second, input, 43_000), input, 43_000);
    expect(cancelled.state.phase).toBe("venting");
    expect(cancelled.effects).toEqual(done.effects);
    expect(cuffShownAt(cancelled, input, 43_000)).toBe(50);
    expect(cuffShownAt(cancelled, input, 43_500)).toBe(25);
    expect(advanceNibp(cancelled, input, 44_000).state.phase).toBe("idle");
    expect(advanceNibp(cancelled, input, 44_000).state.lastResult).toEqual(done.state.lastResult);
    expect(advanceNibp(cancelled, input, 44_000).state.dashes).toBe(false);
  });

  it("B8-NBP-013 a cancel before the pump starts has no pressure to vent: the cuff is empty in the same frame", () => {
    const input = inputWith();
    const cancelled = pressStart(started(input), input, 500);
    expect(cancelled.state.phase).toBe("idle");
    expect(cancelled.state.lastEnd?.kind).toBe("cancelled");
  });
});

describe("MonitorB8 NIBP: details of the measurement (OQ-1448)", () => {
  it("B8-NBP-024 OQ-1448 the server systolic is read once at the end of the inflation: a change during the first step does not change the searched pressure", () => {
    const input = inputWith({ systolic: 150 });
    const step = advanceNibp(started(input), input, 6400);
    expect(step.state.run?.searchMmHg).toBe(180);
    const later = advanceNibp(step, inputWith({ systolic: 200 }), 8400);
    expect(cuffShownAt(later, input, 8400 + 2200 - 1)).toBe(180);
  });

  it("B8-NBP-024 OQ-1448 after the re-inflation the first step is the searched pressure - 10 and no second search follows", () => {
    const input = inputWith({ systolic: 150 });
    const step = advanceNibp(started(input), input, 10_600);
    expect(step.state.run).toMatchObject({
      stepMmHg: 170,
      searchMmHg: undefined,
      reinflating: false,
    });
  });

  it("B8-NBP-025 OQ-1448 with a diastolic of 5 mmHg the end pressure is 0: the steps stop at 0 mmHg, where the cuff is empty at once", () => {
    const input = inputWith({ diastolic: 5 });
    const times = timeline(started(input), input);
    const end = times.at(-1) ?? 0;
    expect(cuffShownAt(started(input), input, end - 1)).toBe(0);
    const ended = advanceNibp(started(input), input, end);
    expect(ended.state.lastEnd?.kind).toBe("result");
    expect(ended.state.lastResult?.diastolic).toBe(5);
    expect(ended.state.phase).toBe("idle");
  });

  it("B8-NBP-060 OQ-1448 fail now during the 10 s without a cuff is ignored: the table of 04 lists starting, inflating and deflating only", () => {
    const off = inputWith({ cuffOn: false });
    const noCuff = pressStart(freshStep(), off, 0);
    const ignored = failNow(noCuff, off, "motion", 3000);
    expect(ignored.state.phase).toBe("noCuff");
    expect(ignored.effects).toEqual([]);
  });

  it("B8-NBP-022 OQ-1448 a failed or cancelled measurement leaves the systolic of the last result as the base of the next target", () => {
    const input = inputWith();
    const done = advanceNibp(started(input), input, 22_000);
    const failed = advanceNibp(
      pressStart({ ...done, armed: "motion" }, input, 30_000),
      input,
      60_000,
    );
    expect(failed.state.previousSystolic).toBe(126);
    const third = pressStart(failed, input, 70_000);
    expect(third.state.run?.targetMmHg).toBe(155);
  });
});
