import { describe, expect, it } from "vitest";

import {
  MONITOR_G1_ENERGIES_J,
  MonitorG1StatusSchema,
  SetupProfileIdSchema,
} from "@openresus/protocol";

import {
  cuffAttachedIn,
  defibrillationViewOf,
  nibpViewOf,
  pacingViewOf,
  padsAttachedIn,
  statusOf,
  vitalsOf,
} from "./machine/index.js";
import { startMachine } from "./machine.test-support.js";
import { attachedPatient, patientWith } from "./patient.test-support.js";

import type { MonitorG1Event } from "./machine/index.js";

/** The presses of the pacing steppers while pacing is off: local, they send nothing (G1-PLT-015). */
const LOCAL_PRESSES: readonly MonitorG1Event[] = [
  { type: "pacing.rateStep", direction: "up" },
  { type: "pacing.currentStep", direction: "down" },
];

describe("MonitorG1 machine", () => {
  it("G1-PWR-001 the machine is on from the start and has one idle region for each area: monitoring, NIBP, defibrillation and pacing", () => {
    const { actor } = startMachine();
    expect(actor.getSnapshot().value).toEqual({
      on: { monitoring: "idle", nibp: "idle", defibrillation: "idle", pacing: "idle" },
    });
    expect(actor.getSnapshot().status).toBe("active");
  });

  it("G1-PWR-001 the device sends exactly one powerChanged on, at the time of the clock, and never one off", () => {
    const { actor, actions } = startMachine(2500);
    expect(actions).toEqual([{ type: "powerChanged", on: true, at: 2500 }]);
    actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    for (const press of LOCAL_PRESSES) {
      actor.send(press);
    }
    actor.stop();
    expect(actions).toHaveLength(1);
  });

  it("G1-PLT-003 the time of the action is the whole milliseconds of the injected clock, never negative", () => {
    expect(startMachine(1234.6).actions).toEqual([{ type: "powerChanged", on: true, at: 1235 }]);
    expect(startMachine(-5).actions).toEqual([{ type: "powerChanged", on: true, at: 0 }]);
  });

  it("G1-PWR-004 G1-SET-002 the start state: Pads, SYNC off, 200 J, no charge, no shocks, pacing off at 70 /min and 60 mA, NIBP idle", () => {
    const { context } = startMachine().actor.getSnapshot();
    expect(context.ecgSource).toBe("pads");
    expect(context.defibrillation).toEqual({
      phase: "idle",
      chargePercent: 0,
      energyJ: 200,
      sync: false,
      shockCount: 0,
      shockTimesMs: [],
      message: undefined,
      noQrs: false,
      wait: undefined,
      syncSinceMs: undefined,
    });
    expect(context.pacing).toEqual({ on: false, rateBpm: 70, currentMa: 60, pulses: [] });
    expect(context.nibp).toEqual({
      phase: "idle",
      cuffMmHg: 0,
      result: undefined,
      armedFailure: undefined,
    });
    expect(context.snapshot).toBeUndefined();
    expect(context.setupProfileId).toBe("factory");
    expect(MONITOR_G1_ENERGIES_J).toContain(context.defibrillation.energyJ);
  });

  it("G1-PWR-004 OQ-2520 the start is the same every time: nothing is kept between two machines", () => {
    const first = startMachine();
    first.actor.send({
      type: "setup.applied",
      profileId: SetupProfileIdSchema.parse("als-training"),
    });
    first.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    const second = startMachine();
    expect(second.actor.getSnapshot().context.setupProfileId).toBe("factory");
    expect(second.actor.getSnapshot().context.snapshot).toBeUndefined();
  });

  it("G1-PLT-001 the machine keeps the latest patient snapshot", () => {
    const { actor } = startMachine();
    const first = patientWith();
    const second = attachedPatient({ vitals: { hr: 90 } });
    actor.send({ type: "patient.updated", snapshot: first });
    expect(actor.getSnapshot().context.snapshot).toBe(first);
    actor.send({ type: "patient.updated", snapshot: second });
    expect(actor.getSnapshot().context.snapshot).toBe(second);
  });

  it("G1-SET-004 an applied profile changes only the profile id: the status is factory until the first command and then the id of the last one", () => {
    const { actor } = startMachine();
    const before = actor.getSnapshot().context;
    expect(statusOf(before).setupProfileId).toBe("factory");
    actor.send({ type: "setup.applied", profileId: SetupProfileIdSchema.parse("als-training") });
    const after = actor.getSnapshot().context;
    expect(statusOf(after).setupProfileId).toBe("als-training");
    expect({ ...after, setupProfileId: before.setupProfileId }).toEqual(before);
    actor.send({ type: "setup.applied", profileId: SetupProfileIdSchema.parse("factory") });
    expect(statusOf(actor.getSnapshot().context).setupProfileId).toBe("factory");
    expect(statusOf(actor.getSnapshot().context)).not.toHaveProperty("pendingSetupProfileId");
  });

  it("G1-PLT-015 the presses of the pacing steppers while pacing is off change the set values and send no action", () => {
    const { actor, actions } = startMachine();
    for (const press of LOCAL_PRESSES) {
      actor.send(press);
    }
    expect(pacingViewOf(actor.getSnapshot().context)).toMatchObject({
      on: false,
      rateBpm: 80,
      currentMa: 55,
    });
    expect(actor.getSnapshot().value).toMatchObject({ on: { pacing: "idle" } });
    expect(actions).toHaveLength(1);
  });
});

describe("MonitorG1 selectors", () => {
  it("G1-PLT-030 G1-PLT-031 the status of the start state is powered with the defaults and satisfies the status schema", () => {
    const status = statusOf(startMachine().actor.getSnapshot().context);
    expect(MonitorG1StatusSchema.parse(status)).toEqual({
      powered: true,
      setupProfileId: "factory",
      selectedEnergyJ: 200,
      shockCount: 0,
      sync: { on: false },
      pacer: { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false },
      nibp: { measuring: false },
    });
  });

  it("G1-PLT-002 until the first snapshot every vital is missing and the pads and the cuff count as detached", () => {
    const { context } = startMachine().actor.getSnapshot();
    expect(vitalsOf(context)).toEqual({
      hr: undefined,
      spo2: undefined,
      etco2: undefined,
      rr: undefined,
    });
    expect(padsAttachedIn(context)).toBe(false);
    expect(cuffAttachedIn(context)).toBe(false);
    expect(defibrillationViewOf(context)).toMatchObject({
      status: { kind: "noPads" },
      chargeEnabled: false,
      shockEnabled: false,
    });
    expect(nibpViewOf(context)).toMatchObject({
      statusKind: "noCuff",
      buttonKind: "start",
      buttonEnabled: false,
    });
  });

  it("G1-PLT-001 G1-PLT-002 the vitals follow the snapshot, a null vital is missing and 0 is a value", () => {
    const { actor } = startMachine();
    actor.send({
      type: "patient.updated",
      snapshot: patientWith({ vitals: { hr: 0, spo2: null, etco2: 41, rr: 12 } }),
    });
    expect(vitalsOf(actor.getSnapshot().context)).toEqual({
      hr: 0,
      spo2: undefined,
      etco2: 41,
      rr: 12,
    });
  });

  it("G1-PLT-002 G1-PWR-004 with the pads and the cuff attached the status lines are ready, Charge, Start pacing and Measure BP are enabled and SHOCK is disabled", () => {
    const { actor } = startMachine();
    actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    const { context } = actor.getSnapshot();
    expect(defibrillationViewOf(context)).toEqual({
      status: { kind: "ready" },
      chargeKind: "charge",
      chargeEnabled: true,
      shockEnabled: false,
      energyEnabled: true,
      chargePercent: 0,
      energyJ: 200,
      syncOn: false,
    });
    expect(nibpViewOf(context)).toEqual({
      statusKind: "idle",
      buttonKind: "start",
      buttonEnabled: true,
      labelKind: "value",
      reading: { kind: "none" },
      mean: undefined,
      barMmHg: 0,
    });
    expect(pacingViewOf(context)).toEqual({
      on: false,
      status: "off",
      buttonEnabled: true,
      rateBpm: 70,
      currentMa: 60,
    });
  });

  it("G1-PLT-002 the pads and the cuff are independent of each other", () => {
    const { actor } = startMachine();
    actor.send({
      type: "patient.updated",
      snapshot: patientWith({ attachments: { nibpCuff: true } }),
    });
    expect(padsAttachedIn(actor.getSnapshot().context)).toBe(false);
    expect(cuffAttachedIn(actor.getSnapshot().context)).toBe(true);
  });
});
