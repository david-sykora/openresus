import { describe, expect, it } from "vitest";

import { canStartPacing, pacerStatusOf, startConditionsMet } from "./pacer-conditions.js";
import { READY, runningPacer, stoppedPacer } from "./pacer.test-support.js";

import type { PacerConditions } from "./pacer-model.js";

const NO_CABLE: PacerConditions = { cable: false, pads: false, ecgValid: false };

describe("MonitorD3 pacer conditions and status", () => {
  it("D3-PAC-010 the status is Connect Pads Cable while the pads cable is unplugged, whatever else holds", () => {
    expect(pacerStatusOf(stoppedPacer({}, NO_CABLE))).toBe("connectPadsCable");
    expect(pacerStatusOf(stoppedPacer({ mode: "fixed" }, { ...NO_CABLE, pads: true }))).toBe(
      "connectPadsCable",
    );
    expect(pacerStatusOf(stoppedPacer({}, { cable: false, pads: true, ecgValid: true }))).toBe(
      "connectPadsCable",
    );
  });

  it("D3-PAC-011 the status is Apply Pads while the cable is plugged in and the pads are off", () => {
    expect(pacerStatusOf(stoppedPacer({}, { cable: true, pads: false, ecgValid: true }))).toBe(
      "applyPads",
    );
    expect(pacerStatusOf(stoppedPacer({}, { cable: true, pads: false, ecgValid: false }))).toBe(
      "applyPads",
    );
  });

  it("D3-PAC-012 the status is Apply ECG Electrodes in Demand Mode without a valid cable ECG, and never in Fixed Mode", () => {
    const noEcg: PacerConditions = { cable: true, pads: true, ecgValid: false };
    expect(pacerStatusOf(stoppedPacer({ mode: "demand" }, noEcg))).toBe("applyEcgElectrodes");
    expect(pacerStatusOf(stoppedPacer({ mode: "fixed" }, noEcg))).toBeUndefined();
  });

  it("D3-PAC-013 the status is empty while pacing is stopped and every start condition is met", () => {
    expect(pacerStatusOf(stoppedPacer())).toBeUndefined();
    expect(pacerStatusOf(stoppedPacer({ mode: "fixed" }))).toBeUndefined();
  });

  it("D3-PAC-014 the status is Pacing while pacing at the set rate", () => {
    expect(pacerStatusOf(runningPacer())).toBe("pacing");
  });

  it("D3-PAC-015 the status is 4:1 Pacing while 4:1 is held and Pacing at the release", () => {
    expect(pacerStatusOf({ ...runningPacer(), held: true })).toBe("fourToOnePacing");
    expect(pacerStatusOf({ ...runningPacer(), held: false })).toBe("pacing");
  });

  it("D3-PAC-027 the start conditions are the cable and the pads, and the cable ECG in Demand Mode only", () => {
    expect(startConditionsMet(READY, "demand")).toBe(true);
    expect(startConditionsMet({ ...READY, ecgValid: false }, "demand")).toBe(false);
    expect(startConditionsMet({ ...READY, ecgValid: false }, "fixed")).toBe(true);
    expect(startConditionsMet({ ...READY, pads: false }, "fixed")).toBe(false);
    expect(startConditionsMet({ ...READY, cable: false }, "fixed")).toBe(false);
  });

  it("D3-PAC-026 Start Pacing is offered while stopped with the conditions met, and not while pacing", () => {
    expect(canStartPacing(stoppedPacer())).toBe(true);
    expect(canStartPacing(runningPacer())).toBe(false);
    expect(canStartPacing(stoppedPacer({}, NO_CABLE))).toBe(false);
  });
});
