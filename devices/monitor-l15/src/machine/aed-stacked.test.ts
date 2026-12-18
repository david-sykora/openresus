import { describe, expect, it } from "vitest";

import { advanceToEnd, aedMachineWith, cprReasonOf } from "./aed-options-rig.test-support.js";
import {
  forgetEffects,
  inAed,
  padsOff,
  pressAnalyze,
  showRhythm,
  voicesOf,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The setup of stacked shocks. */
const STACKED = { stackedShocks: true } as const;

/** The setup of stacked shocks with auto analyze. */
const AUTO = { stackedShocks: true, autoAnalyze: "afterFirstShock" } as const;

/** The charge to the shock of a decision is done: 360 J take 10 s and the `Available` panel 1 s. */
const CHARGED_MS = 10_000 + 1000;

/** The energies of the `defibrillate` actions so far. */
function shockEnergies(harness: Harness): readonly number[] {
  return harness.actions.flatMap((action) =>
    action.type === "defibrillate" ? [action.energyJ] : [],
  );
}

/** Analyses a shockable patient, charges and delivers the shock, and waits for `Energy delivered` to end. */
function analyseAndShock(harness: Harness): void {
  pressAnalyze(harness);
  harness.clock.advanceBy(5400 + CHARGED_MS);
  tap(harness, "shock");
  harness.clock.advanceBy(2500);
}

/** Delivers the shock of the analysis that started by itself. */
function shockAfterAutoAnalysis(harness: Harness): void {
  harness.clock.advanceBy(5400 + CHARGED_MS);
  tap(harness, "shock");
  harness.clock.advanceBy(2500);
}

describe("stacked shocks = on", () => {
  it("TH131 L15-AED-054 after a shock the next analysis follows without CPR: Push ANALYZE", () => {
    const harness = aedMachineWith("vf", STACKED);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    forgetEffects(harness);
    harness.clock.advanceBy(2499);
    expect(inAed(harness, "energyDelivered")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(voicesOf(harness)).toEqual(["voice-push-analyze"]);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(snapshotOf(harness).context.therapy.stackCount).toBe(1);
  });

  it("TH131 L15-AED-054 the CPR interval starts after the third shock of the stack", () => {
    const harness = aedMachineWith("vf", STACKED);
    analyseAndShock(harness);
    analyseAndShock(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(snapshotOf(harness).context.therapy.stackCount).toBe(2);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    harness.clock.advanceBy(2500);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("afterShock");
    expect(snapshotOf(harness).context.therapy.stackCount).toBe(0);
    expect(shockEnergies(harness)).toEqual([200, 300, 360]);
  });

  it("TH131 L15-AED-054 a decision of no shock ends the stack: CPR interval after No shock advised", () => {
    const harness = aedMachineWith("vf", STACKED);
    analyseAndShock(harness);
    showRhythm(harness, "sinus");
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 2300);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("afterNoShock");
    expect(snapshotOf(harness).context.therapy.stackCount).toBe(0);
  });

  it("TH131 L15-AED-054 a new stack starts after the CPR interval", () => {
    const harness = aedMachineWith("vf", STACKED);
    for (let shock = 0; shock < 3; shock += 1) {
      analyseAndShock(harness);
    }
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    harness.clock.advanceBy(2500);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(snapshotOf(harness).context.therapy.stackCount).toBe(1);
  });

  it("TH131 L15-AED-054 the pads off after a shock of the stack show Connect electrodes", () => {
    const harness = aedMachineWith("vf", STACKED);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    padsOff(harness);
    harness.clock.advanceBy(2500);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH131 L15-AED-054 the cable lost after a shock of the stack shows Connect cable", () => {
    const harness = aedMachineWith("vf", STACKED);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    send(harness, { type: "server.cableFault" });
    expect(inAed(harness, "connectCable")).toBe(true);
  });

  it("TH128 L15-AED-052 OQ-310 pre-shock CPR comes before the first shock of the stack only", () => {
    const harness = aedMachineWith("vf", { ...STACKED, preShockCprS: 15 });
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(cprReasonOf(harness)).toBe("preShock");
    advanceToEnd(harness);
    expect(inAed(harness, "charged")).toBe(true);
    tap(harness, "shock");
    harness.clock.advanceBy(2500);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });
});

describe("stacked shocks = off", () => {
  it("TH043 L15-AED-054 the CPR interval follows every shock", () => {
    const harness = aedMachineWith("vf", { stackedShocks: false });
    analyseAndShock(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(snapshotOf(harness).context.therapy.stackCount).toBe(0);
  });

  it("TH131 L15-AED-055 auto analyze has no effect without stacked shocks", () => {
    const harness = aedMachineWith("vf", { stackedShocks: false, autoAnalyze: "afterFirstShock" });
    analyseAndShock(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
  });
});

describe("auto analyze = after first shock", () => {
  it("TH131 L15-AED-055 the second analysis of the stack starts by itself", () => {
    const harness = aedMachineWith("vf", AUTO);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    forgetEffects(harness);
    harness.clock.advanceBy(2499);
    expect(inAed(harness, "energyDelivered")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(voicesOf(harness)).toEqual(["voice-analyzing"]);
  });

  it("TH131 L15-AED-055 the second and the third analysis start by themselves, the CPR interval follows the third shock", () => {
    const harness = aedMachineWith("vf", AUTO);
    analyseAndShock(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    shockAfterAutoAnalysis(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    shockAfterAutoAnalysis(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(shockEnergies(harness)).toEqual([200, 300, 360]);
  });

  it("TH131 L15-AED-055 the next stack starts with Push ANALYZE after the CPR interval", () => {
    const harness = aedMachineWith("vf", AUTO);
    analyseAndShock(harness);
    shockAfterAutoAnalysis(harness);
    shockAfterAutoAnalysis(harness);
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("TH131 L15-AED-055 an analysis of no shock in the stack goes to the CPR interval", () => {
    const harness = aedMachineWith("vf", AUTO);
    analyseAndShock(harness);
    showRhythm(harness, "sinus");
    harness.clock.advanceBy(5400 + 2300);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("afterNoShock");
  });

  it("TH131 L15-AED-055 with the pads off the analysis does not start: Connect electrodes", () => {
    const harness = aedMachineWith("vf", AUTO);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGED_MS);
    tap(harness, "shock");
    padsOff(harness);
    harness.clock.advanceBy(2500);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("L15-AED-054 scripted protocol: three shocks with auto analyze, CPR, a new stack with Push ANALYZE", () => {
    const harness = aedMachineWith("vf", AUTO);
    analyseAndShock(harness);
    shockAfterAutoAnalysis(harness);
    shockAfterAutoAnalysis(harness);
    expect(snapshotOf(harness).context.shockCount).toBe(3);
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    pressAnalyze(harness);
    shockAfterAutoAnalysis(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(snapshotOf(harness).context.shockCount).toBe(4);
  });
});
