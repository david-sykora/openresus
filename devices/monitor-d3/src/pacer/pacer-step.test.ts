import { describe, expect, it } from "vitest";

import {
  conditionsChanged,
  confirmMode,
  pressFourToOne,
  releaseFourToOne,
  setOutput,
  setRate,
  startPacing,
  stopPacing,
} from "./pacer-step.js";
import { READY, inputAt, runningPacer, stoppedPacer } from "./pacer.test-support.js";

import type { PacerConditions } from "./pacer-model.js";

const NO_ECG: PacerConditions = { cable: true, pads: true, ecgValid: false };

describe("MonitorD3 pacer steps", () => {
  it("D3-PAC-028 Start Pacing starts at once with the shown values and sends one report with on: true", () => {
    const step = startPacing(stoppedPacer({ rate: 80, output: 45 }), inputAt(1000));
    expect(step.state.running).toBe(true);
    expect(step.state.startedAtMs).toBe(1000);
    expect(step.effects).toEqual([
      {
        kind: "report",
        atMs: 1000,
        report: {
          on: true,
          rateBpm: 80,
          currentMa: 45,
          mode: "demand",
          paused: false,
          pauseKind: undefined,
        },
      },
    ]);
  });

  it("D3-PAC-027 Start Pacing does nothing while a start condition is missing or pacing runs", () => {
    expect(startPacing(stoppedPacer({}, NO_ECG), inputAt(0)).effects).toEqual([]);
    expect(startPacing(stoppedPacer({}, NO_ECG), inputAt(0)).state.running).toBe(false);
    const running = runningPacer();
    expect(startPacing(running, inputAt(50)).state).toBe(running);
  });

  it("D3-PAC-029 pacing starts at 0 mA, draws its pulse and reports currentMa: 0", () => {
    const step = startPacing(stoppedPacer({ mode: "fixed", output: 0 }), inputAt(0));
    expect(step.state.running).toBe(true);
    expect(step.state.pulses).toHaveLength(1);
    expect(step.effects[0]?.report.currentMa).toBe(0);
  });

  it("D3-PAC-030 Stop Pacing stops at once, keeps the values, and sends one report with on: false", () => {
    const running = runningPacer(0, { rate: 90, output: 60, mode: "fixed" });
    const step = stopPacing(running, "user", 500);
    expect(step.state).toMatchObject({ running: false, rate: 90, output: 60, mode: "fixed" });
    expect(step.effects.map((effect) => effect.report.on)).toEqual([false]);
    expect(step.state.lastStop).toEqual({ cause: "user", atMs: 500 });
    const again = stopPacing(step.state, "user", 600);
    expect(again.effects).toEqual([]);
  });

  it("D3-PAC-030 Start Pacing resumes with the values after a stop", () => {
    const stopped = stopPacing(runningPacer(0, { rate: 90 }), "user", 500).state;
    expect(startPacing(stopped, inputAt(900)).state).toMatchObject({ running: true, rate: 90 });
  });

  it("D3-PAC-053 a change of rate or output while pacing sends one report, and none while stopped", () => {
    const running = runningPacer();
    expect(setRate(running, 75, inputAt(10)).effects).toHaveLength(1);
    expect(setOutput(running, 35, inputAt(10)).effects).toHaveLength(1);
    expect(setRate(stoppedPacer(), 75, inputAt(10)).effects).toEqual([]);
    expect(setOutput(stoppedPacer(), 35, inputAt(10)).effects).toEqual([]);
    expect(setRate(stoppedPacer(), 75, inputAt(10)).state.rate).toBe(75);
  });

  it("D3-PAC-053 a value that does not change, or lies outside its range, sends nothing", () => {
    const running = runningPacer();
    expect(setRate(running, 70, inputAt(10)).effects).toEqual([]);
    expect(setRate(running, 25, inputAt(10)).state).toBe(running);
    expect(setRate(running, 215, inputAt(10)).state).toBe(running);
    expect(setOutput(running, 30, inputAt(10)).effects).toEqual([]);
    expect(setOutput(running, 201, inputAt(10)).state).toBe(running);
    expect(setOutput(running, -1, inputAt(10)).state).toBe(running);
  });

  it("D3-PAC-025 a confirmed mode while pacing sends one report with the new mode and pacing continues", () => {
    const step = confirmMode(runningPacer(), "fixed", inputAt(10));
    expect(step.state).toMatchObject({ mode: "fixed", running: true });
    expect(step.effects.map((effect) => effect.report.mode)).toEqual(["nonDemand"]);
    expect(confirmMode(runningPacer(), "demand", inputAt(10)).effects).toEqual([]);
    expect(confirmMode(stoppedPacer(), "fixed", inputAt(10)).effects).toEqual([]);
  });

  it("D3-PAC-045 Demand Mode confirmed while pacing without a valid cable ECG stops pacing, with no fall back to Fixed Mode", () => {
    const fixed = runningPacer(0, { mode: "fixed" }, NO_ECG);
    const step = confirmMode(fixed, "demand", inputAt(300));
    expect(step.state).toMatchObject({ running: false, mode: "demand" });
    expect(step.state.lastStop).toEqual({ cause: "ecg", atMs: 300 });
    expect(step.effects.map((effect) => [effect.report.on, effect.report.mode])).toEqual([
      [false, "demand"],
    ]);
  });

  it("D3-PAC-033 4:1 pressed while pacing sends paused: true with the quarter rate, and the release paused: false", () => {
    const pressed = pressFourToOne(runningPacer(), inputAt(100));
    expect(pressed.effects.map((effect) => effect.report)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 70, paused: true, pauseKind: "quarterRate" }),
    ]);
    const released = releaseFourToOne(pressed.state, inputAt(200));
    expect(released.effects.map((effect) => effect.report)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 70, paused: false, pauseKind: undefined }),
    ]);
  });

  it("D3-PAC-034 4:1 does nothing while stopped, a second press changes nothing and a release without a hold changes nothing", () => {
    expect(pressFourToOne(stoppedPacer(), inputAt(0)).effects).toEqual([]);
    expect(pressFourToOne(stoppedPacer(), inputAt(0)).state.held).toBe(false);
    const held = pressFourToOne(runningPacer(), inputAt(100)).state;
    expect(pressFourToOne(held, inputAt(150)).effects).toEqual([]);
    expect(releaseFourToOne(runningPacer(), inputAt(100)).effects).toEqual([]);
  });

  it("D3-PAC-034 a 4:1 hold ends when pacing stops and the next start paces at the set rate", () => {
    const held = pressFourToOne(runningPacer(), inputAt(100)).state;
    const stopped = stopPacing(held, "user", 200);
    expect(stopped.state.held).toBe(false);
    expect(stopped.effects[0]?.report).toMatchObject({ on: false, paused: false });
    expect(startPacing(stopped.state, inputAt(300)).state.held).toBe(false);
    expect(releaseFourToOne(stopped.state, inputAt(400)).effects).toEqual([]);
  });

  it("D3-PAC-047 D3-PAC-048 D3-PAC-045 running pacing stops when the cable is unplugged, the pads come off, or the cable ECG is lost in Demand Mode", () => {
    const running = runningPacer();
    const cable = conditionsChanged(running, { ...READY, cable: false }, 400);
    expect(cable.state.lastStop).toEqual({ cause: "padsCable", atMs: 400 });
    const pads = conditionsChanged(running, { ...READY, pads: false }, 400);
    expect(pads.state.lastStop).toEqual({ cause: "pads", atMs: 400 });
    const ecg = conditionsChanged(running, NO_ECG, 400);
    expect(ecg.state.lastStop).toEqual({ cause: "ecg", atMs: 400 });
    for (const step of [cable, pads, ecg]) {
      expect(step.state.running).toBe(false);
      expect(step.effects.map((effect) => effect.report.on)).toEqual([false]);
    }
  });

  it("D3-PAC-047 when the cable and the pads are both lost the cable cause wins, as the status text does", () => {
    const step = conditionsChanged(
      runningPacer(),
      { cable: false, pads: false, ecgValid: false },
      400,
    );
    expect(step.state.lastStop?.cause).toBe("padsCable");
  });

  it("D3-PAC-046 Fixed Mode pacing goes on without the cable ECG and sends nothing", () => {
    const fixed = runningPacer(0, { mode: "fixed" });
    const step = conditionsChanged(fixed, NO_ECG, 400);
    expect(step.state.running).toBe(true);
    expect(step.state.lastStop).toBeUndefined();
    expect(step.effects).toEqual([]);
  });

  it("D3-PAC-050 a condition that is lost while pacing is stopped raises no stop and sends nothing", () => {
    const step = conditionsChanged(stoppedPacer(), { ...READY, cable: false }, 400);
    expect(step.state.lastStop).toBeUndefined();
    expect(step.effects).toEqual([]);
    expect(step.state.conditions.cable).toBe(false);
  });

  it("D3-PAC-051 pacing never resumes by itself when the cause ends", () => {
    const stopped = conditionsChanged(runningPacer(), { ...READY, pads: false }, 400).state;
    const back = conditionsChanged(stopped, READY, 900);
    expect(back.state.running).toBe(false);
    expect(back.effects).toEqual([]);
  });
});
