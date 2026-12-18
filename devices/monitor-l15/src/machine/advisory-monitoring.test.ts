import { describe, expect, it } from "vitest";

import { advanceToEnd, advisoryMachineWith } from "./aed-options-rig.test-support.js";
import {
  ANALYSIS_TIME_MS,
  advisoryMachine,
  advisoryMachineInRhythm,
  forgetEffects,
  inAed,
  logTexts,
  messagesOf,
  pressAnalyze,
  showRhythm,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function inAdvisory(harness: Harness, name: "monitoring" | "checkPatient"): boolean {
  return snapshotOf(harness).matches({ on: { therapy: { advisory: name } } });
}

function channel1Of(harness: Harness): string | undefined {
  return snapshotOf(harness).context.monitoring.ecg.timeline.at(-1)?.source;
}

describe("the VF/VT surveillance of the advisory monitoring", () => {
  it("TH010 L15-AED-072 a shockable rhythm shows the check-patient prompt with the alert tone and the event", () => {
    const harness = advisoryMachine();
    forgetEffects(harness);
    showRhythm(harness, "vf");
    expect(inAdvisory(harness, "checkPatient")).toBe(true);
    expect(messagesOf(harness)).toContain("checkPatientIfNoPulse");
    expect(messagesOf(harness)).toContain("advisoryMonitoring");
    expect(harness.tones).toEqual(["tone-alert"]);
    expect(logTexts(harness)).toEqual(["Check patient"]);
  });

  it("TH010 L15-AED-040 a patient that is shockable at the start shows the prompt at once", () => {
    const harness = advisoryMachineInRhythm("vf");
    expect(inAdvisory(harness, "checkPatient")).toBe(true);
  });

  it("TH010 L15-AED-041 ventricular tachycardia without a pulse is shockable and sinus rhythm is not", () => {
    expect(inAdvisory(advisoryMachineInRhythm("vt-pulseless"), "checkPatient")).toBe(true);
    expect(inAdvisory(advisoryMachineInRhythm("sinus"), "monitoring")).toBe(true);
    expect(inAdvisory(advisoryMachineInRhythm("asystole"), "monitoring")).toBe(true);
  });

  it("TH010 L15-AED-041 a fast and wide ventricular tachycardia with a pulse is shockable: the ECG decides", () => {
    expect(inAdvisory(advisoryMachineInRhythm("vt-pulse"), "checkPatient")).toBe(true);
  });

  it("TH011 L15-AED-072 the prompt goes when the rhythm is no longer shockable", () => {
    const harness = advisoryMachineInRhythm("vf");
    showRhythm(harness, "sinus");
    expect(inAdvisory(harness, "monitoring")).toBe(true);
    expect(messagesOf(harness)).not.toContain("checkPatientIfNoPulse");
    expect(messagesOf(harness)).toContain("advisoryMonitoring");
  });

  it("TH010 L15-AED-072 the tone sounds once for a shockable rhythm that stays shockable", () => {
    const harness = advisoryMachineInRhythm("vf");
    forgetEffects(harness);
    showRhythm(harness, "vf");
    showRhythm(harness, "vf-coarse");
    expect(harness.tones).toEqual([]);
  });

  it("L15-AED-072 an override of the decision does not make the surveillance see a shockable rhythm", () => {
    const harness = advisoryMachine();
    send(harness, { type: "server.forceDecision", decision: "shock" });
    expect(inAdvisory(harness, "monitoring")).toBe(true);
  });
});

describe("LEAD in advisory monitoring", () => {
  it("L15-AED-071 OQ-308 LEAD switches channel 1 between II and Paddles and opens no menu", () => {
    const harness = advisoryMachine();
    expect(channel1Of(harness)).toBe("II");
    tap(harness, "lead");
    harness.clock.advanceBy(500);
    expect(channel1Of(harness)).toBe("paddles");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    tap(harness, "lead");
    harness.clock.advanceBy(500);
    expect(channel1Of(harness)).toBe("II");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });
});

describe("ANALYZE in advisory monitoring and the way back", () => {
  it("TH014 L15-AED-073 ANALYZE starts the analysis at once with channel 1 on Paddles", () => {
    const harness = advisoryMachine();
    expect(channel1Of(harness)).toBe("II");
    forgetEffects(harness);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(channel1Of(harness)).toBe("paddles");
    expect(messagesOf(harness)).toContain("switchingToPaddles");
    expect(messagesOf(harness)).not.toContain("advisoryMonitoring");
    expect(harness.voices).toEqual(["voice-analyzing"]);
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });

  it("TH014 L15-AED-073 the check-patient prompt goes with the analysis", () => {
    const harness = advisoryMachineInRhythm("vf");
    pressAnalyze(harness);
    expect(messagesOf(harness)).not.toContain("checkPatientIfNoPulse");
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });

  it("TH013 L15-AED-001 ANALYZE with the pads off shows Connect electrodes", () => {
    const harness = advisoryMachine({ attachments: { pads: false } });
    pressAnalyze(harness);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH012 L15-AED-001 ANALYZE with a faulty cable shows Connect cable", () => {
    const harness = advisoryMachine();
    send(harness, { type: "server.cableFault" });
    pressAnalyze(harness);
    expect(inAed(harness, "connectCable")).toBe(true);
  });

  it("TH063 L15-AED-074 LEAD returns to advisory monitoring from Push ANALYZE and the analysis", () => {
    const harness = advisoryMachine();
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    tap(harness, "lead");
    expect(inAdvisory(harness, "monitoring")).toBe(true);
    expect(messagesOf(harness)).toContain("advisoryMonitoring");
    expect(snapshotOf(harness).context.mode).toBe("advisory");
    harness.clock.advanceBy(60_000);
    expect(inAdvisory(harness, "monitoring")).toBe(true);
  });

  it("TH063 L15-AED-074 LEAD during a charge disarms it without display", () => {
    const harness = advisoryMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 5700 + 1000);
    forgetEffects(harness);
    tap(harness, "lead");
    expect(inAdvisory(harness, "checkPatient")).toBe(true);
    expect(messagesOf(harness)).not.toContain("disarming");
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeUndefined();
  });

  it("TH063 TH128 L15-AED-074 LEAD in the pre-shock CPR drops the silent charge: no charged prompt after a later no-shock analysis", () => {
    const harness = advisoryMachineWith({ preShockCprS: 15 });
    showRhythm(harness, "vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    tap(harness, "lead");
    expect(snapshotOf(harness).context.therapy.silentCharge).toBe(false);
    showRhythm(harness, "sinus");
    pressAnalyze(harness);
    harness.clock.advanceBy(ANALYSIS_TIME_MS);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(2300);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    advanceToEnd(harness);
    expect(inAed(harness, "charged")).toBe(false);
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeUndefined();
  });
});
