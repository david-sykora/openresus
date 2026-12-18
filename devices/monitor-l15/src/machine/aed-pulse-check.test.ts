import { describe, expect, it } from "vitest";

import { advanceToEnd, aedMachineWith } from "./aed-options-rig.test-support.js";
import {
  forgetEffects,
  inAed,
  padsOff,
  pressAnalyze,
  showRhythm,
  voicesOf,
} from "./aed-rig.test-support.js";
import { snapshotOf } from "./harness.test-support.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The voices of the pulse check. */
const PULSE_VOICES = [
  "voice-check-pulse",
  "voice-if-no-pulse-start-cpr",
  "voice-if-no-pulse-push-analyze",
] as const;

/** The prompt of the pulse check that shows, if the state is `aed.pulseCheck`. */
function promptOf(harness: Harness): string | undefined {
  return inAed(harness, "pulseCheck")
    ? snapshotOf(harness).context.therapy.pulsePrompts.at(0)
    : undefined;
}

/** Analyses the patient and runs to the end of the `No shock advised` panel. */
function analyseNoShock(harness: Harness): void {
  pressAnalyze(harness);
  harness.clock.advanceBy(5400 + 2300);
}

/** Delivers the shock of a patient in VF and runs to the end of `Energy delivered`. */
function analyseAndShock(harness: Harness): void {
  pressAnalyze(harness);
  harness.clock.advanceBy(5400 + 10_000 + 1000);
  tap(harness, "shock");
  harness.clock.advanceBy(2500);
}

describe("pulse check = always", () => {
  const setup = { pulseCheck: "always" } as const;

  it("TH130 L15-AED-053 OQ-309 after No shock advised: Check for pulse, then If no pulse, start CPR, then CPR", () => {
    const harness = aedMachineWith("sinus", setup);
    forgetEffects(harness);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 2299);
    expect(inAed(harness, "noShockAdvised")).toBe(true);
    harness.clock.advanceBy(1);
    expect(promptOf(harness)).toBe("checkForPulse");
    expect(voicesOf(harness, ...PULSE_VOICES)).toEqual(["voice-check-pulse"]);
    harness.clock.advanceBy(2999);
    expect(promptOf(harness)).toBe("checkForPulse");
    harness.clock.advanceBy(1);
    expect(promptOf(harness)).toBe("ifNoPulseStartCpr");
    expect(voicesOf(harness, ...PULSE_VOICES)).toEqual([
      "voice-check-pulse",
      "voice-if-no-pulse-start-cpr",
    ]);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(snapshotOf(harness).context.therapy.cprReason).toBe("afterNoShock");
  });

  it("TH130 L15-AED-053 OQ-309 after a shock: If no pulse, start CPR, then CPR", () => {
    const harness = aedMachineWith("vf", setup);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 5700 + 1000);
    tap(harness, "shock");
    forgetEffects(harness);
    harness.clock.advanceBy(2500);
    expect(promptOf(harness)).toBe("ifNoPulseStartCpr");
    expect(voicesOf(harness, ...PULSE_VOICES)).toEqual(["voice-if-no-pulse-start-cpr"]);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(snapshotOf(harness).context.therapy.cprReason).toBe("afterShock");
  });

  it("TH130 L15-AED-053 OQ-309 at the end of the CPR interval: If no pulse, push ANALYZE, then Push ANALYZE", () => {
    const harness = aedMachineWith("sinus", setup);
    analyseNoShock(harness);
    harness.clock.advanceBy(6000 + 400);
    advanceToEnd(harness);
    expect(promptOf(harness)).toBe("ifNoPulsePushAnalyze");
    expect(inMetronome(harness, "off")).toBe(true);
    forgetEffects(harness);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(voicesOf(harness)).toEqual(["voice-push-analyze"]);
  });

  it("TH130 L15-AED-053 the pads off at the end of the prompt show Connect electrodes", () => {
    const harness = aedMachineWith("sinus", setup);
    analyseNoShock(harness);
    harness.clock.advanceBy(6000 + 400);
    advanceToEnd(harness);
    padsOff(harness);
    expect(inAed(harness, "pulseCheck")).toBe(true);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH130 L15-AED-053 ANALYZE during a prompt starts the analysis", () => {
    const harness = aedMachineWith("sinus", setup);
    analyseNoShock(harness);
    harness.clock.advanceBy(1000);
    expect(promptOf(harness)).toBe("checkForPulse");
    pressAnalyze(harness);
    expect(inAed(harness, "analyzing")).toBe(true);
  });

  it("TH130 L15-AED-053 CPR and SHOCK have no effect during a prompt", () => {
    const harness = aedMachineWith("sinus", setup);
    analyseNoShock(harness);
    tap(harness, "cpr");
    tap(harness, "shock");
    expect(promptOf(harness)).toBe("checkForPulse");
  });
});

describe("pulse check = after every NSA", () => {
  const setup = { pulseCheck: "afterEveryNsa" } as const;

  it("TH130 L15-AED-053 the prompts follow No shock advised", () => {
    const harness = aedMachineWith("sinus", setup);
    analyseNoShock(harness);
    expect(promptOf(harness)).toBe("checkForPulse");
  });

  it("TH130 L15-AED-053 no prompts after a shock and after its CPR interval", () => {
    const harness = aedMachineWith("vf", setup);
    analyseAndShock(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });
});

describe("pulse check = after second NSA", () => {
  const setup = { pulseCheck: "afterSecondNsa" } as const;

  it("TH130 L15-AED-053 the NSA of the first analysis has no prompts, the next ones have", () => {
    const harness = aedMachineWith("sinus", setup);
    analyseNoShock(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    analyseNoShock(harness);
    expect(promptOf(harness)).toBe("checkForPulse");
  });

  it("TH130 L15-AED-053 an NSA after a shock counts as the second analysis", () => {
    const harness = aedMachineWith("vf", setup);
    analyseAndShock(harness);
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    showRhythm(harness, "sinus");
    analyseNoShock(harness);
    expect(promptOf(harness)).toBe("checkForPulse");
  });
});

describe("pulse check = never", () => {
  it("TH043 L15-AED-053 No shock advised goes to the CPR interval at once", () => {
    const harness = aedMachineWith("sinus", { pulseCheck: "never" });
    analyseNoShock(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(voicesOf(harness, ...PULSE_VOICES)).toEqual([]);
  });

  it("TH044 L15-AED-053 Energy delivered goes to the CPR interval at once", () => {
    const harness = aedMachineWith("vf", { pulseCheck: "never" });
    analyseAndShock(harness);
    expect(inAed(harness, "cprStart")).toBe(true);
  });
});

describe("pulse check together with stacked shocks", () => {
  it("TH130 L15-AED-053 OQ-309 Check for pulse comes after the third shock of the stack", () => {
    const harness = aedMachineWith("vf", { pulseCheck: "always", stackedShocks: true });
    for (let shock = 0; shock < 2; shock += 1) {
      analyseAndShock(harness);
      expect(inAed(harness, "pushAnalyze")).toBe(true);
    }
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 10_000 + 1000);
    tap(harness, "shock");
    harness.clock.advanceBy(2500);
    expect(promptOf(harness)).toBe("checkForPulse");
    harness.clock.advanceBy(3000);
    expect(promptOf(harness)).toBe("ifNoPulseStartCpr");
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "cprStart")).toBe(true);
  });
});

describe("pulse check scripted protocol", () => {
  it("L15-AED-053 scripted protocol: NSA with prompts, CPR, prompt, analysis, shock with prompt", () => {
    const harness = aedMachineWith("sinus", { pulseCheck: "always" });
    analyseNoShock(harness);
    expect(promptOf(harness)).toBe("checkForPulse");
    harness.clock.advanceBy(6000);
    expect(inAed(harness, "cprStart")).toBe(true);
    harness.clock.advanceBy(400);
    advanceToEnd(harness);
    expect(promptOf(harness)).toBe("ifNoPulsePushAnalyze");
    harness.clock.advanceBy(3000);
    showRhythm(harness, "vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 5700 + 1000);
    tap(harness, "shock");
    harness.clock.advanceBy(2500);
    expect(promptOf(harness)).toBe("ifNoPulseStartCpr");
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "cprStart")).toBe(true);
    expect(snapshotOf(harness).context.shockCount).toBe(1);
  });
});
