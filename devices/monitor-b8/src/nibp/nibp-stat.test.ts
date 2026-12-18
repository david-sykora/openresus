import { describe, expect, it } from "vitest";

import { failNow, pressAuto, pressStart, pressStat } from "./nibp-commands.js";
import { withState } from "./nibp-effects.js";
import { nibpSignalsOf } from "./nibp-signals.js";
import { advanceNibp, nibpDeadline } from "./nibp-step.js";
import { nibpViewOf } from "./nibp-view.js";
import { freshStep, inputWith, MINUTE, SECOND } from "./nibp.test-support.js";

import type { NibpStep } from "./nibp-effects.js";

/** Whether the step started a STAT measurement in this frame: from idle, or from venting with a kept start. */
function startedStat(before: NibpStep["state"]["phase"], step: NibpStep): boolean {
  const entered = before === "idle" || before === "venting";
  return entered && step.state.phase === "starting" && step.state.mode === "stat";
}

/** The start times of the STAT measurements between a step and a time. */
function statStarts(first: NibpStep, untilMs: number, systolic = 105): readonly number[] {
  const input = inputWith({ systolic });
  const starts: number[] = first.state.phase === "starting" ? [0] : [];
  let step = first;
  let due = nibpDeadline(step.state);
  while (due !== undefined && due <= untilMs) {
    const before = step.state.phase;
    step = advanceNibp(step, input, due);
    if (startedStat(before, step)) {
      starts.push(due);
    }
    due = nibpDeadline(step.state);
  }
  return starts;
}

describe("MonitorB8 STAT", () => {
  it("B8-NBP-050 Start STAT starts the first STAT measurement at once and STAT runs for 5 min from its start", () => {
    const input = inputWith();
    const step = pressStat(freshStep(), input, 10 * SECOND);
    expect(step.state.phase).toBe("starting");
    expect(step.state.mode).toBe("stat");
    expect(step.state.stat).toEqual({ startedAt: 10 * SECOND, gapAt: undefined });
    expect(nibpSignalsOf(step.state).stat).toBe(true);
  });

  it("B8-NBP-050 the next STAT measurement starts 4 s after the previous result, the first at 20.4 s, the next at 24.4 s", () => {
    const starts = statStarts(pressStat(freshStep(), inputWith({ systolic: 105 }), 0), 60 * SECOND);
    expect(starts.slice(0, 2)).toEqual([0, 24_400]);
    expect(starts[2]).toBe(24_400 + 20_400 + 4000);
  });

  it("B8-NBP-050 OQ-1454 the 4 s count from a failure, not from the empty cuff: a gap that ends while the cuff still empties is kept and the start follows in the frame the cuff reaches 0", () => {
    const input = inputWith({ systolic: 250, diastolic: 80 });
    const stat = advanceNibp(pressStat(freshStep(), input, 0), input, 14_700);
    expect(stat.state.run?.stepMmHg).toBe(270);
    const failed = failNow(stat, input, "motion", 14_700);
    expect(failed.state.phase).toBe("venting");
    expect(failed.state.stat?.gapAt).toBe(18_700);
    const gap = advanceNibp(failed, input, 18_700);
    expect(gap.state.phase).toBe("venting");
    expect(gap.state.pending).toBe("stat");
    expect(advanceNibp(failed, input, 20_099).state.phase).toBe("venting");
    const next = advanceNibp(failed, input, 20_100);
    expect(next.state.phase).toBe("starting");
    expect(next.state.mode).toBe("stat");
  });

  it("B8-NBP-050 Start STAT cancels a running measurement without a result; the first STAT measurement follows in the frame the cuff is empty", () => {
    const input = inputWith();
    const manual = pressStart(freshStep(), input, 0);
    const during = pressStat(manual, input, 3000);
    expect(during.state.lastEnd?.kind).toBe("cancelled");
    expect(during.state.lastResult).toBeUndefined();
    expect(during.effects).toEqual([]);
    expect(during.state.pending).toBe("stat");
    const next = advanceNibp(during, input, 4000);
    expect(next.state.phase).toBe("starting");
    expect(next.state.mode).toBe("stat");
  });

  it("B8-NBP-051 OQ-1449 after 5 min no new STAT measurement starts: a gap due 1 ms before the end starts one, a gap due at the end does not, and the running one completes", () => {
    const input = inputWith({ systolic: 105 });
    const base = pressStat(freshStep(), input, 0);
    const idle = advanceNibp(base, input, 22_000);
    const before = advanceNibp(
      withState(idle, { stat: { startedAt: 0, gapAt: 299_999 } }),
      input,
      300_000,
    );
    expect(before.state.phase).toBe("starting");
    expect(before.state.mode).toBe("stat");
    expect(before.state.stat).toBeUndefined();
    expect(advanceNibp(before, input, 300_000 + 21_700).state.phase).toBe("idle");
    const at = advanceNibp(
      withState(idle, { stat: { startedAt: 0, gapAt: 300_000 } }),
      input,
      300_000,
    );
    expect(at.state.phase).toBe("idle");
    expect(at.state.stat).toBeUndefined();
  });

  it("B8-NBP-051 while STAT runs NIBP Auto stays on without an automatic start; afterwards the next start is on the grid, at least 30 s after the end", () => {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30 * SECOND);
    const stat = pressStat(auto, input, 100 * SECOND);
    const modes = new Set<string>();
    let step = stat;
    let due = nibpDeadline(step.state);
    while (due !== undefined && due <= 700 * SECOND) {
      step = advanceNibp(step, input, due);
      modes.add(step.state.mode);
      due = nibpDeadline(step.state);
    }
    expect(step.state.stat).toBeUndefined();
    expect(step.state.auto?.lastStartAt).toBe(600 * SECOND);
    expect(modes.has("auto")).toBe(true);
    const during = advanceNibp(stat, input, 399 * SECOND);
    expect(during.state.auto?.lastStartAt).toBe(0);
    expect(nibpSignalsOf(during.state).cycling).toBe(true);
  });

  it("B8-NBP-052 Stop STAT ends STAT and cancels the running measurement; NIBP Auto resumes at once", () => {
    const input = inputWith({ systolic: 105 }, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30 * SECOND);
    const stat = pressStat(auto, input, 100 * SECOND);
    const stopped = pressStat(stat, input, 103 * SECOND);
    expect(stopped.state.stat).toBeUndefined();
    expect(stopped.state.lastEnd?.kind).toBe("cancelled");
    expect(stopped.state.auto?.dueAt).toBe(5 * MINUTE);
  });

  it("B8-NBP-052 NIBP Cancel during STAT ends STAT and cancels the running measurement", () => {
    const input = inputWith();
    const stat = pressStat(freshStep(), input, 0);
    const cancelled = pressStart(stat, input, 3000);
    expect(cancelled.state.stat).toBeUndefined();
    expect(cancelled.state.lastEnd?.kind).toBe("cancelled");
    expect(advanceNibp(cancelled, input, 60 * SECOND).state.phase).toBe("idle");
  });

  it("B8-NBP-053 Start STAT while STAT runs is not offered: the button reads Stop STAT, and a new period starts only after STAT ended", () => {
    const input = inputWith();
    const stat = pressStat(freshStep(), input, 0);
    expect(nibpSignalsOf(stat.state).stat).toBe(true);
    const stopped = pressStat(stat, input, 3000);
    expect(nibpSignalsOf(stopped.state).stat).toBe(false);
    const again = pressStat(advanceNibp(stopped, input, 10 * SECOND), input, 10 * SECOND);
    expect(again.state.stat?.startedAt).toBe(10 * SECOND);
  });

  it("B8-NBP-008 B8-NBP-050 the STAT period is 5 min: the end of STAT is 300 s after its start", () => {
    const input = inputWith();
    const stat = pressStat(freshStep(), input, 0);
    const idle = advanceNibp(stat, input, 22_000);
    const ended = advanceNibp(
      withState(idle, { stat: { startedAt: 0, gapAt: undefined } }),
      input,
      300_000,
    );
    expect(ended.state.stat).toBeUndefined();
    expect(nibpDeadline(idle.state)).toBeLessThanOrEqual(300_000);
  });

  it("B8-NBP-050 OQ-1449 a manual start in a STAT gap is allowed and the gap restarts after its end; a pulseless snapshot and Cuff loose count as ends for the gap", () => {
    const input = inputWith({ systolic: 105 });
    const stat = advanceNibp(pressStat(freshStep(), input, 0), input, 22_000);
    expect(stat.state.stat?.gapAt).toBe(24_400);
    const manual = pressStart(stat, input, 23_000);
    expect(manual.state.mode).toBe("manual");
    expect(manual.state.stat?.gapAt).toBeUndefined();
    const ended = advanceNibp(manual, input, 23_000 + 20_400);
    expect(ended.state.stat?.gapAt).toBe(23_000 + 20_400 + 4000);
    const pulseless = inputWith({ systolic: undefined });
    const dry = advanceNibp(pressStat(freshStep(), pulseless, 0), pulseless, 20_400);
    expect(dry.state.stat?.gapAt).toBe(24_400);
    const off = inputWith({ cuffOn: false });
    const loose = advanceNibp(pressStat(freshStep(), off, 0), off, 10_000);
    expect(loose.state.stat?.gapAt).toBe(14_000);
    expect(loose.state.lastEnd?.kind).toBe("cuffLoose");
  });

  it("B8-NBP-031 no early systolic value shows during STAT: while a STAT measurement deflates the window shows dashes, and later the previous result, never a live value", () => {
    const input = inputWith({ systolic: 105 });
    const first = advanceNibp(pressStat(freshStep(), input, 0), input, 12_000);
    expect(first.state.phase).toBe("deflating");
    expect(nibpViewOf(first.state, 12_000).shown).toBeUndefined();
    const second = advanceNibp(first, inputWith({ systolic: 111, diastolic: 70 }), 30_000);
    expect(second.state.mode).toBe("stat");
    expect(nibpViewOf(second.state, 30_000).shown).toMatchObject({ systolic: 111 });
    const third = advanceNibp(second, inputWith({ systolic: 150, diastolic: 95 }), 35_000);
    expect(third.state.phase).toBe("deflating");
    expect(nibpViewOf(third.state, 35_000).shown).toMatchObject({ systolic: 111, diastolic: 70 });
  });
});
