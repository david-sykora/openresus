import { describe, expect, it } from "vitest";

import { aedMachineWith, advisoryMachineWith } from "./aed-options-rig.test-support.js";
import {
  ANALYSIS_TIME_MS,
  aedMachineInRhythm,
  advisoryMachine,
  forgetEffects,
  inAed,
  padsOff,
  padsOn,
  pressAnalyze,
  showRhythm,
} from "./aed-rig.test-support.js";
import { send } from "./harness.test-support.js";
import { manualMachine, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The charge to the shock of a decision is done: 360 J take 10 s and the `Available` panel 1 s. */
const CHARGED_MS = 10_000 + 1000;

/** `Energy delivered` lasts 2.5 s (TH043). */
const ENERGY_DELIVERED_MS = 2500;

/** The `analysisStarted` actions the machine sent so far, with the session time of each. */
function startsOf(harness: Harness): readonly number[] {
  return harness.actions.flatMap((action) =>
    action.type === "analysisStarted" ? [action.at] : [],
  );
}

/** Analyses a shockable patient, charges and delivers the shock, and waits for `Energy delivered` to end. */
function analyseAndShock(harness: Harness): void {
  pressAnalyze(harness);
  harness.clock.advanceBy(ANALYSIS_TIME_MS + CHARGED_MS);
  tap(harness, "shock");
  harness.clock.advanceBy(ENERGY_DELIVERED_MS);
}

describe("analysisStarted from ANALYZE in the AED protocol", () => {
  it("L15-AED-077 TH030 ANALYZE at Push ANALYZE sends analysisStarted once, with the session time of the press", () => {
    const harness = aedMachineInRhythm("vf");
    harness.clock.advanceBy(1234);
    forgetEffects(harness);
    const pressedAt = harness.clock.now();
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toEqual([pressedAt]);
  });

  it("L15-AED-077 nothing is sent before ANALYZE and none when the decision comes", () => {
    const harness = aedMachineInRhythm("vf");
    expect(startsOf(harness)).toEqual([]);
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "shockAdvised")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH030 ANALYZE again while the analysis runs sends nothing", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    pressAnalyze(harness);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH050 a repeated analysis after a CPR interval sends analysisStarted again", () => {
    const harness = aedMachineInRhythm("sinus");
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS + 2300 + 400 + 30_000);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
    const pressedAt = harness.clock.now();
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(2);
    expect(startsOf(harness).at(-1)).toBe(pressedAt);
  });

  it("L15-AED-077 TH050 ANALYZE during Start CPR sends analysisStarted", () => {
    const harness = aedMachineInRhythm("sinus");
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS + 2300);
    expect(inAed(harness, "cprStart")).toBe(true);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(2);
  });

  it("L15-AED-077 TH121 ANALYZE during the initial CPR sends analysisStarted", () => {
    const harness = aedMachineWith("vf", { initialCpr: "cprFirst", initialCprTimeS: 60 });
    harness.clock.advanceBy(3000 + 10_000);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(startsOf(harness)).toEqual([]);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH131 the analysis that starts by itself with auto analyze sends analysisStarted", () => {
    const harness = aedMachineWith("vf", { stackedShocks: true, autoAnalyze: "afterFirstShock" });
    analyseAndShock(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(2);
    harness.clock.advanceBy(ANALYSIS_TIME_MS + CHARGED_MS);
    tap(harness, "shock");
    harness.clock.advanceBy(ENERGY_DELIVERED_MS);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(3);
  });

  it("L15-AED-077 TH131 the next analysis of a stack without auto analyze is started by ANALYZE and sent then", () => {
    const harness = aedMachineWith("vf", { stackedShocks: true });
    analyseAndShock(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
    pressAnalyze(harness);
    expect(startsOf(harness)).toHaveLength(2);
  });
});

describe("analysisStarted from the other therapy states", () => {
  it("L15-AED-077 TH014 ANALYZE in advisory monitoring sends analysisStarted", () => {
    const harness = advisoryMachine();
    forgetEffects(harness);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH014 ANALYZE in the Manual mode sends analysisStarted", () => {
    const harness = manualMachine();
    forgetEffects(harness);
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH012 TH013 ANALYZE with a faulty cable or pads off starts no analysis and sends nothing", () => {
    const faulty = advisoryMachineWith({});
    send(faulty, { type: "server.cableFault" });
    pressAnalyze(faulty);
    expect(inAed(faulty, "connectCable")).toBe(true);
    expect(startsOf(faulty)).toEqual([]);
    const padless = manualMachine({ attachments: { pads: false } });
    tap(padless, "analyze");
    expect(inAed(padless, "connectElectrodes")).toBe(true);
    expect(startsOf(padless)).toEqual([]);
  });

  it("L15-AED-077 TH012 TH030 the analysis that follows a lost cable is sent once, when ANALYZE starts it", () => {
    const harness = advisoryMachine();
    send(harness, { type: "server.cableFault" });
    pressAnalyze(harness);
    send(harness, { type: "server.cableOk" });
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(startsOf(harness)).toEqual([]);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH025 pads that come back do not start an analysis by themselves", () => {
    const harness = aedMachineInRhythm("vf");
    padsOff(harness);
    padsOn(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(startsOf(harness)).toEqual([]);
  });
});

describe("analysisStarted and the motion pause", () => {
  it("L15-AED-077 TH031 TH032 a pause for motion and its resume send nothing more", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(2000);
    showRhythm(harness, "vf", { motion: true });
    expect(inAed(harness, "motion")).toBe(true);
    showRhythm(harness, "vf", { motion: false });
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH032 the end of the 10 s motion pause sends nothing more", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    showRhythm(harness, "vf", { motion: true });
    harness.clock.advanceBy(10_000);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });

  it("L15-AED-077 TH031 motion at ANALYZE sends analysisStarted once, for the analysis that began", () => {
    const harness = aedMachineInRhythm("vf");
    showRhythm(harness, "vf", { motion: true });
    pressAnalyze(harness);
    expect(inAed(harness, "motion")).toBe(true);
    expect(startsOf(harness)).toHaveLength(1);
  });
});
