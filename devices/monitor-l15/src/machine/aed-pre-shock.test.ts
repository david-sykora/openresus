import { describe, expect, it } from "vitest";

import {
  advanceToEnd,
  aedMachineWith,
  cprReasonOf,
  secondsLeft,
  tonesOf,
} from "./aed-options-rig.test-support.js";
import {
  forgetEffects,
  inAed,
  logTexts,
  messagesOf,
  padsOff,
  pressAnalyze,
  voicesOf,
} from "./aed-rig.test-support.js";
import { snapshotOf } from "./harness.test-support.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device that has analysed a shockable patient with pre-shock CPR of `seconds`. */
function afterDecision(seconds: 15 | 30 = 15): Harness {
  const harness = aedMachineWith("vf", { preShockCprS: seconds });
  forgetEffects(harness);
  pressAnalyze(harness);
  harness.clock.advanceBy(5400);
  return harness;
}

describe("pre-shock CPR = 15 s or 30 s", () => {
  it.each([15, 30] as const)(
    "TH128 L15-AED-052 a shockable decision starts the countdown of %i s at once",
    (seconds) => {
      const harness = afterDecision(seconds);
      expect(inAed(harness, "cprCountdown")).toBe(true);
      expect(cprReasonOf(harness)).toBe("preShock");
      expect(secondsLeft(harness)).toBe(seconds);
      expect(voicesOf(harness, "voice-start-cpr")).toEqual(["voice-start-cpr"]);
      expect(inMetronome(harness, "compressions")).toBe(true);
    },
  );

  it("TH128 L15-AED-052 OQ-311 the charge runs silently: no tone, no voice, no bar", () => {
    const harness = afterDecision();
    expect(tonesOf(harness)).toEqual([]);
    expect(voicesOf(harness, "voice-shock-advised", "voice-stand-clear-shock")).toEqual([]);
    const { therapy } = snapshotOf(harness).context;
    expect(therapy.silentCharge).toBe(true);
    expect(therapy.chargeTargetJ).toBe(200);
    expect(logTexts(harness)).toContain("Shock advised");
    expect(harness.actions.map((action) => action.type)).toContain("analysisDecided");
  });

  it("TH128 L15-AED-052 SHOCK and ANALYZE have no effect during the pre-shock interval", () => {
    const harness = afterDecision();
    harness.clock.advanceBy(8000);
    tap(harness, "shock");
    pressAnalyze(harness);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(snapshotOf(harness).context.shockCount).toBe(0);
  });

  it("TH128 L15-AED-026 the CPR key silences the metronome of the pre-shock interval", () => {
    const harness = afterDecision();
    tap(harness, "cpr");
    expect(inMetronome(harness, "silenced")).toBe(true);
    tap(harness, "cpr");
    expect(inMetronome(harness, "silenced")).toBe(false);
  });

  it("TH129 L15-AED-052 OQ-311 the end of the countdown says Shock advised and gives the charged prompt", () => {
    const harness = afterDecision();
    advanceToEnd(harness, 1);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    forgetEffects(harness);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "charged")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(harness.voices).toEqual(["voice-shock-advised"]);
    expect(tonesOf(harness)).toEqual([]);
    harness.clock.advanceBy(1000);
    expect(harness.voices).toEqual(["voice-shock-advised", "voice-stand-clear-shock"]);
    expect(tonesOf(harness)).toEqual(["tone-charged"]);
  });

  it("TH129 L15-AED-052 the shock key delivers the 200 J shock after the pre-shock interval", () => {
    const harness = afterDecision();
    advanceToEnd(harness);
    tap(harness, "shock");
    expect(inAed(harness, "energyDelivered")).toBe(true);
    expect(snapshotOf(harness).context.shockCount).toBe(1);
    expect(harness.actions.find((action) => action.type === "defibrillate")).toMatchObject({
      energyJ: 200,
    });
  });

  it("TH128 L15-AED-052 the pads off during the pre-shock interval disarm the charge", () => {
    const harness = afterDecision();
    harness.clock.advanceBy(3000);
    padsOff(harness);
    expect(inAed(harness, "disarming")).toBe(true);
    expect(messagesOf(harness)).toContain("disarming");
    expect(inMetronome(harness, "off")).toBe(true);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH128 L15-AED-052 a decision of no shock has no pre-shock interval", () => {
    const harness = aedMachineWith("sinus", { preShockCprS: 15 });
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(2300);
    expect(cprReasonOf(harness)).toBe("afterNoShock");
  });

  it("TH128 L15-AED-052 OQ-310 with initial CPR analyse first the first shockable analysis has the initial CPR, the next one the pre-shock CPR", () => {
    const harness = aedMachineWith("vf", {
      preShockCprS: 15,
      initialCpr: "analyzeFirst",
      initialCprTimeS: 15,
    });
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(cprReasonOf(harness)).toBe("initial");
    pressAnalyze(harness);
    expect(inAed(harness, "charged")).toBe(true);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(cprReasonOf(harness)).toBe("preShock");
  });

  it("L15-AED-052 scripted protocol: analysis, pre-shock CPR, shock, CPR and the next analysis", () => {
    const harness = afterDecision();
    advanceToEnd(harness);
    expect(inAed(harness, "charged")).toBe(true);
    harness.clock.advanceBy(1000);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    expect(cprReasonOf(harness)).toBe("afterShock");
    expect(secondsLeft(harness)).toBe(120);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(cprReasonOf(harness)).toBe("preShock");
    expect(snapshotOf(harness).context.therapy.chargeTargetJ).toBe(300);
  });
});
