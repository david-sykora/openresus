import { describe, expect, it } from "vitest";

import { pacerAlarmFactsOf } from "./pacer-alarm-facts.js";
import { conditionsChanged, confirmMode, startPacing, stopPacing } from "./pacer-step.js";
import { READY, inputAt, runningPacer, stoppedPacer } from "./pacer.test-support.js";

import type { PacerConditions, PacerState } from "./pacer-model.js";

const NO_ECG: PacerConditions = { cable: true, pads: true, ecgValid: false };

/** The ids of the facts of a state. */
function ids(state: PacerState): readonly string[] {
  return pacerAlarmFactsOf(state).map((fact) => fact.id);
}

describe("MonitorD3 pacer alarm facts", () => {
  it("D3-PAC-049 there are no facts on a new entry, while pacing runs or after Stop Pacing", () => {
    expect(ids(stoppedPacer())).toEqual([]);
    expect(ids(runningPacer())).toEqual([]);
    expect(ids(stopPacing(runningPacer(), "user", 100).state)).toEqual([]);
  });

  it("D3-PAC-047 the pads cable unplugged while pacing raises padsCableOff with the time of the interruption, and it ends when the cable is plugged in", () => {
    const stopped = conditionsChanged(runningPacer(), { ...READY, cable: false }, 700).state;
    expect(pacerAlarmFactsOf(stopped)).toEqual([{ id: "padsCableOff", raisedAtMs: 700 }]);
    const back = conditionsChanged(stopped, READY, 900).state;
    expect(ids(back)).toEqual([]);
  });

  it("D3-PAC-048 the pads off while pacing raise padsOff and pacerStoppedAbnormally, in the order of the ids, with the same time", () => {
    const stopped = conditionsChanged(runningPacer(), { ...READY, pads: false }, 700).state;
    expect(pacerAlarmFactsOf(stopped)).toEqual([
      { id: "padsOff", raisedAtMs: 700 },
      { id: "pacerStoppedAbnormally", raisedAtMs: 700 },
    ]);
  });

  it("D3-PAC-049 padsOff ends when the pads are on again and pacerStoppedAbnormally stays until pacing is started again", () => {
    const stopped = conditionsChanged(runningPacer(), { ...READY, pads: false }, 700).state;
    const back = conditionsChanged(stopped, READY, 900).state;
    expect(ids(back)).toEqual(["pacerStoppedAbnormally"]);
    expect(ids(startPacing(back, inputAt(1000)).state)).toEqual([]);
  });

  it("D3-PAC-045 the cable ECG lost in Demand Mode raises pacerEcgLeadOff and it ends when the cable ECG is back", () => {
    const stopped = conditionsChanged(runningPacer(), NO_ECG, 700).state;
    expect(pacerAlarmFactsOf(stopped)).toEqual([{ id: "pacerEcgLeadOff", raisedAtMs: 700 }]);
    expect(ids(conditionsChanged(stopped, READY, 900).state)).toEqual([]);
  });

  it("D3-PAC-045 Demand Mode confirmed while pacing without a valid cable ECG raises pacerEcgLeadOff", () => {
    const fixed = runningPacer(0, { mode: "fixed" }, NO_ECG);
    expect(ids(confirmMode(fixed, "demand", inputAt(300)).state)).toEqual(["pacerEcgLeadOff"]);
  });

  it("D3-PAC-045 Fixed Mode confirmed after the stop ends pacerEcgLeadOff: the cable ECG is no start condition of Fixed Mode (OQ-2466)", () => {
    const stopped = conditionsChanged(runningPacer(), NO_ECG, 700).state;
    expect(ids(confirmMode(stopped, "fixed", inputAt(800)).state)).toEqual([]);
  });

  it("D3-PAC-046 Fixed Mode pacing that loses the cable ECG raises no fact", () => {
    const fixed = runningPacer(0, { mode: "fixed" });
    expect(ids(conditionsChanged(fixed, NO_ECG, 700).state)).toEqual([]);
  });

  it("D3-PAC-050 a condition that is missing while pacing is stopped raises no fact", () => {
    const stopped = conditionsChanged(stoppedPacer(), { ...READY, cable: false }, 700).state;
    expect(ids(stopped)).toEqual([]);
    expect(ids(conditionsChanged(stopped, { ...READY, pads: false }, 800).state)).toEqual([]);
  });

  it("D3-PAC-050 a cause that is lost after the interruption raises nothing more: the pads cable out after a pads stop keeps padsOff only", () => {
    const stopped = conditionsChanged(runningPacer(), { ...READY, pads: false }, 700).state;
    const both = conditionsChanged(
      stopped,
      { cable: false, pads: false, ecgValid: true },
      800,
    ).state;
    expect(ids(both)).toEqual(["padsOff", "pacerStoppedAbnormally"]);
  });

  it("D3-PAC-049 a stop of a later run replaces the facts of the earlier one", () => {
    const first = conditionsChanged(runningPacer(), { ...READY, pads: false }, 700).state;
    const again = startPacing(conditionsChanged(first, READY, 800).state, inputAt(900)).state;
    const second = conditionsChanged(again, { ...READY, cable: false }, 1000).state;
    expect(pacerAlarmFactsOf(second)).toEqual([{ id: "padsCableOff", raisedAtMs: 1000 }]);
  });
});
