import { describe, expect, it } from "vitest";

import { armFailure, failNow, observeCuff, pressKey, selectStat } from "./nibp-commands.js";
import { FRESH_NIBP } from "./nibp-model.js";
import { nibpDeadline } from "./nibp-step.js";
import { inputOf, runTo, stepOf } from "./nibp.test-support.js";

import type { NibpStep } from "./nibp-effects.js";

const input = inputOf();
const MIN = 60_000;

/** The session times at which a result was sent, oldest first. */
function resultTimes(step: NibpStep): readonly number[] {
  return step.effects.flatMap((effect) => (effect.kind === "measured" ? [effect.atMs] : []));
}

describe("MonitorD3 NIBP STAT", () => {
  it("D3-NBP-015 NB04 NIBP STAT starts STAT and a measurement at once", () => {
    const step = selectStat(stepOf(), input, 1000);
    expect(step.state.phase).toBe("starting");
    expect(step.state.stat).toEqual({ startedAt: 1000, gapAt: undefined, ending: false });
  });

  it("D3-NBP-015 NB05 NB15 each measurement starts 4 s after the cuff of the previous one is empty", () => {
    const first = runTo(selectStat(stepOf(), input, 0), input, 28_400);
    expect(first.state.stat?.gapAt).toBe(32_400);
    expect(first.state.phase).toBe("idle");
    expect(runTo(first, input, 32_399).state.phase).toBe("idle");
    const second = runTo(first, input, 32_400);
    expect(second.state.phase).toBe("starting");
    expect(second.state.stat?.gapAt).toBeUndefined();
  });

  it("D3-NBP-015 the measurements run back to back for 5 min from the STAT start, then no new start", () => {
    const done = runTo(selectStat(stepOf(), input, 0), input, 6 * MIN);
    // One measurement lasts 28.4 s plus the 4 s gap: starts at 0, 32.4, 64.8 ... last start before 300 s.
    const times = resultTimes(done);
    expect(times[0]).toBe(27_000);
    expect(times[1]).toBe(32_400 + 27_000);
    expect(times.length).toBeGreaterThanOrEqual(9);
    expect(done.state.stat).toBeUndefined();
    expect(done.state.phase).toBe("idle");
  });

  it("D3-NBP-015 NB16 a measurement that runs when the 5 min are over completes and STAT ends with it", () => {
    // Starts at 291.6 s (9 x 32.4 s), still running at 300 s.
    const running = runTo(selectStat(stepOf(), input, 0), input, 5 * MIN);
    expect(running.state.phase).toBe("inflating");
    expect(running.state.stat).toMatchObject({ ending: true, gapAt: undefined });
    const done = runTo(running, input, 5 * MIN + 30_000);
    expect(done.state.stat).toBeUndefined();
    expect(resultTimes(done)).toContain(291_600 + 27_000);
    expect(done.state.phase).toBe("idle");
    expect(nibpDeadline(done.state)).toBeUndefined();
  });

  it("D3-NBP-015 NB16 after STAT the previous mode applies again: Manual gives no automatic start", () => {
    const done = runTo(selectStat(stepOf(), input, 0), input, 10 * MIN);
    expect(nibpDeadline(done.state)).toBeUndefined();
  });

  it("OQ-2444 D3-NBP-015 STAT stops a running measurement without a result and starts at once; the stop sends nothing", () => {
    const running = runTo(pressKey(stepOf(), input, 0), input, 12_000);
    const step = selectStat(running, input, 12_000);
    expect(step.state.phase).toBe("venting");
    expect(step.state.pending).toBe(true);
    expect(step.state.lastResult).toBeUndefined();
    expect(step.effects).toEqual([]);
    const next = runTo(step, input, 12_000 + 3000);
    expect(next.state.phase).toBe("starting");
    expect(next.state.stat?.startedAt).toBe(12_000);
  });

  it("D3-NBP-015 STAT from a start without the cuff: the measurement in noCuff stops and the first STAT measurement starts in the same frame", () => {
    const noCuff = inputOf({ patient: { cuffOn: false } });
    const waiting = pressKey(stepOf(), noCuff, 0);
    const step = selectStat(waiting, noCuff, 3000);
    expect(step.state.phase).toBe("noCuff");
    expect(step.state.stat?.startedAt).toBe(3000);
  });

  it("D3-NBP-015 a result of the STAT starts the 4 s gap and STAT continues after a failure (D3-NBP-042)", () => {
    const armed = armFailure(selectStat(stepOf(), input, 0), "motion");
    const failed = runTo(armed, input, 27_000);
    expect(failed.state.condition?.key).toBe("nibpExcessiveMotion");
    expect(failed.state.stat?.gapAt).toBe(32_400);
    expect(runTo(failed, input, 32_400).state.phase).toBe("starting");
  });

  it("D3-NBP-016 NIBP STAT again ends STAT and stops the running measurement", () => {
    const running = runTo(selectStat(stepOf(), input, 0), input, 12_000);
    const step = selectStat(running, input, 12_000);
    expect(step.state.stat).toBeUndefined();
    expect(step.state.phase).toBe("venting");
    expect(step.state.lastEnd?.kind).toBe("stopped");
    expect(step.state.pending).toBe(false);
    expect(runTo(step, input, 30_000).state.phase).toBe("idle");
  });

  it("D3-NBP-016 NB13 the nibp key during STAT ends STAT and stops the running measurement", () => {
    const running = runTo(selectStat(stepOf(), input, 0), input, 12_000);
    const step = pressKey(running, input, 12_000);
    expect(step.state.stat).toBeUndefined();
    expect(step.state.phase).toBe("venting");
    expect(runTo(step, input, 60_000).state.phase).toBe("idle");
  });

  it("D3-NBP-016 OQ-2439 the nibp key while STAT waits for its next start ends STAT and starts nothing", () => {
    const waiting = runTo(selectStat(stepOf(), input, 0), input, 30_000);
    expect(waiting.state.phase).toBe("idle");
    const step = pressKey(waiting, input, 30_000);
    expect(step.state.stat).toBeUndefined();
    expect(step.state.phase).toBe("idle");
    expect(runTo(step, input, 40_000).state.phase).toBe("idle");
  });

  it("D3-NBP-016 the nibp key while the cuff empties during STAT ends STAT and drops the kept start", () => {
    const venting = runTo(selectStat(stepOf(), input, 0), input, 27_500);
    const step = pressKey(venting, input, 27_500);
    expect(step.state.stat).toBeUndefined();
    expect(step.state.pending).toBe(false);
  });

  it("D3-NBP-015 a series start that falls into STAT is skipped; after STAT the series goes on its schedule (NB16)", () => {
    const five = inputOf({ interval: 1 });
    const series = pressKey(stepOf(), five, 0);
    const stopped = pressKey(runTo(series, five, 12_000), five, 12_000);
    const stat = selectStat(runTo(stopped, five, 20_000), five, 20_000);
    expect(stat.state.series?.dueAt).toBe(MIN);
    const during = runTo(stat, five, MIN + 1);
    expect(during.state.series).toMatchObject({ lastStartAt: MIN, dueAt: 2 * MIN });
    const over = runTo(during, five, 20_000 + 5 * MIN + 30_000);
    expect(over.state.stat).toBeUndefined();
    expect(over.state.series).toBeDefined();
  });

  it("D3-NBP-044 NB14 a cuff taken off during STAT ends the measurement and STAT goes on 4 s later (OQ-2439)", () => {
    const running = runTo(selectStat(stepOf(), input, 0), input, 12_000);
    const off = inputOf({ patient: { cuffOn: false } });
    const step = observeCuff(running, off, 12_000);
    expect(step.state.phase).toBe("idle");
    expect(step.state.stat?.gapAt).toBe(16_000);
    expect(runTo(step, off, 16_000).state.phase).toBe("noCuff");
  });

  it("D3-NBP-040 failNibpNow during STAT fails the running measurement and STAT continues", () => {
    const running = runTo(selectStat(stepOf(), input, 0), input, 12_000);
    const step = failNow(running, input, "timeOut", 12_000);
    expect(step.state.condition?.key).toBe("nibpTimeOut");
    expect(step.state.stat).toBeDefined();
  });

  it("D3-NBP-017 a fresh NIBP has no series and no STAT", () => {
    expect(FRESH_NIBP.series).toBeUndefined();
    expect(FRESH_NIBP.stat).toBeUndefined();
  });
});
