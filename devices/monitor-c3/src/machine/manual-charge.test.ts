import { describe, expect, it } from "vitest";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { chargeFraction, chargeTimeMs } from "../therapy/charge-time.js";
import {
  click,
  effectsOfType,
  enterManual,
  powerOn,
  profileWith,
  rotate,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import {
  PADS_OFF,
  PADS_ON,
  chargeToReady,
  idleRig,
  instructionOf,
  labelsOf,
  logTexts,
  manualRig,
  monitoredPatient,
  startedTones,
  stoppedTones,
  therapyOf,
  therapyTones,
} from "./manual-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function chargeSetup(chargingToneManual: boolean): ReturnType<typeof profileWith> {
  const base = profileWith({});
  return { ...base, defib: { ...base.defib, chargingToneManual } };
}

describe("the charge time model", () => {
  it.each([
    [2, 548],
    [50, 1700],
    [100, 2900],
    [200, 5300],
  ] as const)(
    "C3-MAN-029 C3-PWR-049 t(E) = 0.5 s + 4.8 s x E / 200 J: %i J takes %i ms",
    (energyJ, ms) => {
      expect(chargeTimeMs(energyJ, false)).toBe(ms);
    },
  );

  it("C3-MAN-036 C3-PWR-049 OQ-692 multiplies the time by 1.3 with the defibrillator battery low", () => {
    expect(chargeTimeMs(200, true)).toBe(6890);
    expect(chargeTimeMs(2, true)).toBe(712);
  });

  it("C3-MAN-011 the bar fills linearly from the start to the end of the charge", () => {
    expect(chargeFraction(1000, 4000, 1000)).toBe(0);
    expect(chargeFraction(1000, 4000, 3000)).toBe(0.5);
    expect(chargeFraction(1000, 4000, 5000)).toBe(1);
    expect(chargeFraction(1000, 4000, 9000)).toBe(1);
    expect(chargeFraction(1000, 4000, 500)).toBe(0);
    expect(chargeFraction(1000, 0, 1000)).toBe(1);
  });

  it.each([
    [2, 548],
    [100, 2900],
    [200, 5300],
  ] as const)(
    "C3-MAN-029 C3-MAN-031 MA13 charging %i J reaches Ready for shock at %i ms and not 1 ms before",
    (energyJ, ms) => {
      const harness = idleRig();
      rotate(harness, -1, 50);
      const energies = [2, 3, 4, 5, 10, 15];
      expect(energies).toContain(therapyOf(harness).energyJ);
      if (energyJ === 100) {
        click(harness, "soft3");
      } else if (energyJ === 200) {
        click(harness, "soft4");
      }
      expect(therapyOf(harness).energyJ).toBe(energyJ);
      click(harness, "charge");
      harness.clock.advanceBy(ms - 1);
      expect(therapyOf(harness).phase).toBe("charging");
      harness.clock.advanceBy(1);
      expect(therapyOf(harness).phase).toBe("ready");
    },
  );

  it("C3-MAN-036 C3-PWR-049 OQ-692 a low defibrillator battery with mains off charges 200 J in 6.89 s", () => {
    const setup = profileWith({
      simulation: { battery3: { kind: "charged", chargePercent: 10 }, mains: false },
    });
    const harness = idleRig(undefined, { setup });
    click(harness, "charge");
    harness.clock.advanceBy(5300);
    expect(therapyOf(harness).phase).toBe("charging");
    harness.clock.advanceBy(1590);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-MAN-036 mains on charges at the normal time even with the battery low", () => {
    const setup = profileWith({
      simulation: { battery3: { kind: "charged", chargePercent: 10 }, mains: true },
    });
    const harness = idleRig(undefined, { setup });
    click(harness, "charge");
    harness.clock.advanceBy(5300);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-PWR-019 charges 200 J to ready in under 25 s after a switch-on with the Manual key", () => {
    const harness = startMachine({ hooks: DEVICE_AREA_HOOKS });
    sendPatient(harness, monitoredPatient(PADS_ON));
    powerOn(harness, "manual");
    click(harness, "charge");
    harness.clock.advanceBy(5300);
    expect(therapyOf(harness).phase).toBe("ready");
    expect(harness.clock.now()).toBeLessThan(25_000);
  });
});

describe("starting the charge", () => {
  it("C3-MAN-028 MA11 Charge with the pads plugged in charges at once: Charging, Cancel, the bar fills, the energy box keeps the energy", () => {
    const harness = idleRig();
    expect(labelsOf(harness).at(6)).toBe("contCpr");
    click(harness, "charge");
    expect(therapyOf(harness).phase).toBe("charging");
    expect(instructionOf(harness)).toEqual({ text: "charging", jog: true });
    expect(labelsOf(harness)).toEqual([
      "metronome",
      "sync",
      "100",
      "200",
      "-",
      "connect",
      "cancel",
    ]);
    expect(displayOf(harness)).toMatchObject({ energyJ: 200, chargeFraction: 0 });
    harness.clock.advanceBy(2650);
    expect(displayOf(harness)?.chargeFraction).toBe(0.5);
    expect(displayOf(harness)?.energyJ).toBe(200);
  });

  it("C3-MAN-028 MA11 Charging replaces a reminder and a temporary text", () => {
    const harness = idleRig();
    expect(instructionOf(harness)?.text).toBe("assessHeartRhythm");
    click(harness, "charge");
    expect(instructionOf(harness)?.text).toBe("charging");
    expect(therapyOf(harness).reminder).toBe(false);
  });

  it("C3-MAN-028 allows Charge with the pads plugged in but off the patient: charging starts and the impedance shows HIGH", () => {
    const harness = idleRig(PADS_OFF);
    expect(displayOf(harness)?.impedance).toBe("high");
    click(harness, "charge");
    expect(therapyOf(harness).phase).toBe("charging");
    expect(displayOf(harness)?.impedance).toBe("high");
  });

  it("C3-MAN-035 OQ-698 pads plugged in but off the patient: charging is allowed", () => {
    const harness = idleRig(PADS_OFF);
    chargeToReady(harness);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-MAN-035 C3-MAN-063 OQ-691 MA12 with no pads plugged into the device Charge does nothing and Connect therapy electrodes stays, with no tone", () => {
    const harness = idleRig();
    send(harness, { type: "patient.cableOff" });
    expect(instructionOf(harness)?.text).toBe("connectTherapyElectrodes");
    click(harness, "charge");
    expect(therapyOf(harness).phase).toBe("idle");
    expect(instructionOf(harness)?.text).toBe("connectTherapyElectrodes");
    expect(startedTones(harness)).toEqual([]);
    expect(displayOf(harness)?.impedance).toBe("none");
    expect(displayOf(harness)?.energyJ).toBe(200);
  });

  it("C3-MAN-032 OQ-690 Charge while charging and while ready has no effect", () => {
    const harness = idleRig();
    click(harness, "charge");
    harness.clock.advanceBy(1000);
    const charging = therapyOf(harness);
    click(harness, "charge");
    expect(therapyOf(harness)).toBe(charging);
    harness.clock.advanceBy(5000);
    const ready = therapyOf(harness);
    expect(ready.phase).toBe("ready");
    click(harness, "charge");
    expect(therapyOf(harness)).toBe(ready);
  });

  it("C3-MAN-033 C3-MAN-046 Charge starts the CPR timer at 00:00 when it is not running; a running timer is not restarted", () => {
    const harness = idleRig();
    expect(therapyOf(harness).cpr).toEqual({ running: false, seconds: 0 });
    click(harness, "charge");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    harness.clock.advanceBy(3000);
    expect(therapyOf(harness).cpr.seconds).toBe(3);
    harness.clock.advanceBy(10_000);
    expect(therapyOf(harness).cpr.seconds).toBe(13);
  });

  it("C3-MAN-033 a running CPR timer is not restarted by Charge", () => {
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(5000);
    click(harness, "charge");
    harness.clock.advanceBy(2000);
    expect(therapyOf(harness).cpr.seconds).toBe(7);
  });
});

describe("ready for shock", () => {
  it("C3-MAN-031 MA13 shows Ready for shock without the jog symbol, the bar full, Cancel and the ready tone", () => {
    const harness = idleRig();
    chargeToReady(harness);
    expect(instructionOf(harness)).toEqual({ text: "readyForShock", jog: false });
    expect(displayOf(harness)?.chargeFraction).toBe(1);
    expect(labelsOf(harness).at(6)).toBe("cancel");
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    expect(stoppedTones(harness)).toEqual([]);
  });

  it("C3-SND-002 C3-SND-019 the ready tone plays at the device maximum, without gaps, until the shock", () => {
    const harness = idleRig();
    chargeToReady(harness);
    expect(therapyTones(harness)).toEqual([{ type: "playTone", id: "tone-ready", gain: 1 }]);
    harness.clock.advanceBy(20_000);
    expect(therapyTones(harness)).toHaveLength(1);
    expect(effectsOfType(harness, "stopTone")).toHaveLength(0);
  });

  it("C3-MAN-031 MA13 pauses the metronome at ready and resumes it 10 s later without a shock (MA37)", () => {
    const harness = idleRig();
    chargeToReady(harness);
    expect(harness.events.filter((type) => type === "metronome.pause")).toHaveLength(1);
    harness.clock.advanceBy(9999);
    expect(harness.events.filter((type) => type === "metronome.resume")).toHaveLength(0);
    harness.clock.advanceBy(1);
    expect(harness.events.filter((type) => type === "metronome.resume")).toHaveLength(1);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-MAN-031 does not flash anything: nothing changes in the panel while ready", () => {
    const harness = idleRig();
    chargeToReady(harness);
    const before = displayOf(harness);
    harness.clock.advanceBy(7000);
    expect(displayOf(harness)).toMatchObject({
      energyJ: before?.energyJ,
      chargeFraction: 1,
      impedance: before?.impedance,
    });
    expect(instructionOf(harness)?.text).toBe("readyForShock");
  });
});

describe("the charging tone", () => {
  it("C3-MAN-030 C3-SND-003 C3-SET-096 is silent with the factory setting", () => {
    const harness = idleRig();
    chargeToReady(harness);
    expect(startedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-MAN-030 C3-SND-003 C3-SET-096 C3-SND-019 plays tone-charging at the maximum gain while charging when enabled, and tone-ready follows at once", () => {
    const harness = idleRig(undefined, { setup: chargeSetup(true) });
    click(harness, "charge");
    expect(therapyTones(harness)).toEqual([{ type: "playTone", id: "tone-charging", gain: 1 }]);
    harness.clock.advanceBy(5300);
    expect(startedTones(harness)).toEqual(["tone-charging", "tone-ready"]);
    expect(stoppedTones(harness)).toEqual(["tone-charging"]);
  });

  it("C3-MAN-030 C3-SND-003 Cancel cuts the charging tone", () => {
    const harness = idleRig(undefined, { setup: chargeSetup(true) });
    click(harness, "charge");
    harness.clock.advanceBy(1000);
    click(harness, "soft7");
    expect(stoppedTones(harness)).toEqual(["tone-charging"]);
    expect(startedTones(harness)).toEqual(["tone-charging"]);
  });
});

describe("the log of the charge", () => {
  it("C3-MAN-028 writes no entry for the charge itself", () => {
    const harness = idleRig();
    chargeToReady(harness);
    expect(logTexts(harness)).toEqual(["Defibrillator activated (Man.)"]);
  });
});

describe("the sound of the manual area", () => {
  it("C3-SND-013 has no own sound for the entry, the energy selection, the abort or the Connect softkey", () => {
    const harness = manualRig();
    enterManual(harness);
    rotate(harness, -1, 2);
    click(harness, "soft3");
    click(harness, "soft6");
    click(harness, "soft7");
    expect(therapyTones(harness)).toEqual([]);
    expect(effectsOfType(harness, "playVoice")).toEqual([]);
  });
});
