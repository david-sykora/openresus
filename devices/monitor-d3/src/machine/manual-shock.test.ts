import { describe, expect, it } from "vitest";

import { createRig } from "./machine-rig.test-support.js";
import {
  actionsOfType,
  chargeFully,
  manualProfile,
  manualRig,
  selectEnergy,
  shockLit,
  soundLog,
  statusNow,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";

describe("MonitorD3 manual shock", () => {
  it("D3-MAN-042 D3-MAN-043 D3-MAN-044 a shock while charged is delivered at the press: defibrillate with the energy, synchronized false, the new counter and the time; the counter rises", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.advance(1500);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toEqual([
      {
        type: "defibrillate",
        energyJ: 200,
        synchronized: false,
        shockNumber: 1,
        at: rig.clock.now(),
      },
    ]);
    expect(statusNow(rig).shockCount).toBe(1);
  });

  it.each([1, 360] as const)("D3-MAN-043 a shock at %i J sends that energy", (energy) => {
    const rig = manualRig();
    selectEnergy(rig, energy);
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ energyJ: energy, shockNumber: 1 }]);
  });

  it("D3-MAN-044 a delivered shock stops tone-charge-done, switches the light off, removes Disarm, shows Shock Delivered with the energy for 5 s; no tone plays at the shock", () => {
    const rig = manualRig();
    chargeFully(rig);
    const before = soundLog(rig).length;
    tapKey(rig, "shock");
    expect(soundLog(rig).slice(before)).toEqual(["stop tone-charge-done"]);
    expect(shockLit(rig)).toBe(false);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.message).toMatchObject({ kind: "shockDelivered", energyJ: 200 });
    rig.advance(4999);
    expect(therapyOf(rig).manual?.message?.kind).toBe("shockDelivered");
    rig.advance(1);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });

  it("D3-CTL-026 D3-MAN-042 the Shock key plays no key tone, with an effect or without one", () => {
    const rig = manualRig();
    tapKey(rig, "shock");
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(rig.sound.plays.filter((play) => play.id === "tone-key")).toHaveLength(1);
  });

  it.each(["ready", "charging", "message"] as const)(
    "D3-MAN-042 a press of shock in the state %s does nothing and plays no tone",
    (state) => {
      const rig = manualRig();
      if (state === "charging") {
        tapKey(rig, "charge");
        rig.advance(500);
      }
      if (state === "message") {
        chargeFully(rig);
        rig.send({ type: "therapy.disarm" });
      }
      const before = rig.log.length;
      const therapy = therapyOf(rig);
      tapKey(rig, "shock");
      expect(rig.log.slice(before)).toEqual([]);
      expect(therapyOf(rig)).toBe(therapy);
    },
  );

  it("D3-MAN-046 after a shock the energy stays; the next shock needs a new charge", () => {
    const rig = manualRig();
    selectEnergy(rig, 150);
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(therapyOf(rig).manual?.energyJ).toBe(150);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(1);
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([
      { shockNumber: 1 },
      { shockNumber: 2 },
    ]);
  });

  it("D3-MAN-047 the counter is one for the mission: it survives a mode change and counts on; a new mission starts at 0", () => {
    const rig = manualRig();
    chargeFully(rig);
    tapKey(rig, "shock");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([
      { shockNumber: 1 },
      { shockNumber: 2 },
    ]);
    expect(statusNow(rig).shockCount).toBe(2);
  });

  it("D3-ECG-050 a delivered shock raises the relearn of the ECG once; a refused one does not", () => {
    const rig = manualRig();
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(rig.events.filter((event) => event.type === "ecg.shockDelivered")).toHaveLength(1);
    const refused = manualRig({ pads: false });
    chargeFully(refused);
    tapKey(refused, "shock");
    expect(refused.events.filter((event) => event.type === "ecg.shockDelivered")).toHaveLength(0);
  });

  it("D3-MAN-061 a delivered shock is sent once and the display does not depend on the host: the same state when the host ignores every action", () => {
    const rig = manualRig();
    chargeFully(rig);
    tapKey(rig, "shock");
    rig.advance(10_000);
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(1);
    expect(therapyOf(rig)).toMatchObject({ shocks: 1, charge: undefined });
    expect(therapyOf(rig).manual).toMatchObject({ energyJ: 200, message: undefined });
  });

  it("D3-MAN-045 a shock with the pads off is refused: no defibrillate, the counter stays, the charge is removed internally, Impedance Too High shows 5 s", () => {
    const rig = manualRig({ pads: false });
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toEqual([]);
    expect(statusNow(rig).shockCount).toBe(0);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.message?.kind).toBe("impedanceHigh");
    expect(soundLog(rig)).toContain("stop tone-charge-done");
    rig.advance(5000);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });

  it("D3-MAN-045 D3-MAN-055 the refusal applies with the indicator shown or not", () => {
    for (const impedanceIndicator of [true, false]) {
      const rig = manualRig({
        manual: { impedanceIndicator },
        simulation: { padImpedanceOhm: 301 },
      });
      chargeFully(rig);
      tapKey(rig, "shock");
      expect(actionsOfType(rig, "defibrillate")).toEqual([]);
      expect(therapyOf(rig).manual?.message?.kind).toBe("impedanceHigh");
    }
  });

  // 1001 charge and shock cycles are about 4000 events through the settling of the alarms: 1.2 s on a
  // quiet machine, but over the 5 s default under the load of a full gate run, so the limit is explicit.
  const THOUSAND_SHOCKS_TIMEOUT_MS = 30_000;

  it(
    "D3-MAN-047 OQ-2448 the counter stops at 999, the most the protocol carries",
    () => {
      const rig = manualRig({ manual: { defaultEnergyAdu: 100 } });
      for (let count = 0; count < 1001; count += 1) {
        chargeFully(rig);
        tapKey(rig, "shock");
        rig.advance(5000);
      }
      expect(statusNow(rig).shockCount).toBe(999);
      expect(actionsOfType(rig, "defibrillate").at(-1)).toMatchObject({ shockNumber: 999 });
    },
    THOUSAND_SHOCKS_TIMEOUT_MS,
  );

  it("D3-MAN-043 the profile's setup does not need the pads on the patient before the charge: a charge without the patient is possible", () => {
    const rig = createRig({ setup: manualProfile() });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    tapKey(rig, "charge");
    expect(therapyOf(rig).charge?.phase).toBe("charging");
  });
});

describe("MonitorD3 shock times of the ECG rows", () => {
  it("D3-ECG-249 a delivered manual shock records the delivery time, the `at` of defibrillate, and a refused press records none", () => {
    const rig = manualRig();
    chargeFully(rig);
    expect(therapyOf(rig).shockTimesMs).toEqual([]);
    tapKey(rig, "shock");
    expect(therapyOf(rig).shockTimesMs).toEqual([rig.clock.now()]);
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ at: rig.clock.now() }]);
    const refused = manualRig({ pads: false });
    chargeFully(refused);
    tapKey(refused, "shock");
    expect(therapyOf(refused).shockTimesMs).toEqual([]);
  });

  it("D3-ECG-249 every delivered shock adds its time, oldest first", () => {
    const rig = manualRig();
    const times: number[] = [];
    for (let shock = 0; shock < 3; shock += 1) {
      chargeFully(rig);
      tapKey(rig, "shock");
      times.push(rig.clock.now());
      rig.advance(6000);
    }
    expect(therapyOf(rig).shockTimesMs).toEqual(times);
  });

  it("D3-ECG-249 D3-MAN-040 the removal of the charge by the auto disarm records no time", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.advance(120_000);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).shockTimesMs).toEqual([]);
  });
});
