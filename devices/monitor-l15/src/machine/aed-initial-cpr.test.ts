import { describe, expect, it } from "vitest";

import {
  advanceToEnd,
  aedMachineWith,
  aedMachineWithFaultyCableAnd,
  aedMachineWithPadsOff,
  cprReasonOf,
  secondsLeft,
  tonesOf,
} from "./aed-options-rig.test-support.js";
import {
  CHARGE_200_TIME_MS,
  forgetEffects,
  inAed,
  logTexts,
  messagesOf,
  padsOff,
  padsOn,
  pressAnalyze,
  voicesOf,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The setup of initial CPR = CPR first with a time of 60 s. */
const CPR_FIRST = { initialCpr: "cprFirst", initialCprTimeS: 60 } as const;

/** The setup of initial CPR = analyse first with a time of 30 s. */
const ANALYZE_FIRST = { initialCpr: "analyzeFirst", initialCprTimeS: 30 } as const;

/** A device in the initial CPR = analyse first, after the analysis of a shockable patient. */
function silentChargeCountdown(): Harness {
  const harness = aedMachineWith("vf", ANALYZE_FIRST);
  pressAnalyze(harness);
  harness.clock.advanceBy(5400 + 400);
  return harness;
}

describe("initial CPR = CPR first", () => {
  it("TH005 L15-AED-050 power on with the pads on shows Start CPR with its voice and the metronome", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("initial");
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(harness.voices).toEqual(["voice-start-cpr"]);
    expect(inMetronome(harness, "compressions")).toBe(true);
  });

  it("TH120 L15-AED-050 Start CPR shows for 3 s, then the countdown of the initial CPR time with its voice", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    forgetEffects(harness);
    harness.clock.advanceBy(2999);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(secondsLeft(harness)).toBe(60);
    expect(harness.voices).toEqual(["voice-witnessed-arrest"]);
  });

  it("TH121 L15-AED-050 ANALYZE during the countdown ends the CPR and starts the analysis", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    harness.clock.advanceBy(3000 + 10_000);
    forgetEffects(harness);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(harness.voices).toEqual(["voice-analyzing"]);
  });

  it("TH122 L15-AED-050 the end of the countdown shows Push ANALYZE and stops the metronome", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    harness.clock.advanceBy(3000);
    advanceToEnd(harness, 1);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    forgetEffects(harness);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(harness.voices).toEqual(["voice-push-analyze"]);
  });

  it("TH123 L15-AED-050 power on with the pads off shows Connect electrodes first, the pads start the initial CPR", () => {
    const harness = aedMachineWithPadsOff("vf", CPR_FIRST);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(snapshotOf(harness).context.therapy.initialCprPending).toBe(true);
    forgetEffects(harness);
    padsOn(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("initial");
    expect(snapshotOf(harness).context.therapy.initialCprPending).toBe(false);
    expect(harness.voices).toEqual(["voice-start-cpr"]);
    expect(inMetronome(harness, "compressions")).toBe(true);
  });

  it("TH123 L15-AED-050 a faulty cable at power on shows Connect cable, the cable with the pads on starts the initial CPR", () => {
    const harness = aedMachineWithFaultyCableAnd(CPR_FIRST);
    expect(inAed(harness, "connectCable")).toBe(true);
    expect(snapshotOf(harness).context.therapy.initialCprPending).toBe(true);
    forgetEffects(harness);
    send(harness, { type: "server.cableOk" });
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("initial");
    expect(harness.voices).toEqual(["voice-start-cpr"]);
  });

  it("TH005 L15-AED-050 the initial CPR happens once: later intervals use the CPR times", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    harness.clock.advanceBy(3000);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + CHARGE_200_TIME_MS + 1000);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    expect(cprReasonOf(harness)).toBe("afterShock");
    expect(secondsLeft(harness)).toBe(120);
  });

  it("TH005 L15-AED-050 the bottom line of the initial CPR is a prompt of the panel, not a message", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    harness.clock.advanceBy(3000);
    expect(messagesOf(harness)).not.toContain("ifWitnessedPushAnalyze");
  });

  it("L15-AED-050 scripted protocol: CPR first, the countdown runs out, analysis and shock", () => {
    const harness = aedMachineWith("vf", CPR_FIRST);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(3000);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "shockAdvised")).toBe(true);
    harness.clock.advanceBy(CHARGE_200_TIME_MS + 1000);
    expect(inAed(harness, "charged")).toBe(true);
    tap(harness, "shock");
    expect(snapshotOf(harness).context.shockCount).toBe(1);
  });
});

describe("initial CPR = analyse first", () => {
  it("TH004 L15-AED-051 power on shows Push ANALYZE as normal", () => {
    const harness = aedMachineWith("vf", ANALYZE_FIRST);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(harness.voices).toEqual(["voice-push-analyze"]);
  });

  it("TH124 L15-AED-051 no shock: Start CPR with the initial CPR time, No shock advised at its end", () => {
    const harness = aedMachineWith("sinus", ANALYZE_FIRST);
    pressAnalyze(harness);
    forgetEffects(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("initial");
    expect(harness.voices).toEqual(["voice-start-cpr"]);
    expect(logTexts(harness)).not.toContain("No shock advised");
    harness.clock.advanceBy(400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(secondsLeft(harness)).toBe(30);
    forgetEffects(harness);
    advanceToEnd(harness);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    expect(voicesOf(harness, "voice-no-shock-advised")).toEqual(["voice-no-shock-advised"]);
    expect(logTexts(harness)).toContain("No shock advised");
    expect(inMetronome(harness, "off")).toBe(true);
    harness.clock.advanceBy(2300);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("TH124 L15-AED-051 ANALYZE during the initial CPR after no shock starts a new analysis", () => {
    const harness = aedMachineWith("sinus", ANALYZE_FIRST);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 400 + 5000);
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(2300);
    expect(cprReasonOf(harness)).toBe("afterNoShock");
  });

  it("TH124 L15-AED-051 the pads off at the end of the initial CPR after no shock show Connect electrodes after the panel", () => {
    const harness = aedMachineWith("sinus", ANALYZE_FIRST);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 400 + 20_000);
    padsOff(harness);
    advanceToEnd(harness);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(2300);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH125 L15-AED-051 OQ-311 OQ-312 shock: Start CPR with the countdown, the charge runs without tone, voice or bar", () => {
    const harness = aedMachineWith("vf", ANALYZE_FIRST);
    pressAnalyze(harness);
    forgetEffects(harness);
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("initial");
    const { therapy } = snapshotOf(harness).context;
    expect(therapy.silentCharge).toBe(true);
    expect(therapy.chargeTargetJ).toBe(200);
    expect(harness.voices).toEqual(["voice-start-cpr"]);
    expect(tonesOf(harness)).toEqual([]);
    expect(logTexts(harness)).toContain("Shock advised");
    harness.clock.advanceBy(400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(harness.voices).toEqual(["voice-start-cpr", "voice-witnessed-arrest"]);
    expect(tonesOf(harness)).toEqual([]);
  });

  it("TH125 L15-AED-051 the decision is reported to the server", () => {
    const harness = aedMachineWith("vf", ANALYZE_FIRST);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(harness.actions.map((action) => action.type)).toContain("analysisDecided");
  });

  it("TH126 L15-AED-051 OQ-311 ANALYZE during the countdown gives the charged prompt, voice Shock advised first", () => {
    const harness = silentChargeCountdown();
    harness.clock.advanceBy(10_000);
    forgetEffects(harness);
    pressAnalyze(harness);
    expect(inAed(harness, "charged")).toBe(true);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(harness.voices).toEqual(["voice-shock-advised"]);
    expect(tonesOf(harness)).toEqual([]);
    harness.clock.advanceBy(999);
    expect(harness.voices).toEqual(["voice-shock-advised"]);
    harness.clock.advanceBy(1);
    expect(harness.voices).toEqual(["voice-shock-advised", "voice-stand-clear-shock"]);
    expect(tonesOf(harness)).toEqual(["tone-charged"]);
    expect(ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "shock")).toBeDefined();
  });

  it("TH126 L15-AED-051 the shock key delivers the shock after the charged prompt", () => {
    const harness = silentChargeCountdown();
    pressAnalyze(harness);
    tap(harness, "shock");
    expect(inAed(harness, "energyDelivered")).toBe(true);
    expect(harness.actions.find((action) => action.type === "defibrillate")).toMatchObject({
      energyJ: 200,
    });
    expect(harness.stoppedTones).toContain("tone-charged");
  });

  it("TH126 L15-AED-051 a shock before the sounds are due cancels them", () => {
    const harness = silentChargeCountdown();
    forgetEffects(harness);
    pressAnalyze(harness);
    harness.clock.advanceBy(500);
    tap(harness, "shock");
    harness.clock.advanceBy(1000);
    expect(harness.voices).toEqual(["voice-shock-advised"]);
    expect(tonesOf(harness)).toEqual([]);
  });

  it("TH127 L15-AED-051 OQ-311 the end of the countdown gives the charged prompt the same way", () => {
    const harness = silentChargeCountdown();
    advanceToEnd(harness, 1);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    forgetEffects(harness);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "charged")).toBe(true);
    expect(harness.voices).toEqual(["voice-shock-advised"]);
    harness.clock.advanceBy(1000);
    expect(harness.voices).toEqual(["voice-shock-advised", "voice-stand-clear-shock"]);
    expect(tonesOf(harness)).toEqual(["tone-charged"]);
  });

  it("TH127 L15-AED-051 OQ-311 the charge is removed 60 s after the charged prompt", () => {
    const harness = silentChargeCountdown();
    pressAnalyze(harness);
    harness.clock.advanceBy(59_999);
    expect(inAed(harness, "charged")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "disarming")).toBe(true);
  });

  it("TH125 L15-AED-051 the pads off during the silent charge disarm it with Disarming...", () => {
    const harness = silentChargeCountdown();
    harness.clock.advanceBy(5000);
    padsOff(harness);
    expect(inAed(harness, "disarming")).toBe(true);
    expect(messagesOf(harness)).toContain("disarming");
    expect(inMetronome(harness, "off")).toBe(true);
    expect(snapshotOf(harness).context.therapy.silentCharge).toBe(false);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    padsOn(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("TH125 L15-AED-051 the second analysis is a normal one with the normal CPR times", () => {
    const harness = silentChargeCountdown();
    pressAnalyze(harness);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    expect(cprReasonOf(harness)).toBe("afterShock");
    expect(secondsLeft(harness)).toBe(120);
  });

  it("L15-AED-051 scripted protocol: the first analysis is shockable and the countdown runs out", () => {
    const harness = aedMachineWith("vf", ANALYZE_FIRST);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 400);
    advanceToEnd(harness);
    expect(inAed(harness, "charged")).toBe(true);
    harness.clock.advanceBy(1000);
    tap(harness, "shock");
    expect(snapshotOf(harness).context.shockCount).toBe(1);
    harness.clock.advanceBy(2500 + 400);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });
});

describe("initial CPR = off", () => {
  it("TH004 L15-AED-050 the first interval is a normal one, no initial CPR", () => {
    const harness = aedMachineWith("sinus", { initialCpr: "off" });
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 2300);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(cprReasonOf(harness)).toBe("afterNoShock");
  });

  it("TH120 L15-AED-050 OQ-317 the switch from Manual mode to AED mode has no initial CPR", () => {
    const harness = aedMachineWith("vf", CPR_FIRST, { manualAccess: "manualDirect" });
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(5400 + 11_000);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(cprReasonOf(harness)).toBe("afterShock");
  });
});
