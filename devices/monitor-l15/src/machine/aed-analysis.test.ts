import { describe, expect, it } from "vitest";

import {
  AED_PROFILE,
  ANALYSIS_TIME_MS,
  aedMachineInRhythm,
  forgetEffects,
  inAed,
  logTexts,
  padsOff,
  pressAnalyze,
  showRhythm,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";

import type { Harness } from "./harness.test-support.js";

interface AnalyzeLedView {
  readonly lit: boolean;
  readonly flashing: boolean;
}

function analyzeLed(harness: Harness): AnalyzeLedView {
  const led = ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "analyze");
  return { lit: led.lit, flashing: led.flash !== undefined };
}

describe("ANALYZE and the analysis", () => {
  it("TH030 L15-AED-013 ANALYZE starts the analysis with its voice, its event and the steady LED", () => {
    const harness = aedMachineInRhythm("vf");
    expect(analyzeLed(harness).flashing).toBe(true);
    forgetEffects(harness);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(harness.voices).toEqual(["voice-analyzing"]);
    expect(logTexts(harness)).toEqual(["Analysis"]);
    expect(analyzeLed(harness)).toEqual({ lit: true, flashing: false });
  });

  it("TH034 L15-AED-013 the decision comes 5.4 s after ANALYZE (Timings)", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS - 1);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });

  it("TH034 L15-AED-016 a shockable rhythm advises a shock: voice, charging tone, event, report", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    forgetEffects(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(harness.voices).toEqual(["voice-shock-advised"]);
    expect(harness.tones).toEqual(["tone-charging"]);
    expect(logTexts(harness)).toEqual(["Shock advised"]);
    expect(harness.actions).toEqual([
      { type: "analysisDecided", decision: "shock", at: expect.any(Number) as number },
    ]);
    expect(analyzeLed(harness)).toEqual({ lit: false, flashing: false });
  });

  it("TH035 L15-AED-021 a rhythm that is not shockable advises no shock: voice, event, report", () => {
    const harness = aedMachineInRhythm("sinus");
    pressAnalyze(harness);
    forgetEffects(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    expect(harness.voices).toEqual(["voice-no-shock-advised"]);
    expect(logTexts(harness)).toEqual(["No shock advised"]);
    expect(harness.actions).toEqual([
      { type: "analysisDecided", decision: "noShock", at: expect.any(Number) as number },
    ]);
  });

  it("TH034 L15-AED-045 server.forceDecision shock advises a shock for a sinus rhythm, once", () => {
    const harness = aedMachineInRhythm("sinus");
    send(harness, { type: "server.forceDecision", decision: "shock" });
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "shockAdvised")).toBe(true);
    expect(snapshotOf(harness).context.decisionOverride).toBe("auto");
  });

  it("TH035 L15-AED-045 server.forceDecision noShock advises no shock for ventricular fibrillation", () => {
    const harness = aedMachineInRhythm("vf");
    send(harness, { type: "server.forceDecision", decision: "noShock" });
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
  });

  it("TH034 L15-AED-013 the rhythm at the end of the analysis decides, not the one at ANALYZE", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(2000);
    showRhythm(harness, "sinus");
    harness.clock.advanceBy(ANALYSIS_TIME_MS - 2000);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
  });
});

describe("the motion pause of the analysis", () => {
  it("TH031 L15-AED-014 motion pauses the analysis: voice, warning tone and event", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    forgetEffects(harness);
    showRhythm(harness, "vf", { motion: true });
    expect(inAed(harness, "motion")).toBe(true);
    expect(harness.voices).toEqual(["voice-motion"]);
    expect(harness.tones).toEqual(["tone-alert"]);
    expect(logTexts(harness)).toEqual(["Motion"]);
    expect(analyzeLed(harness)).toEqual({ lit: true, flashing: false });
  });

  it("TH032 L15-AED-014 the analysis goes on with the time that was left when the motion stops", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(2000);
    showRhythm(harness, "vf", { motion: true });
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "motion")).toBe(true);
    showRhythm(harness, "vf", { motion: false });
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(ANALYSIS_TIME_MS - 2000 - 1);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });

  it("TH032 L15-AED-014 the motion pause ends after 10 s at most and motion is ignored (Timings)", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    showRhythm(harness, "vf", { motion: true });
    harness.clock.advanceBy(9999);
    expect(inAed(harness, "motion")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(snapshotOf(harness).context.therapy.motionIgnored).toBe(true);
    harness.clock.advanceBy(ANALYSIS_TIME_MS - 1000 - 1);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });

  it("TH031 L15-AED-014 motion that is already there at ANALYZE pauses the analysis at once", () => {
    const harness = aedMachineInRhythm("vf");
    showRhythm(harness, "vf", { motion: true });
    pressAnalyze(harness);
    expect(inAed(harness, "motion")).toBe(true);
    showRhythm(harness, "vf", { motion: false });
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });

  it("L15-AED-014 with motion detection off the analysis ignores motion", () => {
    const harness = aedMachineInRhythm("vf", {
      setup: { ...AED_PROFILE, aed: { ...AED_PROFILE.aed, motionDetection: false } },
    });
    showRhythm(harness, "vf", { motion: true });
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });

  it("L15-AED-014 a new analysis after the 10 s of motion pauses for motion again", () => {
    const harness = aedMachineInRhythm("sinus");
    pressAnalyze(harness);
    showRhythm(harness, "sinus", { motion: true });
    harness.clock.advanceBy(10_000 + ANALYSIS_TIME_MS);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(2300 + 400 + 140_000);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    pressAnalyze(harness);
    expect(inAed(harness, "motion")).toBe(true);
  });
});

describe("what interrupts the analysis", () => {
  it("TH033 L15-AED-015 pads off during the analysis: Connect electrodes and the event", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    forgetEffects(harness);
    padsOff(harness);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(logTexts(harness)).toContain("Analysis stopped");
    expect(analyzeLed(harness)).toEqual({ lit: false, flashing: false });
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(harness.actions).toEqual([]);
  });

  it("TH033 L15-AED-015 pads off during the motion pause: Connect electrodes", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    showRhythm(harness, "vf", { motion: true });
    showRhythm(harness, "vf", { motion: true }, false);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(logTexts(harness)).toContain("Analysis stopped");
    harness.clock.advanceBy(10_000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH027 L15-AED-011 the cable is lost during the analysis: Connect cable and the event", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    forgetEffects(harness);
    send(harness, { type: "server.cableFault" });
    expect(inAed(harness, "connectCable")).toBe(true);
    expect(logTexts(harness)).toContain("Analysis stopped");
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "connectCable")).toBe(true);
  });

  it("TH030 L15-AED-013 the analysis that follows an interruption takes its whole time", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(4000);
    padsOff(harness);
    showRhythm(harness, "vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS - 1);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });
});
