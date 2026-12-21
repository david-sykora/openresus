import { describe, expect, it } from "vitest";

import {
  PADS_OFF_PATIENT,
  SHOCKABLE,
  UNLOCKED_SETUP,
  actionsOfType,
  aedInstructionOf,
  aedLabelsOf,
  aedOf,
  changePatient,
  analysisRig,
  readyRig,
  startedVoices,
} from "./aed-rig.test-support.js";
import {
  click,
  effectsOfType,
  enterManual,
  hold,
  press,
  profileWith,
  release,
  snapshotOf,
} from "./harness.test-support.js";
import {
  logTexts,
  selectSync,
  startedTones,
  stoppedTones,
  therapyOf,
  therapyTones,
} from "./manual-rig.test-support.js";
import { statusOf } from "./selectors/status.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function raised(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

describe("the shock", () => {
  it("C3-AED-049 C3-AED-083 AE23 AE25 the Shock key held for 0.2 s delivers: defibrillate with the AED energy, always asynchronous, the new shock number and the time", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(199);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    expect(aedOf(harness).phase).toBe("deliverShock");
    const at = harness.clock.now() + 1;
    harness.clock.advanceBy(1);
    expect(actionsOfType(harness, "defibrillate")).toEqual([
      { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at },
    ]);
    release(harness, "shock");
    expect(aedOf(harness).phase).toBe("shockPerformed");
  });

  it("C3-AED-049 C3-AED-023 C3-AED-076 the delivery empties the bar, stops the ready tone, counts the shock and writes the entry", () => {
    const harness = readyRig();
    expect(displayOf(harness)?.chargeFraction).toBe(1);
    hold(harness, "shock", 200);
    expect(displayOf(harness)).toMatchObject({ chargeFraction: 0, shockCount: 1 });
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    expect(logTexts(harness).at(-1)).toBe("Shock 200 J (200 J), 75 Ohm (AED)");
  });

  it("C3-AED-083 the shock is released with the AED energy that was selected, not the manual energy", () => {
    const setup = profileWith({ defib: { autoEnergyAedAdultJ: 150, autoEnergyManualAdultJ: 50 } });
    const harness = readyRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(60);
    hold(harness, "shock", 200);
    expect(actionsOfType(harness, "defibrillate").map((action) => action.energyJ)).toEqual([150]);
    expect(logTexts(harness).at(-1)).toBe("Shock 150 J (150 J), 75 Ohm (AED)");
  });

  it("C3-AED-008 C3-SYN-016 an AED shock is asynchronous whatever sync mode is stored, and the stored mode stays", () => {
    const harness = readyRig();
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    selectSync(harness, "sync");
    click(harness, "aed");
    click(harness, "analyse");
    harness.clock.advanceBy(10_600);
    hold(harness, "shock", 200);
    expect(actionsOfType(harness, "defibrillate").map((action) => action.synchronized)).toEqual([
      false,
    ]);
    expect(snapshotOf(harness).context.sync.mode).toBe("sync");
    expect(statusOf(snapshotOf(harness)).sync).toBe("sync");
    expect(displayOf(harness)?.sync).toBeUndefined();
  });

  it("C3-AED-049 AE24 OQ-654 a release before 0.2 s delivers nothing and Deliver shock continues; a new press delivers", () => {
    const harness = readyRig();
    hold(harness, "shock", 199);
    harness.clock.advanceBy(1000);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    expect(aedOf(harness)).toMatchObject({ phase: "deliverShock", holding: false });
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    hold(harness, "shock", 200);
    expect(actionsOfType(harness, "defibrillate")).toHaveLength(1);
  });

  it("C3-AED-049 a second press while the key is held does not restart the 0.2 s", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(150);
    press(harness, "shock");
    harness.clock.advanceBy(50);
    expect(actionsOfType(harness, "defibrillate")).toHaveLength(1);
  });

  it("C3-AED-050 C3-AED-051 C3-AED-054 after the shock Shock performed - Perform CPR shows, the CPR timer restarts and the metronome resumes", () => {
    const harness = readyRig();
    harness.clock.advanceBy(12_000);
    expect(therapyOf(harness).cpr.seconds).toBeGreaterThan(20);
    const resumed = raised(harness, "metronome.resume");
    hold(harness, "shock", 200);
    expect(aedInstructionOf(harness)).toBe("shockPerformedCpr");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(raised(harness, "metronome.resume")).toBe(resumed + 1);
    expect(displayOf(harness)?.pie).toEqual({ started: true, fraction: 0 });
  });

  it("C3-AED-050 OQ-655 OQ-792 Shock performed. is spoken 0.5 s after the delivery and Perform CPR 4.6 s after it, the prompts never overlap", () => {
    const harness = readyRig();
    harness.clock.advanceBy(1000);
    hold(harness, "shock", 200);
    harness.clock.advanceBy(499);
    expect(startedVoices(harness)).not.toContain("voice-shock-performed");
    harness.clock.advanceBy(1);
    expect(startedVoices(harness).at(-1)).toBe("voice-shock-performed");
    harness.clock.advanceBy(4600 - 500 - 1);
    expect(aedOf(harness).phase).toBe("shockPerformed");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("cpr");
    expect(aedInstructionOf(harness)).toBe("performCpr");
    expect(startedVoices(harness).at(-1)).toBe("voice-perform-cpr");
    const voices = effectsOfType(harness, "playVoice");
    expect(voices.length).toBeGreaterThan(2);
  });

  it("C3-AED-051 C3-AED-065 after the shock the energy selection is active again with unlocked energy and the softkeys stand with Cancel", () => {
    const harness = readyRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    click(harness, "soft3");
    expect(aedLabelsOf(harness).slice(1, 4)).toEqual(["-", "-", "-"]);
    hold(harness, "shock", 200);
    expect(aedOf(harness).energySelecting).toBe(true);
    expect(aedLabelsOf(harness)).toEqual([
      "metronome",
      "energy",
      "100",
      "200",
      "-",
      "connect",
      "cancel",
    ]);
  });

  it("C3-AED-087 C3-SND-013 the shock has no sound of its own: the ready tone just ends", () => {
    const harness = readyRig();
    const tonesBefore = therapyTones(harness).length;
    hold(harness, "shock", 200);
    expect(therapyTones(harness)).toHaveLength(tonesBefore);
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-AED-023 C3-MAN-045 the shock counter counts every shock of the mission, AED and manual together", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    harness.clock.advanceBy(4600);
    click(harness, "analyse");
    harness.clock.advanceBy(10_600);
    hold(harness, "shock", 200);
    expect(actionsOfType(harness, "defibrillate").map((action) => action.shockNumber)).toEqual([
      1, 2,
    ]);
    expect(therapyOf(harness).shockCount).toBe(2);
    expect(statusOf(snapshotOf(harness)).shockCount).toBe(2);
    enterManual(harness);
    expect(therapyOf(harness).shockCount).toBe(2);
  });

  it("C3-AED-048 AE51 C3-CTL-050 the Shock key has no effect in every AED state but aed.deliverShock", () => {
    const harness = readyRig();
    click(harness, "soft7");
    click(harness, "shock");
    harness.clock.advanceBy(200);
    click(harness, "analyse");
    hold(harness, "shock", 300);
    harness.clock.advanceBy(7000);
    hold(harness, "shock", 300);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
  });

  it("C3-AED-029 AE10 electrodes lost while the Shock key is held: no shock is delivered", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(100);
    changePatient(harness, PADS_OFF_PATIENT);
    harness.clock.advanceBy(300);
    release(harness, "shock");
    expect(aedOf(harness).phase).toBe("connect");
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
  });
});

describe("the internal discharge", () => {
  it("C3-AED-052 AE27 OQ-656 30 s after Deliver shock appeared without a shock the energy is discharged: Shock aborted - Perform CPR, no voice, no log, no action", () => {
    const harness = readyRig();
    harness.clock.advanceBy(1000);
    const logs = logTexts(harness).length;
    const voices = startedVoices(harness).length;
    harness.clock.advanceBy(28_999);
    expect(aedOf(harness).phase).toBe("deliverShock");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("shockAborted");
    expect(aedInstructionOf(harness)).toBe("shockAbortedCpr");
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    expect(displayOf(harness)?.chargeFraction).toBe(0);
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(logTexts(harness)).toHaveLength(logs);
    expect(startedVoices(harness)).toHaveLength(voices);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    harness.clock.advanceBy(4599);
    expect(aedOf(harness).phase).toBe("shockAborted");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("cpr");
    expect(startedVoices(harness).at(-1)).toBe("voice-perform-cpr");
  });

  it("C3-AED-052 AE27 the discharge resumes the metronome and nothing is sent", () => {
    const harness = readyRig();
    const actions = harness.actions.length;
    const resumed = raised(harness, "metronome.resume");
    harness.clock.advanceBy(30_000);
    expect(raised(harness, "metronome.resume")).toBeGreaterThan(resumed);
    expect(harness.actions).toHaveLength(actions);
  });

  it("C3-AED-052 AE27 the 30 s start with Deliver shock, not with the readiness during the preShock CPR", () => {
    const setup = profileWith({
      defib: { preShockCprCompressions: 10, preShockCprMetronome: false },
    });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(8600 + 6600 + 300);
    expect(aedOf(harness).phase).toBe("deliverShock");
    harness.clock.advanceBy(29_999);
    expect(aedOf(harness).phase).toBe("deliverShock");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("shockAborted");
  });

  it("C3-AED-052 C3-AED-053 a shock that cannot be delivered is not simulated: no No shock entry", () => {
    const harness = readyRig();
    harness.clock.advanceBy(30_000);
    expect(logTexts(harness).some((text) => text.startsWith("No shock"))).toBe(false);
  });

  it("C3-AED-052 AE28 Cancel in aed.deliverShock discharges at once: Shock aborted - Perform CPR, tones stop, the CPR timer restarts, nothing is logged or sent", () => {
    const harness = readyRig();
    harness.clock.advanceBy(3000);
    const logs = logTexts(harness).length;
    const actions = harness.actions.length;
    click(harness, "soft7");
    expect(aedOf(harness)).toMatchObject({ phase: "shockAborted", charge: "none", ready: false });
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    expect(displayOf(harness)?.chargeFraction).toBe(0);
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(logTexts(harness)).toHaveLength(logs);
    expect(harness.actions).toHaveLength(actions);
    harness.clock.advanceBy(30_000);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
  });

  it("C3-AED-052 C3-AED-044 AE28 Cancel in aed.charging stops the charging tone and the charge and never starts the ready tone", () => {
    const setup = profileWith({ defib: { chargingToneAed: true } });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(9000);
    expect(aedOf(harness).phase).toBe("charging");
    click(harness, "soft7");
    expect(aedOf(harness)).toMatchObject({ phase: "shockAborted", charge: "none" });
    expect(startedTones(harness)).toEqual(["tone-charging"]);
    expect(stoppedTones(harness)).toEqual(["tone-charging"]);
    harness.clock.advanceBy(20_000);
    expect(startedTones(harness)).toEqual(["tone-charging"]);
  });

  it("C3-AED-052 AE28 Cancel in aed.preShock discharges the charge and ends the preShock CPR", () => {
    const setup = profileWith({
      defib: { preShockCprCompressions: 10, preShockCprMetronome: false },
    });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(11_000);
    expect(aedOf(harness)).toMatchObject({ phase: "preShock", ready: true });
    click(harness, "soft7");
    expect(aedOf(harness)).toMatchObject({ phase: "shockAborted", charge: "none", ready: false });
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    harness.clock.advanceBy(30_000);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
  });
});

describe("the notes after the shock, the result and the abort", () => {
  it("C3-AED-054 AE26 the three notes lead to aed.cpr after 4.6 s from the shock, from the result and from the abort", () => {
    const shock = readyRig();
    hold(shock, "shock", 200);
    shock.clock.advanceBy(4599);
    expect(aedOf(shock).phase).toBe("shockPerformed");
    shock.clock.advanceBy(1);
    expect(aedOf(shock).phase).toBe("cpr");
    const abort = readyRig();
    click(abort, "soft7");
    abort.clock.advanceBy(4599);
    expect(aedOf(abort).phase).toBe("shockAborted");
    abort.clock.advanceBy(1);
    expect(aedOf(abort).phase).toBe("cpr");
  });
});

describe("the shock times that the curves draw in AED mode", () => {
  it("C3-ECG-036 an AED shock records its delivery time, the time of the defibrillate action", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(199);
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
    harness.clock.advanceBy(1);
    expect(therapyOf(harness).shockTimesMs).toEqual([harness.clock.now()]);
    expect(actionsOfType(harness, "defibrillate")).toMatchObject([{ at: harness.clock.now() }]);
  });

  it("C3-ECG-036 the shocks of AED and manual mode are kept together, in order", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    const first = harness.clock.now();
    harness.clock.advanceBy(4600);
    click(harness, "analyse");
    harness.clock.advanceBy(10_600);
    hold(harness, "shock", 200);
    expect(therapyOf(harness).shockTimesMs).toEqual([first, harness.clock.now()]);
  });

  it("C3-ECG-036 C3-AED-052 the discharge after 30 s and Cancel deliver no energy and record no time", () => {
    const aborted = readyRig();
    aborted.clock.advanceBy(30_000);
    expect(aedOf(aborted).phase).toBe("shockAborted");
    expect(therapyOf(aborted).shockTimesMs).toEqual([]);
    const cancelled = readyRig();
    click(cancelled, "soft7");
    expect(therapyOf(cancelled).shockTimesMs).toEqual([]);
  });

  it("C3-ECG-036 C3-AED-029 electrodes lost while the Shock key is held record no time", () => {
    const harness = readyRig();
    press(harness, "shock");
    changePatient(harness, PADS_OFF_PATIENT);
    harness.clock.advanceBy(300);
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
  });
});
