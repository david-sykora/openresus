import { describe, expect, it } from "vitest";

import { pressKey, aedEntered, aedLeft, settingsChanged } from "./nibp-commands.js";
import {
  advanceSeries,
  pauseSeries,
  regridSeries,
  resumeSeries,
  startSeries,
} from "./nibp-schedule.js";
import { nibpDeadline } from "./nibp-step.js";
import { inputOf, runTo, stepOf } from "./nibp.test-support.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInterval } from "./nibp-settings.js";

const MIN = 60_000;

function resultsOf(step: NibpStep): number {
  return step.effects.filter((effect) => effect.kind === "measured").length;
}

/** Runs a series in 1 min steps; the effects accumulate. */
function runSeries(step: NibpStep, interval: NibpInterval, fromMs: number, toMs: number): NibpStep {
  let current = step;
  for (let at = fromMs; at <= toMs; at += 1000) {
    current = runTo(current, inputOf({ interval }), at);
  }
  return current;
}

describe("MonitorD3 NIBP interval series", () => {
  it("D3-NBP-012 NB01 with Interval 5 min a key press starts the first measurement and the series", () => {
    const input = inputOf({ interval: 5 });
    const step = pressKey(stepOf(), input, 0);
    expect(step.state.phase).toBe("starting");
    expect(step.state.series).toEqual({ lastStartAt: 0, dueAt: 5 * MIN, pausedAt: undefined });
  });

  it("D3-NBP-012 NB01 with Interval Manual a key press gives one measurement and no series", () => {
    const step = pressKey(stepOf(), inputOf(), 0);
    expect(step.state.series).toBeUndefined();
    const done = runTo(step, inputOf(), 60 * MIN);
    expect(resultsOf(done)).toBe(1);
    expect(done.state.phase).toBe("idle");
  });

  it("D3-NBP-012 NB03 each automatic start comes one interval after the start of the previous automatic one: 1 min", () => {
    const input = inputOf({ interval: 1 });
    // A 1 min series: a measurement takes 28.4 s, so each start finds the cuff empty.
    const first = pressKey(stepOf(), input, 0);
    const done = runSeries(first, 1, 1000, 3 * MIN + 1000);
    expect(resultsOf(done)).toBe(3);
    expect(done.state.series?.dueAt).toBe(4 * MIN);
  });

  it("D3-NBP-012 the next start is counted from the start of the previous one, not from its end: 2.5 min", () => {
    const input = inputOf({ interval: 2.5 });
    const first = pressKey(stepOf(), input, 0);
    const second = runTo(first, input, 150_000);
    expect(second.state.phase).toBe("starting");
    expect(second.state.series?.lastStartAt).toBe(150_000);
    expect(nibpDeadline(runTo(second, input, 150_000).state)).toBe(151_000);
  });

  it("D3-NBP-014 a start that falls into a running measurement is skipped and the series goes on its schedule", () => {
    // Interval 1 min, but a measurement of a slow patient (initial pressure 280, HR 40) runs longer.
    const input = inputOf({ interval: 1, initialPressureMmHg: 280, patient: { hr: 40 } });
    const first = pressKey(stepOf(), input, 0);
    const during = runTo(first, input, MIN);
    expect(during.state.phase).toBe("deflating");
    expect(during.state.series).toMatchObject({ lastStartAt: MIN, dueAt: 2 * MIN });
    expect(during.effects).toEqual([]);
    const done = runTo(during, input, 90_000);
    expect(resultsOf(done)).toBe(1);
    const next = runTo(done, input, 2 * MIN);
    expect(next.state.phase).toBe("starting");
  });

  it("OQ-2444 D3-NBP-014 the start while the cuff empties is kept and enters starting in the frame the cuff reaches 0", () => {
    // The measurement ends at 27.0 s and the cuff is empty at 28.4 s: a start due at 28.0 s waits.
    const input = inputOf({ interval: 1 });
    const early = startSeries(0, 1);
    const series = early === undefined ? undefined : { ...early, dueAt: 28_000 };
    const first = pressKey(stepOf(), input, 0);
    const venting = runTo({ ...first, state: { ...first.state, series } }, input, 28_000);
    expect(venting.state.phase).toBe("venting");
    expect(venting.state.pending).toBe(true);
    const after = runTo(venting, input, 28_400);
    expect(after.state.phase).toBe("starting");
    expect(after.state.pending).toBe(false);
    expect(after.state.eventAt).toBe(29_400);
  });

  it("D3-NBP-013 NB13 a key press during an automatic measurement stops it and the series continues", () => {
    const input = inputOf({ interval: 5 });
    const running = runTo(pressKey(stepOf(), input, 0), input, 12_000);
    const stopped = pressKey(running, input, 12_000);
    expect(stopped.state.phase).toBe("venting");
    expect(stopped.state.series).toMatchObject({ dueAt: 5 * MIN });
    expect(runTo(stopped, input, 5 * MIN).state.phase).toBe("starting");
  });

  it("D3-NBP-013 choosing Manual ends the series and a running measurement completes", () => {
    const input = inputOf({ interval: 5 });
    const running = runTo(pressKey(stepOf(), input, 0), input, 12_000);
    const manual = inputOf({ interval: "manual" });
    const step = settingsChanged(running, manual, input.settings, 12_000);
    expect(step.state.series).toBeUndefined();
    expect(runTo(step, manual, 30_000).state.lastResult?.systolic).toBe(120);
    expect(nibpDeadline(runTo(step, manual, 60_000).state)).toBeUndefined();
  });

  it("D3-NBP-013 choosing Manual after the due time of an automatic start that was not handled yet returns", () => {
    const five = inputOf({ interval: 5 });
    const idle = runTo(pressKey(stepOf(), five, 0), five, 299_000);
    const manual = inputOf({ interval: "manual" });
    for (const at of [5 * MIN, 5 * MIN + 5, 7 * MIN]) {
      const step = settingsChanged(idle, manual, five.settings, at);
      // The start was due under the old interval: it happens, and then the series ends.
      expect(step.state.series).toBeUndefined();
      expect(step.state.phase === "starting" || resultsOf(step) > resultsOf(idle)).toBe(true);
      expect(nibpDeadline(runTo(step, manual, at + 60_000).state)).toBeUndefined();
    }
  });

  it("D3-NBP-013 D3-NBP-014 another interval after the due time of an unhandled start counts from that start", () => {
    const five = inputOf({ interval: 5 });
    const idle = runTo(pressKey(stepOf(), five, 0), five, 299_000);
    const ten = inputOf({ interval: 10 });
    const step = settingsChanged(idle, ten, five.settings, 5 * MIN + 5);
    expect(step.state.phase).toBe("starting");
    expect(step.state.series).toMatchObject({ lastStartAt: 5 * MIN, dueAt: 15 * MIN });
  });

  it("OQ-2437 D3-NBP-014 an interval change applies from the next start, counted from the start of the last automatic measurement", () => {
    const five = inputOf({ interval: 5 });
    const idle = runTo(pressKey(stepOf(), five, 0), five, 40_000);
    const ten = inputOf({ interval: 10 });
    const changed = settingsChanged(idle, ten, five.settings, 40_000);
    expect(changed.state.series).toMatchObject({ lastStartAt: 0, dueAt: 10 * MIN });
    const shorter = inputOf({ interval: 1 });
    const back = settingsChanged(changed, shorter, ten.settings, 3 * MIN);
    // 0 + 1 min has passed: the new start is due at once and the series goes on from it.
    expect(back.state.phase).toBe("starting");
    expect(back.state.series).toMatchObject({ lastStartAt: 3 * MIN, dueAt: 4 * MIN });
  });

  it("D3-NBP-014 an interval change with no series only changes the setting", () => {
    const manual = inputOf();
    const step = settingsChanged(stepOf(), inputOf({ interval: 5 }), manual.settings, 1000);
    expect(step.state.series).toBeUndefined();
  });

  it("OQ-2437 D3-NBP-012 a key press with a series on starts a measurement and keeps the schedule", () => {
    const input = inputOf({ interval: 5 });
    const idle = runTo(pressKey(stepOf(), input, 0), input, 40_000);
    const again = pressKey(idle, input, 100_000);
    expect(again.state.phase).toBe("starting");
    expect(again.state.series).toMatchObject({ lastStartAt: 0, dueAt: 5 * MIN });
  });

  it("OQ-2444 D3-NBP-013 an automatic start kept while the cuff empties still runs after Manual is chosen", () => {
    const one = inputOf({ interval: 1 });
    const early = startSeries(0, 1);
    const series = early === undefined ? undefined : { ...early, dueAt: 28_000 };
    const first = pressKey(stepOf(), one, 0);
    const venting = runTo({ ...first, state: { ...first.state, series } }, one, 28_000);
    expect(venting.state.pending).toBe(true);
    const manual = inputOf({ interval: "manual" });
    const changed = settingsChanged(venting, manual, one.settings, 28_100);
    expect(changed.state.series).toBeUndefined();
    expect(changed.state.pending).toBe(true);
    expect(runTo(changed, manual, 28_400).state.phase).toBe("starting");
  });

  it("OQ-2444 D3-NBP-012 a key press while the cuff empties keeps the start and starts the series (OQ-2437)", () => {
    const input = inputOf({ interval: 5 });
    const venting = runTo(pressKey(stepOf(), inputOf(), 0), inputOf(), 27_500);
    const kept = pressKey(venting, input, 27_500);
    expect(kept.state.pending).toBe(true);
    expect(kept.state.series).toMatchObject({ lastStartAt: 27_500 });
    expect(runTo(kept, input, 28_400).state.phase).toBe("starting");
  });

  it("OQ-2444 D3-NBP-012 a second key press while a start is kept keeps it and starts nothing more", () => {
    const input = inputOf({ interval: 5 });
    const venting = runTo(pressKey(stepOf(), inputOf(), 0), inputOf(), 27_500);
    const kept = pressKey(venting, input, 27_500);
    const again = pressKey(kept, input, 27_800);
    expect(again.state.pending).toBe(true);
    expect(again.state.phase).toBe("venting");
    expect(again.state.series).toEqual(kept.state.series);
    expect(runTo(again, input, 28_400).state.phase).toBe("starting");
  });

  it("D3-NBP-052 NB17 entering AED stops a running measurement without result, pauses the series and ends STAT", () => {
    const input = inputOf({ interval: 5 });
    const running = runTo(pressKey(stepOf(), input, 0), input, 12_000);
    const aed = aedEntered(running, input, 12_000);
    expect(aed.state.phase).toBe("venting");
    expect(aed.state.lastResult).toBeUndefined();
    expect(aed.effects).toEqual([]);
    expect(aed.state.series?.pausedAt).toBe(12_000);
    expect(nibpDeadline(runTo(aed, input, 20_000).state)).toBeUndefined();
    expect(runTo(aed, input, 10 * MIN).state.phase).toBe("idle");
  });

  it("D3-NBP-052 NB18 leaving AED the series continues one interval after the AED entry", () => {
    const input = inputOf({ interval: 5 });
    const idle = runTo(pressKey(stepOf(), input, 0), input, 40_000);
    const aed = aedEntered(idle, input, 60_000);
    const left = aedLeft(aed, input, 2 * MIN);
    expect(left.state.series).toMatchObject({ dueAt: 60_000 + 5 * MIN, pausedAt: undefined });
    expect(left.state.phase).toBe("idle");
    expect(runTo(left, input, 60_000 + 5 * MIN).state.phase).toBe("starting");
  });

  it("D3-NBP-052 NB18 leaving AED after that time has passed starts the measurement at once", () => {
    const input = inputOf({ interval: 5 });
    const idle = runTo(pressKey(stepOf(), input, 0), input, 40_000);
    const aed = aedEntered(idle, input, 60_000);
    const left = aedLeft(aed, input, 10 * MIN);
    expect(left.state.phase).toBe("starting");
    expect(left.state.eventAt).toBe(10 * MIN + 1000);
  });

  it("D3-NBP-052 leaving AED with no series changes nothing; with Interval Manual the paused series ends", () => {
    expect(aedLeft(stepOf(), inputOf(), 1000).state).toEqual(stepOf().state);
    const input = inputOf({ interval: 5 });
    const aed = aedEntered(runTo(pressKey(stepOf(), input, 0), input, 40_000), input, 60_000);
    expect(aedLeft(aed, inputOf(), 2 * MIN).state.series).toBeUndefined();
  });

  it("D3-NBP-012 the series helpers: start, advance, regrid, pause and resume", () => {
    expect(startSeries(0, "manual")).toBeUndefined();
    const series = startSeries(1000, 2.5);
    expect(series).toEqual({ lastStartAt: 1000, dueAt: 151_000, pausedAt: undefined });
    if (series === undefined) {
      throw new Error("the series must exist");
    }
    expect(advanceSeries(series, 2.5)).toMatchObject({ lastStartAt: 151_000, dueAt: 301_000 });
    expect(advanceSeries(series, "manual")).toBeUndefined();
    expect(regridSeries(series, 5, 0)?.dueAt).toBe(301_000);
    expect(regridSeries(series, "manual", 0)).toBeUndefined();
    expect(regridSeries(undefined, 5, 0)).toBeUndefined();
    expect(pauseSeries(undefined, 5)).toBeUndefined();
    const paused = pauseSeries(series, 5000);
    expect(pauseSeries(paused, 9000)?.pausedAt).toBe(5000);
    expect(resumeSeries(series, 2.5, 1)).toBe(series);
    expect(resumeSeries(undefined, 2.5, 1)).toBeUndefined();
  });
});
