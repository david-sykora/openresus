import { describe, expect, it } from "vitest";

import {
  AED_PROFILE,
  CHARGE_200_TIME_MS,
  aedMachineInRhythm,
  analyseToShockAdvised,
  forgetEffects,
  inAed,
  messagesOf,
  padsOff,
  pressAnalyze,
  voicesOf,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { cprActions, inMetronome } from "./metronome-rig.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device in the CPR interval that follows a shock (`aed.cprStart`). */
function afterShock(): Harness {
  const harness = aedMachineInRhythm("vf");
  analyseToShockAdvised(harness);
  harness.clock.advanceBy(CHARGE_200_TIME_MS + 1000);
  tap(harness, "shock");
  harness.clock.advanceBy(2500);
  return harness;
}

/** A device in the CPR interval that follows no shock (`aed.cprStart`). */
function afterNoShock(): Harness {
  const harness = aedMachineInRhythm("sinus");
  pressAnalyze(harness);
  harness.clock.advanceBy(5400 + 2300);
  return harness;
}

/** The end of the interval that the countdown works towards, in clock milliseconds. */
function endOf(harness: Harness): number {
  const end = snapshotOf(harness).context.therapy.cprEndAtMs;
  if (end === undefined) {
    throw new Error("no CPR interval");
  }
  return end;
}

describe("Energy delivered and the start of the CPR interval", () => {
  it("TH043 L15-AED-020 Energy delivered lasts 2.5 s, then Start CPR (Timings)", () => {
    const harness = aedMachineInRhythm("vf");
    analyseToShockAdvised(harness);
    harness.clock.advanceBy(CHARGE_200_TIME_MS + 1000);
    tap(harness, "shock");
    forgetEffects(harness);
    harness.clock.advanceBy(2499);
    expect(inAed(harness, "energyDelivered")).toBe(true);
    expect(harness.voices).toEqual([]);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(voicesOf(harness)).toEqual(["voice-start-cpr"]);
    expect(snapshotOf(harness).context.therapy.cprReason).toBe("afterShock");
  });

  it("TH044 L15-AED-021 No shock advised lasts 2.3 s, then Start CPR (Timings)", () => {
    const harness = aedMachineInRhythm("sinus");
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    forgetEffects(harness);
    harness.clock.advanceBy(2299);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(voicesOf(harness)).toEqual(["voice-start-cpr"]);
    expect(snapshotOf(harness).context.therapy.cprReason).toBe("afterNoShock");
  });

  it("L15-CPR-006 the metronome starts with Start CPR at 30:2 and shows the ratio", () => {
    const harness = afterShock();
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(messagesOf(harness)).toContain("cprRatio");
    expect(cprActions(harness)).toEqual([
      { type: "cprMetronome", on: true, ratio: "30:2", at: expect.any(Number) as number },
    ]);
  });

  it("TH045 L15-AED-022 the countdown appears 0.4 s after Start CPR (Timings)", () => {
    const harness = afterShock();
    harness.clock.advanceBy(399);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(endOf(harness)).toBe(harness.clock.now() + 120_000);
  });

  it("TH045 L15-AED-022 the CPR time after no shock comes from CPR time 2 of the setup", () => {
    const harness = aedMachineInRhythm("sinus", {
      setup: {
        ...AED_PROFILE,
        aed: { ...AED_PROFILE.aed, cprTimeAfterNoShockS: 60, cprTimeAfterShockS: 180 },
      },
    });
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 2300 + 400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(endOf(harness)).toBe(harness.clock.now() + 60_000);
  });
});

describe("the CPR countdown", () => {
  it("TH047 L15-AED-023 the end of the interval is the end of a compression cycle (OQ-182)", () => {
    const harness = afterShock();
    harness.clock.advanceBy(400);
    const nominal = harness.clock.now() + 120_000;
    harness.clock.advanceBy(1000);
    const end = endOf(harness);
    expect(end).toBeGreaterThanOrEqual(nominal);
    expect(end - nominal).toBeLessThan(30_000);
    expect(inAed(harness, "cprCountdown")).toBe(true);
  });

  it("TH048 L15-AED-022 the interval ends at its end: the metronome stops and Push ANALYZE shows", () => {
    const harness = afterShock();
    harness.clock.advanceBy(400);
    harness.clock.advanceBy(1000);
    const remaining = endOf(harness) - harness.clock.now();
    harness.clock.advanceBy(remaining - 1);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    forgetEffects(harness);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(messagesOf(harness)).not.toContain("cprRatio");
    expect(voicesOf(harness, "voice-push-analyze")).toEqual(["voice-push-analyze"]);
    expect(snapshotOf(harness).context.therapy.cprEndAtMs).toBeUndefined();
  });

  it("TH049 L15-AED-022 the interval ends with the pads off: Connect electrodes", () => {
    const harness = afterNoShock();
    harness.clock.advanceBy(400);
    padsOff(harness);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    harness.clock.advanceBy(160_000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
  });

  it("TH046 L15-AED-026 CPR silences the metronome and a second press resumes it", () => {
    const harness = afterShock();
    harness.clock.advanceBy(400);
    tap(harness, "cpr");
    expect(inMetronome(harness, "silenced")).toBe(true);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    tap(harness, "cpr");
    expect(inMetronome(harness, "compressions")).toBe(true);
  });

  it("TH046 L15-AED-026 CPR during Start CPR silences the metronome as well", () => {
    const harness = afterShock();
    tap(harness, "cpr");
    expect(inMetronome(harness, "silenced")).toBe(true);
    expect(inAed(harness, "cprStart")).toBe(true);
  });

  it("TH050 L15-AED-024 ANALYZE during the countdown stops the metronome and starts the analysis", () => {
    const harness = afterNoShock();
    harness.clock.advanceBy(400 + 30_000);
    forgetEffects(harness);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(voicesOf(harness, "voice-analyzing")).toEqual(["voice-analyzing"]);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
  });

  it("TH050 L15-AED-024 ANALYZE during Start CPR starts the analysis", () => {
    const harness = afterShock();
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
  });

  it("TH027 L15-AED-011 the cable is lost during the countdown: Connect cable and the metronome stops", () => {
    const harness = afterShock();
    harness.clock.advanceBy(10_000);
    send(harness, { type: "server.cableFault" });
    expect(inAed(harness, "connectCable")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    harness.clock.advanceBy(300_000);
    expect(inAed(harness, "connectCable")).toBe(true);
  });

  it("TH049 L15-AED-022 pads off during the countdown does not end it", () => {
    const harness = afterNoShock();
    harness.clock.advanceBy(400 + 20_000);
    padsOff(harness);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(false);
  });
});
