import { describe, expect, it } from "vitest";

import { freshPacer } from "./pacer-model.js";
import { nextReport, reportOf, sameReport } from "./pacer-report.js";

import type { PacerState, PacerTherapy } from "./pacer-model.js";

function pacer(patch: Partial<PacerState>): PacerState {
  return { ...freshPacer(), intensityMa: 20, ...patch };
}

describe("reportOf", () => {
  it("C3-PAC-097 reports the pacer active with its set intensity and frequency", () => {
    expect(reportOf(pacer({ therapy: "running", frequency: 80 }))).toEqual({
      on: true,
      currentMa: 20,
      rateBpm: 80,
      mode: "demand",
      overdrive: false,
      stopped: false,
    });
    expect(reportOf(freshPacer())).toMatchObject({ on: false, currentMa: 0, rateBpm: 70 });
  });

  it("C3-PAC-098 maps FIX to nonDemand, DEMAND to demand and OVERDRIVE to demand with overdrive", () => {
    const of = (mode: PacerState["mode"]): unknown => {
      const report = reportOf(pacer({ therapy: "running", mode }));
      return [report.mode, report.overdrive];
    };
    expect(of("fix")).toEqual(["nonDemand", false]);
    expect(of("demand")).toEqual(["demand", false]);
    expect(of("overdrive")).toEqual(["demand", true]);
  });

  it("C3-PAC-099 reports a stopped pause for the circuit open, the pause and the ECG-loss states, not for DEMAND inhibition", () => {
    const stopped = (therapy: PacerTherapy): boolean => reportOf(pacer({ therapy })).stopped;
    expect(stopped("running")).toBe(false);
    expect(stopped("circuitOpen")).toBe(true);
    expect(stopped("paused")).toBe(true);
    expect(stopped("ecgPrompt")).toBe(true);
    expect(stopped("ecgPaused")).toBe(true);
  });
});

describe("nextReport", () => {
  it("C3-PAC-096 sends when the pacer becomes active and remembers the report", () => {
    const state = pacer({ therapy: "running" });
    const decision = nextReport(state);
    expect(decision.send).toEqual(reportOf(state));
    expect(decision.reported).toEqual(reportOf(state));
  });

  it("C3-PAC-096 sends nothing while no reported value changed, and keeps the remembered report", () => {
    const state = pacer({ therapy: "running" });
    const reported = reportOf(state);
    const decision = nextReport({ ...state, reported });
    expect(decision.send).toBeUndefined();
    expect(decision.reported).toBe(reported);
  });

  it("C3-PAC-096 sends every change of a reported value while active", () => {
    const state = pacer({ therapy: "running" });
    const reported = reportOf(state);
    for (const changed of [
      { intensityMa: 25 },
      { frequency: 75 },
      { mode: "fix" as const },
      { therapy: "paused" as const },
    ]) {
      expect(nextReport({ ...state, ...changed, reported }).send).toBeDefined();
    }
  });

  it("C3-PAC-096 sends on false once when the pacer becomes inactive, with the values after any reset, then nothing", () => {
    const wasActive = reportOf(pacer({ therapy: "running" }));
    const off = nextReport({ ...freshPacer(), reported: wasActive });
    expect(off.send).toEqual({
      on: false,
      currentMa: 0,
      rateBpm: 70,
      mode: "demand",
      overdrive: false,
      stopped: false,
    });
    expect(off.reported).toBeUndefined();
    expect(nextReport(freshPacer()).send).toBeUndefined();
  });

  it("C3-PAC-096 does not send changes of the frequency or the mode while inactive", () => {
    expect(nextReport(pacer({ intensityMa: 0, frequency: 90, mode: "fix" })).send).toBeUndefined();
  });

  it("C3-PAC-097 compares reports by every field", () => {
    const report = reportOf(pacer({ therapy: "running" }));
    expect(sameReport(report, { ...report })).toBe(true);
    for (const patch of [
      { on: false },
      { currentMa: 25 },
      { rateBpm: 71 },
      { mode: "nonDemand" as const },
      { overdrive: true },
      { stopped: true },
    ]) {
      expect(sameReport(report, { ...report, ...patch })).toBe(false);
    }
  });
});
