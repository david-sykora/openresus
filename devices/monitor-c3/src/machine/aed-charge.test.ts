import { describe, expect, it } from "vitest";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  SHOCKABLE,
  READY_AFTER_ANALYSE_MS,
  actionsOfType,
  aedInstructionOf,
  aedOf,
  aedRig,
  analysisRig,
  preShockSetup,
  readyRig,
  startedVoices,
} from "./aed-rig.test-support.js";
import {
  SHORT_BOOT_MS,
  click,
  profileWith,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { startedTones, stoppedTones, therapyTones } from "./manual-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function raised(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

const TONE_SETUP = profileWith({ defib: { chargingToneAed: true } });

describe("the automatic charge", () => {
  it("C3-AED-043 C3-PWR-049 AE54 the charge takes 0.5 s + 4.8 s x E / 200 J and the bar fills over it", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(5200);
    const bar = (): number | undefined => displayOf(harness)?.chargeFraction;
    expect(bar()).toBe(0);
    harness.clock.advanceBy(2650);
    expect(bar()).toBeCloseTo(0.5, 2);
    harness.clock.advanceBy(2650);
    expect(bar()).toBe(1);
  });

  it("C3-AED-043 C3-AED-036 a charge of 100 J takes 2.9 s and one of 50 J 1.7 s", () => {
    for (const energyJ of [50, 100] as const) {
      const setup = profileWith({ defib: { autoEnergyAedAdultJ: energyJ } });
      const harness = analysisRig(SHOCKABLE, { setup });
      harness.clock.advanceBy(5200 + chargeTimeMs(energyJ, false) - 1);
      expect(aedOf(harness).charge).toBe("charging");
      harness.clock.advanceBy(1);
      expect(aedOf(harness).charge).toBe("charged");
    }
  });

  it("C3-AED-043 C3-PWR-049 C3-MAN-036 OQ-692 a low defibrillator battery with mains off multiplies the charge time of 200 J by 1.3: 6.89 s", () => {
    const setup = profileWith({
      simulation: { battery3: { kind: "charged", chargePercent: 10 }, mains: false },
    });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(5200 + 6889);
    expect(aedOf(harness).charge).toBe("charging");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).charge).toBe("charged");
    expect(aedOf(harness).phase).toBe("deliverShock");
  });

  it("C3-AED-043 AE54 a charge that is not scheduled or was discharged does not start when the delay ends", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(4600);
    click(harness, "soft7");
    harness.clock.advanceBy(1000);
    expect(aedOf(harness).charge).toBe("none");
    expect(displayOf(harness)?.chargeFraction).toBe(0);
  });

  it("C3-AED-044 C3-SND-003 C3-SET-089 the charging tone sounds from the charging start to the charge complete with Charging tone AED on, and tone-ready follows at once", () => {
    const harness = analysisRig(SHOCKABLE, { setup: TONE_SETUP });
    harness.clock.advanceBy(5199);
    expect(startedTones(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(startedTones(harness)).toEqual(["tone-charging"]);
    harness.clock.advanceBy(5299);
    expect(stoppedTones(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(stoppedTones(harness)).toEqual(["tone-charging"]);
    expect(startedTones(harness)).toEqual(["tone-charging", "tone-ready"]);
  });

  it("C3-AED-044 C3-SND-003 C3-SET-089 with the factory setting the charge is silent until tone-ready", () => {
    const harness = readyRig();
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    expect(stoppedTones(harness)).toEqual([]);
  });
});

describe("readiness", () => {
  it("C3-AED-045 C3-AED-046 C3-SND-002 AE19 Deliver shock appears when the charge is complete after the decision: the ready tone, the voice 0.5 s later, the Shock key", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(READY_AFTER_ANALYSE_MS - 1);
    expect(startedTones(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(aedOf(harness)).toMatchObject({ phase: "deliverShock", ready: true });
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    expect(aedInstructionOf(harness)).toBe("deliverShock");
    expect(startedVoices(harness)).not.toContain("voice-deliver-shock");
    harness.clock.advanceBy(499);
    expect(startedVoices(harness)).not.toContain("voice-deliver-shock");
    harness.clock.advanceBy(1);
    expect(startedVoices(harness).at(-1)).toBe("voice-deliver-shock");
    harness.clock.advanceBy(60_000);
    expect(startedVoices(harness).filter((id) => id === "voice-deliver-shock")).toHaveLength(1);
  });

  it("C3-AED-045 C3-AED-077 AE15 a charge that completed before the decision gives no ready tone until the decision", () => {
    const setup = profileWith({ defib: { autoEnergyAedAdultJ: 50 } });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(5200 + 1700);
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", charge: "charged", ready: false });
    expect(startedTones(harness)).toEqual([]);
    harness.clock.advanceBy(8600 - 6900 - 1);
    expect(startedTones(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(aedOf(harness)).toMatchObject({ phase: "deliverShock", ready: true });
    expect(startedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-PWR-019 C3-AED-036 the AED key at switch-on reaches Deliver shock in under 30 s", () => {
    const harness = startMachine({ hooks: DEVICE_AREA_HOOKS });
    sendPatient(harness, monitoredPatient(SHOCKABLE));
    click(harness, "aed");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    click(harness, "analyse");
    harness.clock.advanceBy(READY_AFTER_ANALYSE_MS);
    expect(aedOf(harness).phase).toBe("deliverShock");
    expect(harness.clock.now()).toBeLessThan(30_000);
  });

  it("C3-AED-061 AE33 C3-CPR-015 10 s after readiness without a shock the paused metronome resumes", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(READY_AFTER_ANALYSE_MS);
    const before = raised(harness, "metronome.resume");
    harness.clock.advanceBy(9999);
    expect(raised(harness, "metronome.resume")).toBe(before);
    harness.clock.advanceBy(1);
    expect(raised(harness, "metronome.resume")).toBe(before + 1);
  });
});

describe("preShock CPR", () => {
  const SETUP = preShockSetup(10);

  it("C3-AED-047 C3-SET-086 AE17 OQ-651 with preShock CPR the decision leads to Perform preShock CPR for (N + 1) x 60 / rate s: 6.6 s for 10 compressions at 100/min", () => {
    const harness = analysisRig(SHOCKABLE, { setup: SETUP });
    harness.clock.advanceBy(8600);
    expect(aedOf(harness).phase).toBe("preShock");
    expect(aedInstructionOf(harness)).toBe("performPreShockCpr");
    expect(displayOf(harness)).toMatchObject({ preShockLine: true });
    expect(displayOf(harness)?.progressSteps).toBeUndefined();
    harness.clock.advanceBy(6599);
    expect(displayOf(harness)?.preShockLine).toBe(true);
    harness.clock.advanceBy(1);
    expect(displayOf(harness)?.preShockLine).toBe(false);
    expect(aedOf(harness).phase).toBe("preShock");
    expect(aedInstructionOf(harness)).toBe("performPreShockCpr");
  });

  it("C3-AED-047 AE21 AE22 Deliver shock follows 0.3 s after the metronome line returns, with its voice 0.5 s later", () => {
    const harness = analysisRig(SHOCKABLE, { setup: SETUP });
    harness.clock.advanceBy(8600 + 6600 + 299);
    expect(aedOf(harness).phase).toBe("preShock");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("deliverShock");
    expect(aedInstructionOf(harness)).toBe("deliverShock");
    expect(startedVoices(harness)).not.toContain("voice-deliver-shock");
    harness.clock.advanceBy(500);
    expect(startedVoices(harness).at(-1)).toBe("voice-deliver-shock");
  });

  it("C3-AED-047 AE20 the ready tone starts at the charge complete, also during the preShock CPR, and no voice is spoken for the preShock phase", () => {
    const harness = analysisRig(SHOCKABLE, { setup: SETUP });
    harness.clock.advanceBy(READY_AFTER_ANALYSE_MS - 1);
    expect(startedTones(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    expect(aedOf(harness)).toMatchObject({ phase: "preShock", ready: true });
    expect(startedVoices(harness)).toEqual(["voice-do-not-touch-analysing"]);
  });

  it("C3-AED-045 C3-AED-047 a charge that is complete at the decision begins readiness at the decision, in the preShock CPR", () => {
    const setup = profileWith({
      defib: { autoEnergyAedAdultJ: 50, preShockCprCompressions: 10, preShockCprMetronome: false },
    });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(8600);
    expect(aedOf(harness)).toMatchObject({ phase: "preShock", ready: true });
    expect(startedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-AED-048 OQ-653 C3-AED-041 the Shock key has no effect during the preShock CPR, also when the charge is complete", () => {
    const harness = analysisRig(SHOCKABLE, { setup: SETUP });
    harness.clock.advanceBy(READY_AFTER_ANALYSE_MS);
    click(harness, "shock");
    harness.clock.advanceBy(500);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    expect(aedOf(harness).holding).toBe(false);
  });

  it("C3-AED-062 C3-SET-087 AE55 OQ-652 with preShock Metronome on, N compression tones sound at the adult rate, also with the metronome off", () => {
    const harness = analysisRig(SHOCKABLE, { setup: preShockSetup(8, true) });
    harness.clock.advanceBy(8600);
    const tones = (): number =>
      therapyTones(harness).filter((effect) => effect.id === "tone-metronome").length;
    expect(tones()).toBe(0);
    harness.clock.advanceBy(599);
    expect(tones()).toBe(0);
    harness.clock.advanceBy(1);
    expect(tones()).toBe(1);
    harness.clock.advanceBy(60_000);
    expect(tones()).toBe(8);
  });

  it("C3-AED-062 C3-SET-087 OQ-652 with preShock Metronome off the preShock phase is silent apart from the ready tone", () => {
    const harness = analysisRig(SHOCKABLE, { setup: SETUP });
    harness.clock.advanceBy(20_000);
    expect(startedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-AED-047 the duration follows the compression rate of the setup: 15 compressions at 120/min take 8 s", () => {
    const setup = profileWith({
      defib: { preShockCprCompressions: 15, preShockCprMetronome: false },
      metronome: { adultCompressionRatePerMin: 120 },
    });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(8600 + 7999);
    expect(displayOf(harness)?.preShockLine).toBe(true);
    harness.clock.advanceBy(1);
    expect(displayOf(harness)?.preShockLine).toBe(false);
  });

  it("C3-AED-047 the energy keys cannot be used while the preShock CPR runs: Cancel discharges it (AE28)", () => {
    const harness = analysisRig(SHOCKABLE, { setup: SETUP });
    harness.clock.advanceBy(9000);
    click(harness, "soft7");
    expect(aedOf(harness).phase).toBe("shockAborted");
    harness.clock.advanceBy(60_000);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
  });
});

describe("the charge in the aed rig", () => {
  it("C3-AED-045 a device in aed.pressAnalyse holds no charge and no ready tone", () => {
    const harness = aedRig();
    harness.clock.advanceBy(120_000);
    expect(aedOf(harness)).toMatchObject({ charge: "none", ready: false });
    expect(startedTones(harness)).toEqual([]);
  });
});
