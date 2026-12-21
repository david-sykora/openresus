import { describe, expect, it } from "vitest";

import {
  DeviceActionSchema,
  MONITOR_G1_ENERGIES_J,
  MonitorG1StatusSchema,
} from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";

import {
  CHARGE_FULL_PERCENT,
  CHARGE_STEP_MS,
  CHARGE_STEP_PERCENT,
  SYNC_SCAN_MS,
  SYNC_WINDOW_MS,
  defibrillationViewOf,
  statusOf,
} from "./machine/index.js";
import { startMachine } from "./machine.test-support.js";
import {
  ASYSTOLE,
  attachedPatient,
  monitoredPatient,
  patientWith,
  sinusStartingAt,
} from "./patient.test-support.js";

import type { DefibrillationState, DefibrillationView } from "./machine/index.js";
import type { StartedMachine } from "./machine.test-support.js";

/** The time a whole charge takes: 25 steps of 100 ms (G1-DEF-005). */
const CHARGE_MS = 2500;

/** The R peaks of the sinus rhythm at 80 per minute of the test patient that starts at 0: 205 ms and every 750 ms after. */
const PEAK_MS = 205;
const PERIOD_MS = 750;

/** A machine with the pads and the cuff attached, in the phase `idle`. */
function ready(startMs = 0): StartedMachine {
  const machine = startMachine(startMs);
  machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
  return machine;
}

/** A machine whose charge is complete. */
function charged(startMs = 0): StartedMachine {
  const machine = ready(startMs);
  machine.actor.send({ type: "charge.press" });
  machine.clock.advanceBy(CHARGE_MS);
  return machine;
}

/** A machine that has charged, switched SYNC on and pressed `SHOCK`: the shock waits. */
function waiting(startMs = 0): StartedMachine {
  const machine = charged(startMs);
  machine.actor.send({ type: "sync.toggle" });
  machine.actor.send({ type: "shock.press" });
  return machine;
}

/** A machine that is charged with SYNC on, at the time 2500 of its clock. */
function chargedWithSync(): StartedMachine {
  const machine = charged();
  machine.actor.send({ type: "sync.toggle" });
  return machine;
}

/** Moves the clock of a machine forward to a time. */
function advanceTo(machine: StartedMachine, timeMs: number): void {
  machine.clock.advanceBy(timeMs - machine.clock.now());
}

/** The defibrillation context of a machine. */
function defibOf(machine: StartedMachine): DefibrillationState {
  return machine.actor.getSnapshot().context.defibrillation;
}

/** The view of the block of a machine. */
function viewOf(machine: StartedMachine): DefibrillationView {
  return defibrillationViewOf(machine.actor.getSnapshot().context);
}

/** The actions of a machine that are not `powerChanged`. */
function sent(machine: StartedMachine): readonly DeviceAction[] {
  return machine.actions.filter((action) => action.type !== "powerChanged");
}

describe("MonitorG1 energy", () => {
  it("G1-DEF-001 the energies are 50, 75, 100, 120, 150, 170, 200 and 360 J and the default is 200 J", () => {
    expect([...MONITOR_G1_ENERGIES_J]).toEqual([50, 75, 100, 120, 150, 170, 200, 360]);
    expect(defibOf(ready()).energyJ).toBe(200);
  });

  it("G1-DEF-001 − selects the next lower energy of the list, + the next higher one, down to 50 J and up to 360 J", () => {
    const machine = ready();
    const walk = (direction: "down" | "up"): number[] => {
      const seen: number[] = [];
      for (let press = 0; press < 8; press += 1) {
        machine.actor.send({ type: "energy.step", direction });
        seen.push(defibOf(machine).energyJ);
      }
      return seen;
    };
    expect(walk("down")).toEqual([170, 150, 120, 100, 75, 50, 50, 50]);
    expect(walk("up")).toEqual([75, 100, 120, 150, 170, 200, 360, 360]);
  });

  it("G1-DEF-001 OQ-2566 a press at the end of the list changes nothing and the button stays enabled", () => {
    const machine = ready();
    for (let press = 0; press < 10; press += 1) {
      machine.actor.send({ type: "energy.step", direction: "up" });
    }
    const before = defibOf(machine);
    machine.actor.send({ type: "energy.step", direction: "up" });
    expect(defibOf(machine)).toEqual(before);
    expect(before.energyJ).toBe(360);
    expect(viewOf(machine).energyEnabled).toBe(true);
    expect(sent(machine)).toEqual([]);
  });

  it("G1-DEF-002 the stepper is enabled in idle with or without pads and disabled while charging and charged; a press then changes nothing", () => {
    const padless = startMachine();
    expect(viewOf(padless).energyEnabled).toBe(true);
    padless.actor.send({ type: "energy.step", direction: "down" });
    expect(defibOf(padless).energyJ).toBe(170);

    const machine = ready();
    expect(viewOf(machine).energyEnabled).toBe(true);
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine).energyEnabled).toBe(false);
    machine.actor.send({ type: "energy.step", direction: "down" });
    expect(defibOf(machine).energyJ).toBe(200);
    machine.clock.advanceBy(CHARGE_MS);
    expect(viewOf(machine).energyEnabled).toBe(false);
    machine.actor.send({ type: "energy.step", direction: "up" });
    expect(defibOf(machine).energyJ).toBe(200);
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine).energyEnabled).toBe(true);
  });

  it("G1-PLT-032 the status reports the selected energy at each press", () => {
    const machine = ready();
    machine.actor.send({ type: "energy.step", direction: "down" });
    expect(statusOf(machine.actor.getSnapshot().context).selectedEnergyJ).toBe(170);
    machine.actor.send({ type: "energy.step", direction: "up" });
    machine.actor.send({ type: "energy.step", direction: "up" });
    expect(
      MonitorG1StatusSchema.parse(statusOf(machine.actor.getSnapshot().context)),
    ).toMatchObject({ selectedEnergyJ: 360 });
  });
});

describe("MonitorG1 charge", () => {
  it("G1-DEF-004 a press of Charge with the pads attached starts charging at 0 % and clears the last message", () => {
    const machine = charged();
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine)).toMatchObject({ phase: "idle", message: { kind: "disarmed" } });
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine)).toMatchObject({
      phase: "charging",
      chargePercent: 0,
      message: undefined,
    });
    expect(machine.actor.getSnapshot().value).toMatchObject({ on: { defibrillation: "charging" } });
  });

  it("G1-DEF-004 a press while charging and a press without pads are ignored", () => {
    const machine = ready();
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_STEP_MS * 3);
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine)).toMatchObject({ phase: "charging", chargePercent: 12 });

    const padless = startMachine();
    padless.actor.send({ type: "charge.press" });
    expect(defibOf(padless).phase).toBe("idle");
    padless.actor.send({ type: "patient.updated", snapshot: patientWith() });
    padless.actor.send({ type: "charge.press" });
    expect(defibOf(padless).phase).toBe("idle");
  });

  it("G1-DEF-005 charging adds 4 % every 100 ms: 0, 4, 8 to 96 % while charging and complete at 100 % after 2.5 s", () => {
    expect([CHARGE_STEP_MS, CHARGE_STEP_PERCENT, CHARGE_FULL_PERCENT]).toEqual([100, 4, 100]);
    const machine = ready(1000);
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine).chargePercent).toBe(0);
    machine.clock.advanceBy(CHARGE_STEP_MS - 1);
    expect(defibOf(machine).chargePercent).toBe(0);
    machine.clock.advanceBy(1);
    expect(defibOf(machine)).toMatchObject({ phase: "charging", chargePercent: 4 });
    for (let step = 2; step <= 24; step += 1) {
      machine.clock.advanceBy(CHARGE_STEP_MS);
      expect(defibOf(machine)).toMatchObject({ phase: "charging", chargePercent: 4 * step });
    }
    expect(defibOf(machine).chargePercent).toBe(96);
    machine.clock.advanceBy(CHARGE_STEP_MS - 1);
    expect(defibOf(machine).phase).toBe("charging");
    machine.clock.advanceBy(1);
    expect(defibOf(machine)).toMatchObject({ phase: "charged", chargePercent: 100 });
    expect(machine.clock.now()).toBe(1000 + CHARGE_MS);
  });

  it("G1-DEF-006 G1-DEF-011 while charging the status line reads Charging… N % and the bar follows the charge; while charged the bar is full and the line empty", () => {
    const machine = ready();
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(1000);
    expect(viewOf(machine)).toMatchObject({
      status: { kind: "charging", percent: 40 },
      chargePercent: 40,
    });
    machine.clock.advanceBy(CHARGE_MS);
    expect(viewOf(machine)).toMatchObject({ status: { kind: "empty" }, chargePercent: 100 });
  });

  it("G1-DEF-007 while charged Disarm stands in the place of Charge, SHOCK is enabled and nothing else says so", () => {
    const machine = charged();
    expect(viewOf(machine)).toEqual({
      status: { kind: "empty" },
      chargeKind: "disarm",
      chargeEnabled: true,
      shockEnabled: true,
      energyEnabled: false,
      chargePercent: 100,
      energyJ: 200,
      syncOn: false,
    });
    expect(statusOf(machine.actor.getSnapshot().context).shockCount).toBe(0);
  });

  it("G1-DEF-007 while charging Charge and SHOCK are disabled", () => {
    const machine = ready();
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine)).toMatchObject({
      chargeKind: "charge",
      chargeEnabled: false,
      shockEnabled: false,
    });
  });

  it("G1-DEF-008 OQ-2560 a charge is never removed by time: after an hour it is still held", () => {
    const machine = charged();
    machine.clock.advanceBy(3_600_000);
    expect(defibOf(machine)).toMatchObject({ phase: "charged", chargePercent: 100 });
    expect(viewOf(machine).shockEnabled).toBe(true);
    expect(sent(machine)).toEqual([]);
  });

  it("G1-DEF-009 G1-PLT-011 Disarm disarms without a shock: idle, 0 %, the line `Disarmed, no shock`, no action", () => {
    const machine = charged();
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine)).toMatchObject({
      phase: "idle",
      chargePercent: 0,
      message: { kind: "disarmed" },
      shockCount: 0,
    });
    expect(viewOf(machine)).toMatchObject({
      status: { kind: "disarmed" },
      chargeKind: "charge",
      chargeEnabled: true,
      shockEnabled: false,
    });
    expect(sent(machine)).toEqual([]);
  });

  it("G1-PLT-011 charging, the steps of the charge and the disarm send no action", () => {
    const machine = charged();
    machine.actor.send({ type: "charge.press" });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(1000);
    expect(sent(machine)).toEqual([]);
  });
});

describe("MonitorG1 shock", () => {
  it("G1-DEF-010 G1-PLT-011 G1-DEF-014 SHOCK with SYNC off delivers at once: idle, 0 %, one more shock, Shock delivered: 200 J and one defibrillate", () => {
    const machine = charged(5000);
    machine.actor.send({ type: "shock.press" });
    expect(defibOf(machine)).toMatchObject({
      phase: "idle",
      chargePercent: 0,
      shockCount: 1,
      message: { kind: "shock", energyJ: 200 },
    });
    expect(sent(machine)).toEqual([
      { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at: 7500 },
    ]);
    expect(DeviceActionSchema.parse(sent(machine)[0])).toEqual(sent(machine)[0]);
    expect(viewOf(machine).status).toEqual({ kind: "shock", energyJ: 200 });
    machine.actor.send({ type: "shock.press" });
    expect(sent(machine)).toHaveLength(1);
  });

  it("G1-DEF-010 the shock carries the selected energy", () => {
    const machine = ready();
    machine.actor.send({ type: "energy.step", direction: "up" });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "shock.press" });
    expect(sent(machine)).toMatchObject([{ type: "defibrillate", energyJ: 360 }]);
    expect(viewOf(machine).status).toEqual({ kind: "shock", energyJ: 360 });
  });

  it("G1-DEF-014 G1-PLT-032 the count starts at 0, rises by 1 with each shock and is the shockNumber and the status field", () => {
    const machine = ready();
    expect(statusOf(machine.actor.getSnapshot().context).shockCount).toBe(0);
    for (const number of [1, 2, 3]) {
      machine.actor.send({ type: "charge.press" });
      machine.clock.advanceBy(CHARGE_MS);
      machine.actor.send({ type: "shock.press" });
      expect(statusOf(machine.actor.getSnapshot().context).shockCount).toBe(number);
    }
    expect(
      sent(machine).map((action) => (action.type === "defibrillate" ? action.shockNumber : 0)),
    ).toEqual([1, 2, 3]);
  });

  it("G1-DEF-014 OQ-2567 the count stops at 999: the 1000th shock is delivered and reported with shockNumber 999", () => {
    const machine = ready();
    for (let shock = 0; shock < 1000; shock += 1) {
      machine.actor.send({ type: "charge.press" });
      machine.clock.advanceBy(CHARGE_MS);
      machine.actor.send({ type: "shock.press" });
    }
    const numbers = sent(machine).map((action) =>
      action.type === "defibrillate" ? action.shockNumber : 0,
    );
    expect(numbers).toHaveLength(1000);
    expect(numbers[997]).toBe(998);
    expect(numbers[998]).toBe(999);
    expect(numbers[999]).toBe(999);
    expect(statusOf(machine.actor.getSnapshot().context).shockCount).toBe(999);
    expect(defibOf(machine).message).toEqual({ kind: "shock", energyJ: 200 });
  });

  it("G1-DEF-011 the last message stays until the next charge starts", () => {
    const machine = charged();
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(60_000);
    expect(viewOf(machine).status).toEqual({ kind: "shock", energyJ: 200 });
    machine.actor.send({ type: "energy.step", direction: "down" });
    expect(viewOf(machine).status).toEqual({ kind: "shock", energyJ: 200 });
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine).status).toEqual({ kind: "charging", percent: 0 });
  });

  it("G1-DEF-015 a shock changes nothing but the block and its own shock artefact: the pacing state and the NIBP state stay, and a pacing press neither stops a charge nor a shock", () => {
    const machine = charged();
    const { nibp } = machine.actor.getSnapshot().context;
    machine.actor.send({ type: "pacing.press" });
    const { pacing } = machine.actor.getSnapshot().context;
    expect(pacing.on).toBe(true);
    expect(defibOf(machine).phase).toBe("charged");
    machine.actor.send({ type: "shock.press" });
    const after = machine.actor.getSnapshot().context;
    expect(after.pacing).toEqual(pacing);
    expect(after.nibp).toEqual(nibp);
    expect(sent(machine).map((action) => action.type)).toEqual(["pacingChanged", "defibrillate"]);
  });
});

describe("MonitorG1 status line and pads", () => {
  it("G1-DEF-011 the status line shows the first that applies: pads, charging, notice, last message, ready, empty", () => {
    const machine = startMachine();
    expect(viewOf(machine).status).toEqual({ kind: "noPads" });
    machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    expect(viewOf(machine).status).toEqual({ kind: "ready" });
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine).status).toEqual({ kind: "charging", percent: 0 });
    machine.clock.advanceBy(CHARGE_MS);
    expect(viewOf(machine).status).toEqual({ kind: "empty" });
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine).status).toEqual({ kind: "disarmed" });
    machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
    expect(viewOf(machine).status).toEqual({ kind: "noPads" });
    machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    expect(viewOf(machine).status).toEqual({ kind: "disarmed" });
  });

  it("G1-DEF-012 without the pads Charge is disabled and the line reads Attach the pads; the stepper and the SYNC toggle stay usable; with the pads again Charge is enabled", () => {
    const machine = startMachine();
    machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
    expect(viewOf(machine)).toMatchObject({
      status: { kind: "noPads" },
      chargeEnabled: false,
      shockEnabled: false,
      energyEnabled: true,
    });
    machine.actor.send({ type: "energy.step", direction: "up" });
    machine.actor.send({ type: "sync.toggle" });
    expect(defibOf(machine)).toMatchObject({ energyJ: 360, sync: true });
    machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    expect(viewOf(machine)).toMatchObject({ status: { kind: "ready" }, chargeEnabled: true });
  });

  it.each([
    ["while charging", 700],
    ["while charged", CHARGE_MS],
  ])(
    "G1-DEF-013 OQ-2564 pads removed %s remove the charge at once: idle, 0 %, the message cleared, Attach the pads, no action",
    (_when, after) => {
      const machine = ready();
      machine.actor.send({ type: "charge.press" });
      machine.clock.advanceBy(after);
      machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
      expect(defibOf(machine)).toMatchObject({
        phase: "idle",
        chargePercent: 0,
        message: undefined,
        noQrs: false,
        wait: undefined,
      });
      expect(viewOf(machine).status).toEqual({ kind: "noPads" });
      expect(machine.actor.getSnapshot().context.snapshot?.attachments.pads).toBe(false);
      machine.clock.advanceBy(CHARGE_MS);
      expect(defibOf(machine).phase).toBe("idle");
      expect(sent(machine)).toEqual([]);
      machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
      expect(viewOf(machine).status).toEqual({ kind: "ready" });
    },
  );

  it("G1-DEF-013 OQ-2564 pads removed while a synchronised shock waits cancel it and the charge", () => {
    const machine = waiting();
    machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
    expect(defibOf(machine)).toMatchObject({ phase: "idle", wait: undefined, sync: true });
    machine.clock.advanceBy(SYNC_WINDOW_MS + 100);
    expect(sent(machine).map((action) => action.type)).toEqual(["syncChanged"]);
    expect(viewOf(machine).status).toEqual({ kind: "noPads" });
  });

  it("G1-DEF-013 a snapshot that keeps the pads leaves the charge and the shock alone", () => {
    const machine = charged();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { hr: 90 } }),
    });
    expect(defibOf(machine).phase).toBe("charged");
    expect(machine.actor.getSnapshot().context.snapshot?.vitals.hr).toBe(90);
  });
});

describe("MonitorG1 SYNC toggle", () => {
  it("G1-SYN-001 G1-PLT-012 G1-SYN-002 SYNC is off at the start and sends nothing then; each press switches it and sends syncChanged { on, at } without mode once", () => {
    const machine = ready(300);
    expect(defibOf(machine).sync).toBe(false);
    expect(sent(machine)).toEqual([]);
    machine.actor.send({ type: "sync.toggle" });
    machine.clock.advanceBy(50);
    machine.actor.send({ type: "sync.toggle" });
    expect(sent(machine)).toEqual([
      { type: "syncChanged", on: true, at: 300 },
      { type: "syncChanged", on: false, at: 350 },
    ]);
    for (const action of sent(machine)) {
      expect(DeviceActionSchema.parse(action)).toEqual(action);
      expect(action).not.toHaveProperty("mode");
    }
  });

  it("G1-SYN-002 G1-PLT-032 the toggle works in every phase and the status reports SYNC at each toggle", () => {
    const machine = ready();
    const flag = (): boolean => statusOf(machine.actor.getSnapshot().context).sync.on;
    machine.actor.send({ type: "sync.toggle" });
    expect(flag()).toBe(true);
    machine.actor.send({ type: "charge.press" });
    machine.actor.send({ type: "sync.toggle" });
    expect(flag()).toBe(false);
    expect(defibOf(machine)).toMatchObject({ phase: "charging", chargePercent: 0 });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "sync.toggle" });
    expect(flag()).toBe(true);
    expect(defibOf(machine).phase).toBe("charged");
    const padless = startMachine();
    padless.actor.send({ type: "sync.toggle" });
    expect(statusOf(padless.actor.getSnapshot().context).sync.on).toBe(true);
  });

  it("G1-SYN-002 OQ-2561 SYNC stays on after a shock and after Disarm; nothing else switches it", () => {
    const machine = ready();
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine).sync).toBe(true);
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(SYNC_WINDOW_MS);
    machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
    machine.actor.send({ type: "energy.step", direction: "up" });
    expect(defibOf(machine).sync).toBe(true);
    expect(sent(machine).filter((action) => action.type === "syncChanged")).toHaveLength(1);
  });

  it("G1-SYN-008 a press of SHOCK with SYNC on while the phase is not charged does nothing", () => {
    const machine = ready();
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(400);
    machine.actor.send({ type: "shock.press" });
    expect(defibOf(machine)).toMatchObject({ phase: "charging", wait: undefined, shockCount: 0 });
    machine.clock.advanceBy(SYNC_WINDOW_MS + CHARGE_MS);
    expect(sent(machine).map((action) => action.type)).toEqual(["syncChanged"]);
  });
});

describe("MonitorG1 synchronised shock", () => {
  it("G1-SYN-005 G1-SYN-008 G1-PLT-011 with SYNC on one press waits and the shock is delivered at the next R peak: synchronized true, at the time of the peak", () => {
    const machine = chargedWithSync();
    advanceTo(machine, 3500);
    machine.actor.send({ type: "shock.press" });
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toEqual([]);
    expect(machine.actor.getSnapshot().value).toMatchObject({ on: { defibrillation: "waiting" } });
    // The peaks are 205 + 750 k: 3205, 3955, so the next one at or after 3500 is 3955.
    // The scan finds a peak at the end of the 50 ms step that holds it: the one of 3950 to 4000.
    advanceTo(machine, 3500 + 10 * SYNC_SCAN_MS - 1);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toEqual([]);
    advanceTo(machine, 3500 + 10 * SYNC_SCAN_MS);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toEqual([
      { type: "defibrillate", energyJ: 200, synchronized: true, shockNumber: 1, at: 3955 },
    ]);
    expect(defibOf(machine)).toMatchObject({
      phase: "idle",
      chargePercent: 0,
      shockCount: 1,
      sync: true,
      wait: undefined,
      message: { kind: "shockSync", energyJ: 200 },
    });
    expect(viewOf(machine).status).toEqual({ kind: "shockSync", energyJ: 200 });
    machine.clock.advanceBy(10_000);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toHaveLength(1);
  });

  it("G1-SYN-005 a peak at the time of the press counts: it is the first with its R peak at or after the press", () => {
    const machine = chargedWithSync();
    advanceTo(machine, PEAK_MS + 4 * PERIOD_MS);
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(SYNC_SCAN_MS);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toMatchObject([
      { synchronized: true, at: PEAK_MS + 4 * PERIOD_MS },
    ]);
  });

  it("G1-SYN-005 a peak one millisecond before the press does not count: the next peak is used", () => {
    const machine = chargedWithSync();
    advanceTo(machine, PEAK_MS + 4 * PERIOD_MS + 1);
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(PERIOD_MS + SYNC_SCAN_MS);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toMatchObject([
      { at: PEAK_MS + 5 * PERIOD_MS },
    ]);
  });

  it("G1-SYN-006 OQ-2565 without a QRS the shock is not delivered after 2 s: the charge is kept, no action, the line reads No QRS – shock not delivered", () => {
    const machine = startMachine();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE }),
    });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(SYNC_WINDOW_MS - 1);
    expect(viewOf(machine).status).toEqual({ kind: "empty" });
    machine.clock.advanceBy(1);
    expect(defibOf(machine)).toMatchObject({ phase: "charged", noQrs: true, wait: undefined });
    expect(viewOf(machine)).toMatchObject({
      status: { kind: "noQrs" },
      chargeKind: "disarm",
      shockEnabled: true,
      chargePercent: 100,
    });
    expect(sent(machine).map((action) => action.type)).toEqual(["syncChanged"]);
    machine.clock.advanceBy(60_000);
    expect(viewOf(machine).status).toEqual({ kind: "noQrs" });
  });

  it.each([
    ["a QRS 1999 ms after the press is within the window and is delivered at", 4294, true],
    ["a QRS exactly 2000 ms after the press is not within the window", 4295, false],
  ])("G1-SYN-006 %s", (_name, startedAtMs, delivered) => {
    // The press is at 2500, the end of the charge; the rhythm starts so that its first R peak is at 4499 or 4500 ms.
    const machine = startMachine();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: sinusStartingAt(startedAtMs) }),
    });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(SYNC_WINDOW_MS);
    expect(machine.clock.now()).toBe(CHARGE_MS + SYNC_WINDOW_MS);
    const shocks = sent(machine).filter((action) => action.type === "defibrillate");
    if (delivered) {
      expect(shocks).toMatchObject([{ synchronized: true, at: 4499 }]);
      expect(defibOf(machine).noQrs).toBe(false);
    } else {
      expect(shocks).toEqual([]);
      expect(defibOf(machine)).toMatchObject({ phase: "charged", noQrs: true });
    }
  });

  it("G1-SYN-006 the notice stays until the next press of SHOCK, a toggle, Disarm, a shock or the removal of the charge", () => {
    const noQrs = (): StartedMachine => {
      const machine = startMachine();
      machine.actor.send({
        type: "patient.updated",
        snapshot: attachedPatient({ rhythm: ASYSTOLE }),
      });
      machine.actor.send({ type: "charge.press" });
      machine.clock.advanceBy(CHARGE_MS);
      machine.actor.send({ type: "sync.toggle" });
      machine.actor.send({ type: "shock.press" });
      machine.clock.advanceBy(SYNC_WINDOW_MS);
      return machine;
    };
    const noticeOf = (machine: StartedMachine): boolean => defibOf(machine).noQrs;
    expect(noticeOf(noQrs())).toBe(true);

    const pressed = noQrs();
    pressed.actor.send({ type: "shock.press" });
    expect(noticeOf(pressed)).toBe(false);
    expect(viewOf(pressed).status).toEqual({ kind: "empty" });

    const toggled = noQrs();
    toggled.actor.send({ type: "sync.toggle" });
    expect(defibOf(toggled)).toMatchObject({ noQrs: false, phase: "charged", sync: false });
    expect(viewOf(toggled).status).toEqual({ kind: "empty" });
    toggled.actor.send({ type: "shock.press" });
    expect(defibOf(toggled)).toMatchObject({
      phase: "idle",
      message: { kind: "shock", energyJ: 200 },
    });

    const disarmed = noQrs();
    disarmed.actor.send({ type: "charge.press" });
    expect(viewOf(disarmed).status).toEqual({ kind: "disarmed" });

    const removed = noQrs();
    removed.actor.send({ type: "patient.updated", snapshot: patientWith({ rhythm: ASYSTOLE }) });
    expect(defibOf(removed)).toMatchObject({ noQrs: false, phase: "idle" });
    expect(viewOf(removed).status).toEqual({ kind: "noPads" });
  });

  it("G1-SYN-006 a QRS that comes after a press that gave up is delivered at the next press", () => {
    const machine = startMachine();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE }),
    });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(SYNC_WINDOW_MS);
    expect(defibOf(machine).noQrs).toBe(true);
    machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(PERIOD_MS + SYNC_SCAN_MS);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toMatchObject([
      { synchronized: true },
    ]);
  });

  it("G1-SYN-006 without a valid ECG source no QRS is detected: the pads are the source and lead II is not on", () => {
    const machine = startMachine();
    machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    machine.actor.send({ type: "lead.select", source: "ii" });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(CHARGE_MS);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(SYNC_WINDOW_MS);
    expect(defibOf(machine).noQrs).toBe(true);
    machine.actor.send({ type: "patient.updated", snapshot: monitoredPatient() });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(PERIOD_MS + SYNC_SCAN_MS);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toHaveLength(1);
  });

  it("G1-SYN-007 while the shock waits the screen keeps the charged look; a further press of SHOCK is ignored", () => {
    const machine = charged();
    const chargedView = viewOf(machine);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    expect(viewOf(machine)).toEqual({ ...chargedView, syncOn: true });
    machine.actor.send({ type: "shock.press" });
    expect(defibOf(machine).wait).toBeDefined();
    machine.clock.advanceBy(PERIOD_MS + SYNC_SCAN_MS);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toHaveLength(1);
  });

  it("G1-SYN-007 Disarm cancels the wait as G1-DEF-009 says: no shock, no action, the line `Disarmed, no shock`", () => {
    const machine = waiting();
    machine.actor.send({ type: "charge.press" });
    expect(defibOf(machine)).toMatchObject({
      phase: "idle",
      wait: undefined,
      message: { kind: "disarmed" },
    });
    machine.clock.advanceBy(SYNC_WINDOW_MS);
    expect(sent(machine).map((action) => action.type)).toEqual(["syncChanged"]);
  });

  it("G1-SYN-007 a SYNC toggle cancels the wait and leaves the charge and an empty status line", () => {
    const machine = waiting();
    machine.actor.send({ type: "sync.toggle" });
    expect(defibOf(machine)).toMatchObject({
      phase: "charged",
      wait: undefined,
      noQrs: false,
      sync: false,
    });
    expect(viewOf(machine).status).toEqual({ kind: "empty" });
    machine.clock.advanceBy(SYNC_WINDOW_MS);
    expect(sent(machine).map((action) => action.type)).toEqual(["syncChanged", "syncChanged"]);
    machine.actor.send({ type: "shock.press" });
    expect(sent(machine).at(-1)).toMatchObject({ type: "defibrillate", synchronized: false });
  });

  it("G1-SYN-005 OQ-2611 the wait scans every 50 ms from the press on and the scan moves forward by the step", () => {
    expect(SYNC_SCAN_MS).toBe(50);
    const machine = waiting();
    expect(defibOf(machine).wait).toEqual({
      pressedAtMs: CHARGE_MS,
      scannedUntilMs: CHARGE_MS,
    });
    machine.clock.advanceBy(SYNC_SCAN_MS);
    expect(defibOf(machine).wait).toEqual({
      pressedAtMs: CHARGE_MS,
      scannedUntilMs: CHARGE_MS + SYNC_SCAN_MS,
    });
  });
});

describe("MonitorG1 shock times of the ECG trace", () => {
  function shockTimes(machine: StartedMachine): readonly number[] {
    return defibOf(machine).shockTimesMs;
  }

  it("G1-ECG-011 a shock without SYNC records the time of its defibrillate action", () => {
    const machine = charged(5000);
    expect(shockTimes(machine)).toEqual([]);
    machine.actor.send({ type: "shock.press" });
    expect(shockTimes(machine)).toEqual([7500]);
    expect(sent(machine)).toMatchObject([{ type: "defibrillate", at: 7500 }]);
  });

  it("G1-ECG-011 a synchronised shock records the time of the R peak, the `at` of its defibrillate action", () => {
    const machine = chargedWithSync();
    advanceTo(machine, 3500);
    machine.actor.send({ type: "shock.press" });
    advanceTo(machine, 3500 + 10 * SYNC_SCAN_MS);
    expect(shockTimes(machine)).toEqual([3955]);
    expect(sent(machine).filter((action) => action.type === "defibrillate")).toMatchObject([
      { synchronized: true, at: 3955 },
    ]);
  });

  it("G1-ECG-011 every shock adds its time, oldest first", () => {
    const machine = ready();
    const times: number[] = [];
    for (let shock = 0; shock < 3; shock += 1) {
      machine.actor.send({ type: "charge.press" });
      machine.clock.advanceBy(CHARGE_MS);
      machine.actor.send({ type: "shock.press" });
      times.push(machine.clock.now());
    }
    expect(shockTimes(machine)).toEqual(times);
  });

  it("G1-ECG-011 the list is bounded: the 1001st shock drops the oldest time", () => {
    const machine = ready();
    for (let shock = 0; shock < 1001; shock += 1) {
      machine.actor.send({ type: "charge.press" });
      machine.clock.advanceBy(CHARGE_MS);
      machine.actor.send({ type: "shock.press" });
    }
    expect(shockTimes(machine)).toHaveLength(1000);
    expect(shockTimes(machine).at(-1)).toBe(machine.clock.now());
  });

  it("G1-ECG-011 Disarm, a removed charge and a synchronised shock without a QRS record no time", () => {
    const disarmed = charged();
    disarmed.actor.send({ type: "charge.press" });
    expect(shockTimes(disarmed)).toEqual([]);
    const removed = charged();
    removed.actor.send({ type: "patient.updated", snapshot: patientWith() });
    expect(shockTimes(removed)).toEqual([]);
    const noQrs = startMachine();
    noQrs.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE }),
    });
    noQrs.actor.send({ type: "charge.press" });
    noQrs.clock.advanceBy(CHARGE_MS);
    noQrs.actor.send({ type: "sync.toggle" });
    noQrs.actor.send({ type: "shock.press" });
    noQrs.clock.advanceBy(SYNC_WINDOW_MS + SYNC_SCAN_MS);
    expect(shockTimes(noQrs)).toEqual([]);
  });
});
