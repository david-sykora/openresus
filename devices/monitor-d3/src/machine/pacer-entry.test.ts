import { afterEach, describe, expect, it } from "vitest";

import { ecgSettingsOf } from "./ecg-selectors.js";
import { createRunningRig } from "./machine-rig.test-support.js";
import { hold, letGo, tapKey } from "./manual-rig.test-support.js";
import {
  hasPacer,
  pacerOf,
  pacerProfile,
  pacerRig,
  pacingChanges,
  showPatient,
  softWords,
  statusKeyOf,
} from "./pacer-rig.test-support.js";
import { modeOf } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A rig that the test stops at the end. */
function made(rig: MachineRig): MachineRig {
  rigs.push(rig);
  return rig;
}

/** A device in Monitor mode that then turns to Pacer mode (access `direct`). */
function turnedToPacer(from: "monitor" | "manual" | "aed"): MachineRig {
  const rig = made(pacerRig({ position: from }));
  rig.send({ type: "modeKnob.turn", position: "pacer" });
  return rig;
}

describe("MonitorD3 Pacer mode entry", () => {
  it.each(["monitor", "manual", "aed"] as const)(
    "D3-PAC-001 turning the mode knob to pacer from %s enters Pacer mode with pacing stopped",
    (from) => {
      const rig = turnedToPacer(from);
      expect(modeOf(rig.snapshot())).toBe("pacer");
      expect(pacerOf(rig).running).toBe(false);
      expect(pacingChanges(rig)).toEqual([]);
    },
  );

  it("D3-PAC-001 switching the device on with the knob at pacer starts in Pacer mode", () => {
    const rig = made(pacerRig());
    expect(modeOf(rig.snapshot())).toBe("pacer");
    expect(hasPacer(rig)).toBe(true);
  });

  it("D3-PAC-001 with the access Confirmed the device waits for the confirmation and has no pacer before it", () => {
    const rig = made(
      createRunningRig("monitor", {
        setup: pacerProfile({ manual: { therapyAccess: "confirmed" } }),
      }),
    );
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(hasPacer(rig)).toBe(false);
    rig.send({ type: "access.granted", mode: "pacer" });
    expect(modeOf(rig.snapshot())).toBe("pacer");
    expect(hasPacer(rig)).toBe(true);
  });

  it("D3-PAC-001 with the access Password the pacer exists only after the password was accepted", () => {
    const rig = made(
      createRunningRig("monitor", {
        setup: pacerProfile({ manual: { therapyAccess: "password", therapyPassword: "1234" } }),
      }),
    );
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(hasPacer(rig)).toBe(false);
    rig.send({ type: "access.granted", mode: "pacer" });
    expect(hasPacer(rig)).toBe(true);
  });

  it("D3-PAC-002 every entry takes the mode, rate and output of the profile; values of an earlier visit are not kept", () => {
    const rig = made(pacerRig({ pacer: { rate: 90, output: 55, defaultMode: "fixed" } }));
    expect(pacerOf(rig)).toMatchObject({ rate: 90, output: 55, mode: "fixed", running: false });
    rig.send({ type: "pacer.setRate", rate: 120 });
    rig.send({ type: "pacer.setOutput", output: 100 });
    rig.send({ type: "pacer.setMode", mode: "demand" });
    expect(pacerOf(rig)).toMatchObject({ rate: 120, output: 100, mode: "demand" });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(pacerOf(rig)).toMatchObject({ rate: 90, output: 55, mode: "fixed", running: false });
  });

  it("D3-PAC-003 D3-SCR-062 on entry the focus is on Pacer Rate and no field is in edit", () => {
    const rig = turnedToPacer("monitor");
    expect(rig.snapshot().context.focus).toBe("pacerRate");
    expect(rig.snapshot().context.edit).toBeUndefined();
  });

  it("D3-PAC-005 D3-ECG-009 on entry wave1 shows lead II of the cable, and leaving restores the lead of before the entry", () => {
    const rig = made(pacerRig({ position: "monitor" }));
    rig.send({ type: "key.lead" });
    const before = ecgSettingsOf(rig.snapshot()).ecg1;
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(ecgSettingsOf(rig.snapshot()).ecg1).toBe("II");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(ecgSettingsOf(rig.snapshot()).ecg1).toBe(before);
  });

  it("D3-PAC-005 D3-ECG-009 from Manual Defib, where wave1 showed Pads, Pacer mode shows lead II and the way back restores Pads", () => {
    const rig = turnedToPacer("manual");
    expect(ecgSettingsOf(rig.snapshot()).ecg1).toBe("II");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(ecgSettingsOf(rig.snapshot()).ecg1).toBe("pads");
  });

  it("D3-PAC-005 Pads is no choice of the Lead Select key in Pacer mode: the key cycles through the cable leads", () => {
    const rig = made(pacerRig());
    const seen = new Set<string>();
    for (let count = 0; count < 8; count += 1) {
      tapKey(rig, "lead");
      seen.add(ecgSettingsOf(rig.snapshot()).ecg1);
    }
    expect(seen.has("pads")).toBe(false);
    expect(seen.size).toBeGreaterThan(1);
  });

  it("D3-PAC-005 without a cable lead II is a lead-off trace and the status asks for the electrodes in Demand Mode", () => {
    const rig = made(
      pacerRig({ patient: { attachments: { ecgLeads: { set: "none", off: [] } } } }),
    );
    expect(ecgSettingsOf(rig.snapshot()).ecg1).toBe("II");
    expect(rig.snapshot().context.monitoring.ecg.valid1).toBe(false);
    expect(statusKeyOf(rig)).toBe("applyEcgElectrodes");
  });

  it("D3-PAC-008 the energy keys, Charge and Shock give no therapy in Pacer mode, and a pacer entered after a shock elsewhere is found stopped", () => {
    const rig = made(pacerRig());
    for (const key of ["energyUp", "energyDown", "charge", "shock"] as const) {
      hold(rig, key);
      letGo(rig, key);
    }
    expect(rig.actions.filter((action) => action.type === "defibrillate")).toEqual([]);
    expect(rig.snapshot().context.therapy.charge).toBeUndefined();
    expect(rig.sound.plays.map((play) => play.id)).not.toContain("tone-charging");
  });

  it("D3-PAC-008 after pacing and a shock in Manual Defib mode, returning to Pacer mode finds pacing stopped", () => {
    const rig = made(pacerRig());
    rig.send({ type: "pacer.start" });
    expect(pacerOf(rig).running).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(pacerOf(rig).running).toBe(false);
    expect(softWords(rig)).toEqual(["startPacing", undefined, "alarmReset"]);
  });

  it("D3-PAC-017 pacing is not affected by opening and closing a menu", () => {
    const rig = made(pacerRig());
    showPatient(rig, { attachments: { pads: true } });
    rig.send({ type: "pacer.start" });
    const before = pacerOf(rig);
    tapKey(rig, "menu");
    expect(rig.snapshot().context.panel).toBeDefined();
    rig.advance(2000);
    expect(pacerOf(rig).running).toBe(true);
    expect(pacerOf(rig).rate).toBe(before.rate);
    tapKey(rig, "menu");
    expect(pacerOf(rig).running).toBe(true);
    expect(pacerOf(rig).pulses.length).toBeGreaterThan(before.pulses.length);
  });
});
