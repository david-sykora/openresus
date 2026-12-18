import { describe, expect, it } from "vitest";

import { pressAuto, pressStart, settingsChanged } from "./nibp-commands.js";
import { cycleGridOf, gridAfter, gridAtOrAfter, settleAuto } from "./nibp-schedule.js";
import { nibpSignalsOf } from "./nibp-signals.js";
import { advanceNibp, nibpDeadline } from "./nibp-step.js";
import { freshStep, inputWith, MINUTE, SECOND } from "./nibp.test-support.js";

import type { CycleTimeMin } from "./nibp-constants.js";
import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput } from "./nibp-model.js";
import type { CycleGrid } from "./nibp-schedule.js";

/** A clock time of day: hours, minutes and seconds as milliseconds from 0:00. */
function timeOfDay(hours: number, minutes: number, seconds = 0): number {
  return ((hours * 60 + minutes) * 60 + seconds) * SECOND;
}

/** The grid of a cycle time for a session that starts `offsetMs` after local midnight. */
function gridOf(cycleTimeMin: CycleTimeMin, offsetMs = 0): CycleGrid {
  return cycleGridOf({ ...inputWith({}, { cycleTimeMin }), localOffsetMs: offsetMs });
}

/** The start times of the automatic measurements between a step and a time. */
function autoStarts(first: NibpStep, input: NibpInput, untilMs: number): readonly number[] {
  const starts: number[] = first.state.auto === undefined ? [] : [first.state.auto.lastStartAt];
  let step = first;
  let due = nibpDeadline(step.state);
  while (due !== undefined && due <= untilMs) {
    const before = step.state.auto?.lastStartAt;
    step = advanceNibp(step, input, due);
    const after = step.state.auto?.lastStartAt;
    if (after !== undefined && after !== before) {
      starts.push(after);
    }
    due = nibpDeadline(step.state);
  }
  return starts;
}

describe("MonitorB8 NIBP Auto: the clock grid", () => {
  it("B8-NBP-041 OQ-1455 starting NIBP Auto starts the first measurement at once; a 5 min cycle started at 4:02 follows at 4:05, 4:10 and 4:15", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const first = pressAuto(freshStep(), input, timeOfDay(4, 2));
    expect(first.state.phase).toBe("starting");
    expect(first.state.mode).toBe("auto");
    expect(first.state.auto).toEqual({ lastStartAt: timeOfDay(4, 2), dueAt: timeOfDay(4, 5) });
    expect(autoStarts(first, input, timeOfDay(4, 15))).toEqual([
      timeOfDay(4, 2),
      timeOfDay(4, 5),
      timeOfDay(4, 10),
      timeOfDay(4, 15),
    ]);
  });

  it("B8-NBP-041 B8-SET-120 a 1 min cycle starts at every whole minute of the clock", () => {
    const input = inputWith({}, { cycleTimeMin: 1 });
    const first = pressAuto(freshStep(), input, 0);
    expect(autoStarts(first, input, timeOfDay(0, 4))).toEqual([
      0,
      timeOfDay(0, 1),
      timeOfDay(0, 2),
      timeOfDay(0, 3),
      timeOfDay(0, 4),
    ]);
  });

  it("B8-NBP-041 B8-SET-120 a 2.5 min cycle starts at the multiples of 150 s: 2:30, 5:00, 7:30", () => {
    const input = inputWith({}, { cycleTimeMin: 2.5 });
    const first = pressAuto(freshStep(), input, timeOfDay(0, 1));
    expect(first.state.auto?.dueAt).toBe(timeOfDay(0, 2, 30));
    expect(autoStarts(first, input, timeOfDay(0, 7, 30))).toEqual([
      timeOfDay(0, 1),
      timeOfDay(0, 2, 30),
      timeOfDay(0, 5),
      timeOfDay(0, 7, 30),
    ]);
  });

  it("B8-NBP-041 B8-SET-120 a 4 h cycle started at 1:30 follows at 4:00 and 8:00", () => {
    const input = inputWith({}, { cycleTimeMin: 240 });
    const first = pressAuto(freshStep(), input, timeOfDay(1, 30));
    expect(autoStarts(first, input, timeOfDay(8, 0))).toEqual([
      timeOfDay(1, 30),
      timeOfDay(4, 0),
      timeOfDay(8, 0),
    ]);
  });

  it("B8-NBP-041 the grid helpers: the first grid time after, and at or after, a time", () => {
    expect(gridAfter(timeOfDay(4, 2), gridOf(5))).toBe(timeOfDay(4, 5));
    expect(gridAfter(timeOfDay(4, 5), gridOf(5))).toBe(timeOfDay(4, 10));
    expect(gridAtOrAfter(timeOfDay(4, 5), gridOf(5))).toBe(timeOfDay(4, 5));
    expect(gridAtOrAfter(timeOfDay(4, 5) + 1, gridOf(5))).toBe(timeOfDay(4, 10));
    expect(gridAfter(0, gridOf(240))).toBe(timeOfDay(4, 0));
  });

  it("B8-NBP-041 the grid follows the local time of day, not the age of the session: a session that starts at 14:02:10 gets its 5 min starts at 14:05 and 14:10 local time", () => {
    const origin = timeOfDay(14, 2, 10);
    expect(gridAfter(0, gridOf(5, origin))).toBe(timeOfDay(14, 5) - origin);
    expect(gridAfter(timeOfDay(14, 5) - origin, gridOf(5, origin))).toBe(
      timeOfDay(14, 10) - origin,
    );
    expect(gridAtOrAfter(timeOfDay(14, 5) - origin, gridOf(5, origin))).toBe(
      timeOfDay(14, 5) - origin,
    );
    const input = { ...inputWith({}, { cycleTimeMin: 5 }), localOffsetMs: origin };
    const first = pressAuto(freshStep(), input, 0);
    expect(autoStarts(first, input, timeOfDay(14, 10) - origin).map((at) => at + origin)).toEqual([
      origin,
      timeOfDay(14, 5),
      timeOfDay(14, 10),
    ]);
  });

  it("B8-NBP-045 NIBP Auto is off in a fresh state and cycling reads on only after the start", () => {
    const input = inputWith();
    expect(nibpSignalsOf(freshStep().state).cycling).toBe(false);
    expect(nibpSignalsOf(pressAuto(freshStep(), input, 0).state).cycling).toBe(true);
  });

  it("B8-NBP-007 the bar fill sources: the last automatic start and the next scheduled one are kept", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const step = pressAuto(freshStep(), input, timeOfDay(4, 2));
    expect(step.state.auto).toEqual({ lastStartAt: timeOfDay(4, 2), dueAt: timeOfDay(4, 5) });
  });
});

describe("MonitorB8 NIBP Auto: the 30 s rule", () => {
  /** NIBP Auto with a 5 min cycle started at 0:00 and a manual measurement that ends at `endMs`. */
  function manualEndingAt(endMs: number): NibpStep {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30 * SECOND);
    const manual = pressStart(auto, input, endMs - 21_700);
    return advanceNibp(manual, input, endMs);
  }

  const SLOT = timeOfDay(0, 5);

  it.each([
    [29, SLOT + SECOND],
    [30, SLOT],
    [31, SLOT],
  ])(
    "B8-NBP-042 a measurement that ends %s s before a slot: the next automatic start is at %s",
    (before, expected) => {
      const step = manualEndingAt(SLOT - before * SECOND);
      expect(step.state.auto?.dueAt).toBe(expected);
    },
  );

  it("B8-NBP-042 a start due earlier than 30 s after an end waits for it, and the one after it is on the grid again", () => {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 5 });
    const step = manualEndingAt(SLOT - 29 * SECOND);
    const delayed = advanceNibp(step, input, SLOT + SECOND);
    expect(delayed.state.phase).toBe("starting");
    expect(delayed.state.mode).toBe("auto");
    expect(delayed.state.auto?.dueAt).toBe(timeOfDay(0, 10));
  });

  it("B8-NBP-042 a slot that passes during a measurement is not made up: the next start is the first grid time at least 30 s after the end", () => {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 5 });
    const step = manualEndingAt(SLOT + 16_700);
    expect(step.state.auto?.dueAt).toBe(timeOfDay(0, 10));
    const later = advanceNibp(step, input, timeOfDay(0, 10) - 1);
    expect(later.state.phase).toBe("idle");
    expect(autoStarts(step, input, timeOfDay(0, 10))).toEqual([0, timeOfDay(0, 10)]);
  });

  it("B8-NBP-042 a slot that passes less than 30 s before the end of the measurement goes to the grid after the 30 s too", () => {
    const step = manualEndingAt(SLOT + 29 * SECOND);
    expect(step.state.auto?.dueAt).toBe(timeOfDay(0, 10));
  });

  it("B8-NBP-042 settleAuto: a start ahead and far from the end keeps its time", () => {
    const auto = { lastStartAt: 0, dueAt: SLOT };
    expect(settleAuto(auto, SLOT - 5 * MINUTE, SLOT - 5 * MINUTE, gridOf(5)).dueAt).toBe(SLOT);
    expect(settleAuto(auto, undefined, 0, gridOf(5)).dueAt).toBe(SLOT);
  });
});

describe("MonitorB8 NIBP Auto: cycle change and manual starts", () => {
  it("B8-NBP-043 a change of Cycle Time while NIBP Auto is on applies from the next start on the new grid from the time of the change", () => {
    const five = inputWith({}, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), five, timeOfDay(4, 2)), five, timeOfDay(4, 3));
    const one = inputWith({}, { cycleTimeMin: 1 });
    const changed = settingsChanged(auto, one, five.settings, timeOfDay(4, 3, 20));
    expect(changed.state.auto?.dueAt).toBe(timeOfDay(4, 4));
    expect(changed.state.auto?.lastStartAt).toBe(timeOfDay(4, 2));
    const slower = inputWith({}, { cycleTimeMin: 15 });
    const back = settingsChanged(changed, slower, one.settings, timeOfDay(4, 3, 20));
    expect(back.state.auto?.dueAt).toBe(timeOfDay(4, 15));
  });

  it("B8-NBP-043 a change of Cycle Time while NIBP Auto is off changes no schedule", () => {
    const five = inputWith({}, { cycleTimeMin: 5 });
    const one = inputWith({}, { cycleTimeMin: 1 });
    expect(settingsChanged(freshStep(), one, five.settings, 0).state.auto).toBeUndefined();
  });

  it("B8-NBP-044 a manual start while NIBP Auto is on is allowed when none runs and does not move the grid", () => {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30 * SECOND);
    const manual = pressStart(auto, input, 60 * SECOND);
    expect(manual.state.phase).toBe("starting");
    expect(manual.state.mode).toBe("manual");
    const ended = advanceNibp(manual, input, 60 * SECOND + 21_700);
    expect(ended.state.auto).toEqual({ lastStartAt: 0, dueAt: timeOfDay(0, 5) });
  });

  it("B8-NBP-014 B8-NBP-011 OQ-1449 a start while a measurement runs starts no second one: the key cancels instead, and NIBP Auto Start while one runs starts none now", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const manual = pressStart(freshStep(), input, 0);
    const during = pressAuto(manual, input, 2000);
    expect(during.state.phase).toBe("inflating");
    expect(during.state.mode).toBe("manual");
    expect(during.state.auto).toBeDefined();
    const ended = advanceNibp(during, input, 21_700);
    expect(ended.state.auto?.dueAt).toBe(timeOfDay(0, 5));
  });

  it("B8-NBP-011 NIBP Auto Stop ends cycling and cancels a running automatic measurement; a running manual measurement goes on", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const auto = pressAuto(freshStep(), input, 0);
    const stopped = pressAuto(auto, input, 3000);
    expect(stopped.state.auto).toBeUndefined();
    expect(stopped.state.phase).toBe("venting");
    expect(stopped.state.lastEnd?.kind).toBe("cancelled");
    const idle = advanceNibp(auto, input, 40 * SECOND);
    const manual = pressStart(idle, input, 40 * SECOND);
    const stoppedLater = pressAuto(manual, input, 41 * SECOND);
    expect(stoppedLater.state.auto).toBeUndefined();
    expect(stoppedLater.state.phase).toBe("inflating");
  });

  it("B8-NBP-013 a cancel of an automatic measurement leaves NIBP Auto and its schedule on", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const auto = pressAuto(freshStep(), input, 0);
    const cancelled = pressStart(auto, input, 3000);
    expect(cancelled.state.lastEnd?.kind).toBe("cancelled");
    expect(cancelled.state.auto?.dueAt).toBe(timeOfDay(0, 5));
    expect(advanceNibp(cancelled, input, 4000).state.auto?.dueAt).toBe(timeOfDay(0, 5));
  });

  it("B8-NBP-010 OQ-1454 the keys read Cancel until the result frame and Start from it; a start while the cuff empties is kept and enters starting in the frame the cuff reaches 0", () => {
    const input = inputWith();
    const step = pressStart(freshStep(), input, 0);
    expect(nibpSignalsOf(advanceNibp(step, input, 20_399).state).measuring).toBe(true);
    const result = advanceNibp(step, input, 20_400);
    expect(nibpSignalsOf(result.state).measuring).toBe(false);
    expect(result.state.phase).toBe("venting");
    const kept = pressStart(result, input, 21_000);
    expect(kept.state.phase).toBe("venting");
    expect(kept.state.pending).toBe("manual");
    const next = advanceNibp(kept, input, 21_700);
    expect(next.state.phase).toBe("starting");
    expect(next.state.pending).toBeUndefined();
    expect(nibpDeadline(next.state)).toBe(22_700);
  });

  it("B8-NBP-010 OQ-1454 an NIBP Auto Start while the cuff empties is kept and enters starting in the frame the cuff reaches 0", () => {
    const input = inputWith({}, { cycleTimeMin: 1 });
    const manual = pressStart(freshStep(), input, 39_000);
    const auto = pressAuto(advanceNibp(manual, input, 39_000 + 20_400), input, 59_800);
    expect(auto.state.pending).toBe("auto");
    const ended = advanceNibp(auto, input, 39_000 + 21_700);
    expect(ended.state.mode).toBe("auto");
    expect(ended.state.phase).toBe("starting");
  });
});

describe("MonitorB8 NIBP Auto: a scheduled start in the venting", () => {
  it("B8-NBP-042 OQ-1449 a scheduled start that falls into the venting is not made up: the next start is the first grid time at least 30 s after the empty cuff (the row wins over OQ-1454)", () => {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 1 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30 * SECOND);
    const manual = pressStart(auto, input, 39_000);
    const ended = advanceNibp(manual, input, 60_000);
    expect(ended.state.phase).toBe("venting");
    const settled = advanceNibp(ended, input, 60_700);
    expect(settled.state.phase).toBe("idle");
    expect(settled.state.auto?.dueAt).toBe(timeOfDay(0, 2));
    const starts = autoStarts(settled, input, timeOfDay(0, 2));
    expect(starts).toEqual([0, timeOfDay(0, 2)]);
  });
});
