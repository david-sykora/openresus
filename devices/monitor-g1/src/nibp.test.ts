import { describe, expect, it } from "vitest";

import { DeviceActionSchema, MonitorG1StatusSchema } from "@openresus/protocol";
import type { NibpFailureKind } from "@openresus/protocol";

import {
  IDLE_NIBP,
  NIBP_BAR_SCALE_MMHG,
  NIBP_DEFLATE_END_MMHG,
  NIBP_DEFLATE_STEP_MMHG,
  NIBP_INFLATE_STEP_MMHG,
  NIBP_INFLATE_TOP_MMHG,
  NIBP_STEP_MS,
  nibpViewOf,
  outcomeOf,
  resultOf,
  statusOf,
  steppedNibp,
} from "./machine/index.js";
import { startMachine } from "./machine.test-support.js";
import { attachedPatient, patientWith } from "./patient.test-support.js";

import type { NibpPhase } from "./machine/index.js";
import type { StartedMachine } from "./machine.test-support.js";

/** The time from the start to the end of the inflation: 42 steps of 50 ms (G1-NBP-004). */
const INFLATION_MS = 2100;

/** The time of a whole measurement: 42 + 36 steps of 50 ms (G1-NBP-005). */
const MEASUREMENT_MS = 3900;

const FAILURE_KINDS: readonly NibpFailureKind[] = [
  "weakPulse",
  "motion",
  "timeOut",
  "overpressure",
  "airLeak",
];

/** A machine whose patient has the cuff attached (120/80, mean 93, with a pulse). */
function withCuff(startMs = 0): StartedMachine {
  const machine = startMachine(startMs);
  machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
  return machine;
}

/** A machine with the cuff attached and a measurement started. */
function started(startMs = 0): StartedMachine {
  const machine = withCuff(startMs);
  machine.actor.send({ type: "nibp.press" });
  return machine;
}

/** A machine that has finished one measurement of the patient at 120/80. */
function measuredOnce(): StartedMachine {
  const machine = started();
  machine.clock.advanceBy(MEASUREMENT_MS);
  machine.actions.length = 0;
  return machine;
}

/** The phase and the cuff pressure of a machine. */
function stateOf(machine: StartedMachine): readonly [NibpPhase, number] {
  const { phase, cuffMmHg } = machine.actor.getSnapshot().context.nibp;
  return [phase, cuffMmHg];
}

/** The actions of a machine that are NIBP actions. */
function nibpActions(machine: StartedMachine): readonly string[] {
  return machine.actions.filter((action) => action.type.startsWith("nibp")).map(({ type }) => type);
}

describe("MonitorG1 NIBP cycle", () => {
  it("G1-NBP-010 G1-PWR-004 before the first measurement the row is idle: Measure BP, no value, no mean, an empty bar", () => {
    const machine = withCuff();
    expect(stateOf(machine)).toEqual(["idle", 0]);
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toEqual({
      statusKind: "idle",
      buttonKind: "start",
      buttonEnabled: true,
      labelKind: "value",
      reading: { kind: "none" },
      mean: undefined,
      barMmHg: 0,
    });
  });

  it("G1-NBP-001 G1-NBP-003 a press with the cuff attached starts a measurement: inflating, the cuff pressure 0, the button reads cancel", () => {
    const machine = started();
    expect(stateOf(machine)).toEqual(["inflating", 0]);
    expect(machine.actor.getSnapshot().value).toMatchObject({ on: { nibp: "measuring" } });
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toMatchObject({
      buttonKind: "cancel",
      buttonEnabled: true,
      labelKind: "cuff",
      statusKind: "inflating",
      reading: { kind: "cuff", mmHg: 0 },
      barMmHg: 0,
    });
  });

  it("G1-NBP-003 a start discards nothing: the stored result stays until the new one replaces it", () => {
    const machine = measuredOnce();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { systolic: 150, diastolic: 95, mean: 113 } }),
    });
    machine.actor.send({ type: "nibp.press" });
    expect(machine.actor.getSnapshot().context.nibp.result).toEqual({
      systolic: 120,
      diastolic: 80,
      mean: 93,
    });
    machine.clock.advanceBy(MEASUREMENT_MS);
    expect(machine.actor.getSnapshot().context.nibp.result).toEqual({
      systolic: 150,
      diastolic: 95,
      mean: 113,
    });
  });

  it("G1-NBP-002 nothing starts a measurement but a press: no interval, no automatic start", () => {
    const machine = withCuff();
    machine.clock.advanceBy(3_600_000);
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { hr: 70 } }),
    });
    expect(stateOf(machine)).toEqual(["idle", 0]);
    expect(nibpActions(machine)).toEqual([]);
    expect(machine.clock.pendingTimerCount()).toBe(0);
    const done = measuredOnce();
    done.clock.advanceBy(3_600_000);
    expect(stateOf(done)).toEqual(["done", 0]);
    expect(nibpActions(done)).toEqual([]);
  });

  it("G1-NBP-002 only one measurement runs at a time: a second press while one runs is the cancel, not a second start", () => {
    const machine = started();
    machine.clock.advanceBy(500);
    machine.actor.send({ type: "nibp.press" });
    expect(stateOf(machine)).toEqual(["idle", 0]);
    expect(machine.clock.pendingTimerCount()).toBe(0);
    expect(nibpActions(machine)).toEqual([]);
  });

  it("G1-NBP-004 the inflation rises by 4 mmHg every 50 ms: 4, 8 ... 164, and a step is not taken early", () => {
    const machine = started();
    machine.clock.advanceBy(49);
    expect(stateOf(machine)).toEqual(["inflating", 0]);
    for (let step = 1; step <= 41; step += 1) {
      machine.clock.advanceTo(step * 50);
      expect(stateOf(machine), `step ${String(step)}`).toEqual(["inflating", 4 * step]);
    }
    expect(machine.actor.getSnapshot().context.nibp.cuffMmHg).toBe(164);
  });

  it("G1-NBP-004 at 168 mmHg, the 42nd step 2.1 s after the start, the phase becomes deflating with the pressure 168", () => {
    const machine = started();
    machine.clock.advanceTo(INFLATION_MS - 1);
    expect(stateOf(machine)).toEqual(["inflating", 164]);
    machine.clock.advanceTo(INFLATION_MS);
    expect(stateOf(machine)).toEqual(["deflating", 168]);
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toMatchObject({
      statusKind: "measuring",
      labelKind: "cuff",
      barMmHg: 168,
    });
  });

  it("G1-NBP-005 the deflation falls by 3 mmHg every 50 ms: 165, 162 ... 63, and 60 mmHg completes it 1.8 s after the end of the inflation", () => {
    const machine = started();
    machine.clock.advanceTo(INFLATION_MS);
    for (let step = 1; step <= 35; step += 1) {
      machine.clock.advanceTo(INFLATION_MS + step * 50);
      expect(stateOf(machine), `step ${String(step)}`).toEqual(["deflating", 168 - 3 * step]);
    }
    expect(stateOf(machine)).toEqual(["deflating", 63]);
    machine.clock.advanceTo(MEASUREMENT_MS - 1);
    expect(stateOf(machine)).toEqual(["deflating", 63]);
    machine.clock.advanceTo(MEASUREMENT_MS);
    expect(stateOf(machine)).toEqual(["done", 0]);
    expect(machine.clock.pendingTimerCount()).toBe(0);
  });

  it("G1-NBP-005 a whole measurement takes 3.9 s from a start at any session time", () => {
    const machine = started(7_000);
    machine.clock.advanceTo(7_000 + MEASUREMENT_MS - 1);
    expect(stateOf(machine)[0]).toBe("deflating");
    machine.clock.advanceTo(7_000 + MEASUREMENT_MS);
    expect(stateOf(machine)[0]).toBe("done");
  });

  it("G1-NBP-006 while it runs the label is the cuff label, the number the cuff pressure, the mean line empty, the bar pressure / 180", () => {
    const machine = started();
    for (const [at, status, mmHg] of [
      [1000, "inflating", 80],
      [INFLATION_MS, "measuring", 168],
      [3000, "measuring", 114],
    ] as const) {
      machine.clock.advanceTo(at);
      expect(nibpViewOf(machine.actor.getSnapshot().context), `${String(at)} ms`).toMatchObject({
        statusKind: status,
        labelKind: "cuff",
        reading: { kind: "cuff", mmHg },
        mean: undefined,
        barMmHg: mmHg,
      });
    }
  });

  it("G1-NBP-007 the result is the snapshot at the end of the deflation, not a live value: the pressures of a later snapshot are shown only by the next measurement", () => {
    const machine = started();
    machine.clock.advanceTo(2000);
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { systolic: 100, diastolic: 60, mean: 73 } }),
    });
    machine.clock.advanceTo(MEASUREMENT_MS);
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toMatchObject({
      statusKind: "done",
      labelKind: "value",
      buttonKind: "start",
      reading: { kind: "result", systolic: 100, diastolic: 60 },
      mean: { mmHg: 73 },
      barMmHg: 0,
    });
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { systolic: 180, diastolic: 110, mean: 133 } }),
    });
    expect(machine.actor.getSnapshot().context.nibp.result).toEqual({
      systolic: 100,
      diastolic: 60,
      mean: 73,
    });
  });

  it("G1-NBP-007 OQ-2550 the mean is the snapshot mean, or round((systolic + 2 x diastolic) / 3) while it is null", () => {
    const given = started();
    given.clock.advanceBy(MEASUREMENT_MS);
    expect(given.actor.getSnapshot().context.nibp.result?.mean).toBe(93);
    const computed = withCuff();
    computed.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { systolic: 121, diastolic: 80, mean: null } }),
    });
    computed.actor.send({ type: "nibp.press" });
    computed.clock.advanceBy(MEASUREMENT_MS);
    expect(computed.actor.getSnapshot().context.nibp.result).toEqual({
      systolic: 121,
      diastolic: 80,
      mean: 94,
    });
  });

  it("G1-NBP-007 the displayed values are whole numbers", () => {
    const machine = withCuff();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { systolic: 120.4, diastolic: 79.6, mean: 92.5 } }),
    });
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(MEASUREMENT_MS);
    expect(machine.actions.at(-1)).toMatchObject({ systolic: 120, diastolic: 80, mean: 93 });
  });

  it("G1-NBP-008 G1-PLT-014 every result sends nibpMeasured once with the shown values and the session time of the end", () => {
    const machine = started(1_000);
    machine.clock.advanceTo(1_000 + MEASUREMENT_MS - 1);
    expect(nibpActions(machine)).toEqual([]);
    machine.clock.advanceTo(1_000 + MEASUREMENT_MS);
    expect(machine.actions.filter((action) => action.type === "nibpMeasured")).toEqual([
      { type: "nibpMeasured", systolic: 120, diastolic: 80, mean: 93, at: 4_900 },
    ]);
    machine.clock.advanceBy(60_000);
    expect(nibpActions(machine)).toEqual(["nibpMeasured"]);
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(MEASUREMENT_MS);
    expect(nibpActions(machine)).toEqual(["nibpMeasured", "nibpMeasured"]);
  });

  it("G1-NBP-008 G1-PLT-014 the reports satisfy the action schema of the protocol, for the result and for every failure kind", () => {
    const result = started();
    result.clock.advanceBy(MEASUREMENT_MS);
    expect(DeviceActionSchema.parse(result.actions.at(-1))).toMatchObject({ type: "nibpMeasured" });
    for (const kind of FAILURE_KINDS) {
      const machine = started();
      machine.actor.send({ type: "nibp.failNow", kind });
      expect(DeviceActionSchema.parse(machine.actions.at(-1))).toMatchObject({
        type: "nibpFailed",
        kind,
      });
    }
  });

  it("G1-NBP-009 a cancel while inflating returns to idle without a stored result: no result, no action, the cuff pressure 0, the timer gone", () => {
    const machine = started();
    machine.clock.advanceTo(1_000);
    machine.actor.send({ type: "nibp.press" });
    expect(stateOf(machine)).toEqual(["idle", 0]);
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toMatchObject({
      statusKind: "idle",
      buttonKind: "start",
      reading: { kind: "none" },
      barMmHg: 0,
    });
    machine.clock.advanceBy(10_000);
    expect(stateOf(machine)).toEqual(["idle", 0]);
    expect(nibpActions(machine)).toEqual([]);
    expect(machine.clock.pendingTimerCount()).toBe(0);
  });

  it("G1-NBP-009 a cancel while deflating returns to the previous result, which is kept as it was", () => {
    const machine = measuredOnce();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { systolic: 150, diastolic: 95, mean: 113 } }),
    });
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(3_000);
    expect(stateOf(machine)[0]).toBe("deflating");
    machine.actor.send({ type: "nibp.press" });
    expect(stateOf(machine)).toEqual(["done", 0]);
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toMatchObject({
      statusKind: "done",
      reading: { kind: "result", systolic: 120, diastolic: 80 },
      mean: { mmHg: 93 },
      barMmHg: 0,
    });
    machine.clock.advanceBy(10_000);
    expect(nibpActions(machine)).toEqual([]);
  });

  it("G1-NBP-009 a cancel consumes no armed failure: the next measurement that reaches its end fails with it", () => {
    const machine = withCuff();
    machine.actor.send({ type: "nibp.arm", kind: "motion" });
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(1_000);
    machine.actor.send({ type: "nibp.press" });
    expect(machine.actor.getSnapshot().context.nibp.armedFailure).toBe("motion");
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(MEASUREMENT_MS);
    expect(machine.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "motion" });
  });

  it("G1-NBP-011 G1-NBP-012 G1-NBP-013 OQ-2550 a patient without a pulse fails at the end as weakPulse: nibpFailed once, no nibpMeasured", () => {
    for (const snapshot of [
      attachedPatient({ flags: { pulsePresent: false } }),
      attachedPatient({ vitals: { systolic: null } }),
      attachedPatient({ vitals: { diastolic: null } }),
    ]) {
      const machine = withCuff();
      machine.actor.send({ type: "patient.updated", snapshot });
      machine.actor.send({ type: "nibp.press" });
      machine.clock.advanceTo(MEASUREMENT_MS - 1);
      expect(nibpActions(machine)).toEqual([]);
      machine.clock.advanceTo(MEASUREMENT_MS);
      expect(machine.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([
        { type: "nibpFailed", kind: "weakPulse", at: MEASUREMENT_MS },
      ]);
      expect(stateOf(machine)).toEqual(["failed", 0]);
    }
  });

  it("G1-NBP-011 OQ-2550 an armed failure wins over the pulse and is cleared by the measurement that reaches its end", () => {
    for (const kind of FAILURE_KINDS) {
      const machine = withCuff();
      machine.actor.send({ type: "nibp.arm", kind });
      machine.actor.send({ type: "nibp.press" });
      machine.clock.advanceBy(MEASUREMENT_MS);
      expect(machine.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([
        { type: "nibpFailed", kind, at: MEASUREMENT_MS },
      ]);
      expect(machine.actor.getSnapshot().context.nibp.armedFailure).toBeUndefined();
      machine.actor.send({ type: "nibp.press" });
      machine.clock.advanceBy(MEASUREMENT_MS);
      expect(machine.actions.at(-1)).toMatchObject({ type: "nibpMeasured" });
    }
  });

  it("G1-NBP-011 G1-PLT-041 an armed failure is replaced by a later one and cleared by null, and is not used before the end of a measurement", () => {
    const machine = withCuff();
    machine.actor.send({ type: "nibp.arm", kind: "motion" });
    machine.actor.send({ type: "nibp.arm", kind: "timeOut" });
    expect(machine.actor.getSnapshot().context.nibp.armedFailure).toBe("timeOut");
    machine.actor.send({ type: "nibp.arm", kind: null });
    expect(machine.actor.getSnapshot().context.nibp.armedFailure).toBeUndefined();
    machine.actor.send({ type: "nibp.arm", kind: "overpressure" });
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceTo(MEASUREMENT_MS - 1);
    expect(stateOf(machine)[0]).toBe("deflating");
    expect(nibpActions(machine)).toEqual([]);
    machine.actor.send({ type: "nibp.arm", kind: null });
    machine.clock.advanceTo(MEASUREMENT_MS);
    expect(machine.actions.at(-1)).toMatchObject({ type: "nibpMeasured" });
  });

  it("G1-NBP-011 G1-PLT-041 failNibpNow fails the running measurement at once, whatever the phase, and clears the armed failure (OQ-2608)", () => {
    for (const at of [0, 1_000, INFLATION_MS, 3_000]) {
      const machine = withCuff(500);
      machine.actor.send({ type: "nibp.arm", kind: "motion" });
      machine.actor.send({ type: "nibp.press" });
      machine.clock.advanceBy(at);
      machine.actor.send({ type: "nibp.failNow", kind: "overpressure" });
      expect(machine.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([
        { type: "nibpFailed", kind: "overpressure", at: 500 + at },
      ]);
      expect(stateOf(machine)).toEqual(["failed", 0]);
      expect(machine.actor.getSnapshot().context.nibp.armedFailure).toBeUndefined();
      expect(machine.clock.pendingTimerCount()).toBe(0);
      machine.clock.advanceBy(10_000);
      expect(nibpActions(machine)).toEqual(["nibpFailed"]);
    }
  });

  it("G1-NBP-011 G1-PLT-041 failNibpNow is ignored while no measurement runs, in every resting phase", () => {
    const idle = withCuff();
    idle.actor.send({ type: "nibp.failNow", kind: "motion" });
    expect(stateOf(idle)).toEqual(["idle", 0]);
    const done = measuredOnce();
    done.actor.send({ type: "nibp.failNow", kind: "motion" });
    expect(stateOf(done)).toEqual(["done", 0]);
    expect(done.actor.getSnapshot().context.nibp.result).toBeDefined();
    const failed = started();
    failed.actor.send({ type: "nibp.failNow", kind: "motion" });
    failed.actions.length = 0;
    failed.actor.send({ type: "nibp.failNow", kind: "timeOut" });
    expect(nibpActions(failed)).toEqual([]);
    expect(nibpActions(idle)).toEqual([]);
    expect(nibpActions(done)).toEqual([]);
  });

  it("G1-NBP-012 a failure shows failed: Measure BP, Measurement failed, –/–, no mean, an empty bar, the cuff pressure 0, and clears the stored result", () => {
    const machine = measuredOnce();
    machine.actor.send({ type: "nibp.arm", kind: "motion" });
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(MEASUREMENT_MS);
    expect(nibpViewOf(machine.actor.getSnapshot().context)).toEqual({
      statusKind: "failed",
      buttonKind: "start",
      buttonEnabled: true,
      labelKind: "value",
      reading: { kind: "none" },
      mean: undefined,
      barMmHg: 0,
    });
    expect(machine.actor.getSnapshot().context.nibp.result).toBeUndefined();
  });

  it("G1-NBP-012 OQ-2551 after a failure a cancel of the next measurement returns to idle, there is no result to return to", () => {
    const machine = measuredOnce();
    machine.actor.send({ type: "nibp.failNow", kind: "motion" });
    machine.actor.send({ type: "nibp.press" });
    machine.actor.send({ type: "nibp.failNow", kind: "motion" });
    expect(stateOf(machine)).toEqual(["failed", 0]);
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(500);
    machine.actor.send({ type: "nibp.press" });
    expect(stateOf(machine)).toEqual(["idle", 0]);
    expect(nibpViewOf(machine.actor.getSnapshot().context).statusKind).toBe("idle");
  });

  it("G1-NBP-013 a failure never produces nibpMeasured and a result never produces nibpFailed", () => {
    const failing = started();
    failing.actor.send({ type: "nibp.failNow", kind: "weakPulse" });
    failing.clock.advanceBy(60_000);
    expect(nibpActions(failing)).toEqual(["nibpFailed"]);
    const succeeding = started();
    succeeding.clock.advanceBy(60_000);
    expect(nibpActions(succeeding)).toEqual(["nibpMeasured"]);
  });

  it("G1-NBP-014 OQ-2551 without the cuff and no measurement a press does nothing and the status reads Attach the cuff in every phase", () => {
    const none = startMachine();
    none.actor.send({ type: "nibp.press" });
    expect(stateOf(none)).toEqual(["idle", 0]);
    const detached = patientWith({ attachments: { nibpCuff: false } });
    const idle = withCuff();
    idle.actor.send({ type: "patient.updated", snapshot: detached });
    expect(nibpViewOf(idle.actor.getSnapshot().context)).toMatchObject({
      statusKind: "noCuff",
      buttonKind: "start",
      buttonEnabled: false,
    });
    idle.actor.send({ type: "nibp.press" });
    expect(stateOf(idle)).toEqual(["idle", 0]);
    expect(idle.clock.pendingTimerCount()).toBe(0);
    const done = measuredOnce();
    done.actor.send({ type: "patient.updated", snapshot: detached });
    expect(nibpViewOf(done.actor.getSnapshot().context)).toMatchObject({
      statusKind: "noCuff",
      buttonEnabled: false,
      reading: { kind: "result", systolic: 120, diastolic: 80 },
      mean: { mmHg: 93 },
      labelKind: "value",
    });
    done.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    expect(nibpViewOf(done.actor.getSnapshot().context)).toMatchObject({
      statusKind: "done",
      buttonEnabled: true,
    });
    const failed = started();
    failed.actor.send({ type: "nibp.failNow", kind: "motion" });
    failed.actor.send({ type: "patient.updated", snapshot: detached });
    expect(nibpViewOf(failed.actor.getSnapshot().context)).toMatchObject({
      statusKind: "noCuff",
      reading: { kind: "none" },
    });
  });

  it("G1-NBP-015 OQ-2550 OQ-2609 OQ-2610 a cuff that is detached while inflating or deflating ends the measurement at the snapshot that shows it, as airLeak, and the armed failure is cleared as the server clears it", () => {
    for (const at of [500, INFLATION_MS, 3_000]) {
      const machine = withCuff(100);
      machine.actor.send({ type: "nibp.arm", kind: "motion" });
      machine.actor.send({ type: "nibp.press" });
      machine.clock.advanceBy(at);
      machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
      expect(machine.actions.filter((action) => action.type.startsWith("nibp"))).toEqual([
        { type: "nibpFailed", kind: "airLeak", at: 100 + at },
      ]);
      expect(stateOf(machine)).toEqual(["failed", 0]);
      expect(machine.actor.getSnapshot().context.nibp.armedFailure).toBeUndefined();
      expect(nibpViewOf(machine.actor.getSnapshot().context)).toMatchObject({
        statusKind: "noCuff",
        buttonKind: "start",
        buttonEnabled: false,
      });
      expect(machine.clock.pendingTimerCount()).toBe(0);
      machine.clock.advanceBy(10_000);
      expect(nibpActions(machine)).toEqual(["nibpFailed"]);
      machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
      machine.actor.send({ type: "nibp.press" });
      machine.clock.advanceBy(MEASUREMENT_MS);
      expect(machine.actions.at(-1)).toMatchObject({ type: "nibpMeasured" });
    }
  });

  it("G1-NBP-015 a snapshot that keeps the cuff attached does not end the measurement, and the stored result is cleared by the failure", () => {
    const machine = measuredOnce();
    machine.actor.send({ type: "nibp.press" });
    machine.clock.advanceBy(1_000);
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ vitals: { hr: 90 } }),
    });
    expect(stateOf(machine)[0]).toBe("inflating");
    machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
    expect(machine.actor.getSnapshot().context.nibp.result).toBeUndefined();
  });

  it("G1-NBP-015 a cuff detached while no measurement runs sends nothing", () => {
    const machine = withCuff();
    machine.actor.send({ type: "patient.updated", snapshot: patientWith() });
    expect(nibpActions(machine)).toEqual([]);
  });

  it("G1-PLT-034 the status says nibp.measuring exactly in the phases inflating and deflating", () => {
    const machine = withCuff();
    const measuring = (): boolean => {
      const status = MonitorG1StatusSchema.parse(statusOf(machine.actor.getSnapshot().context));
      return status.nibp.measuring;
    };
    expect(measuring()).toBe(false);
    machine.actor.send({ type: "nibp.press" });
    expect(measuring()).toBe(true);
    machine.clock.advanceTo(INFLATION_MS - 50);
    expect(measuring()).toBe(true);
    machine.clock.advanceTo(INFLATION_MS);
    expect(measuring()).toBe(true);
    machine.clock.advanceTo(MEASUREMENT_MS - 50);
    expect(measuring()).toBe(true);
    machine.clock.advanceTo(MEASUREMENT_MS);
    expect(measuring()).toBe(false);
    machine.actor.send({ type: "nibp.press" });
    machine.actor.send({ type: "nibp.press" });
    expect(measuring()).toBe(false);
    machine.actor.send({ type: "nibp.press" });
    machine.actor.send({ type: "nibp.failNow", kind: "motion" });
    expect(measuring()).toBe(false);
  });

  it("G1-NBP-004 G1-NBP-005 the machine takes its time only from the injected clock: a started machine that is not advanced does not move", () => {
    const machine = started();
    expect(machine.clock.pendingTimerCount()).toBe(1);
    expect(stateOf(machine)).toEqual(["inflating", 0]);
  });
});

describe("MonitorG1 NIBP cycle constants and pure steps", () => {
  it("G1-NBP-004 G1-NBP-005 G1-SCR-020 the constants of the cycle are the ones of the specification", () => {
    expect([
      NIBP_STEP_MS,
      NIBP_INFLATE_STEP_MMHG,
      NIBP_INFLATE_TOP_MMHG,
      NIBP_DEFLATE_STEP_MMHG,
      NIBP_DEFLATE_END_MMHG,
      NIBP_BAR_SCALE_MMHG,
    ]).toEqual([50, 4, 168, 3, 60, 180]);
    expect((NIBP_INFLATE_TOP_MMHG / NIBP_INFLATE_STEP_MMHG) * NIBP_STEP_MS).toBe(2100);
    expect(
      ((NIBP_INFLATE_TOP_MMHG - NIBP_DEFLATE_END_MMHG) / NIBP_DEFLATE_STEP_MMHG) * NIBP_STEP_MS,
    ).toBe(1800);
  });

  it("G1-NBP-004 G1-NBP-005 a step of the inflation never passes 168 and a step of the deflation at or below 60 is the end", () => {
    const inflating = { ...IDLE_NIBP, phase: "inflating", cuffMmHg: 166 } as const;
    expect(steppedNibp(inflating)).toMatchObject({ phase: "deflating", cuffMmHg: 168 });
    expect(steppedNibp({ ...IDLE_NIBP, phase: "deflating", cuffMmHg: 64 })).toMatchObject({
      phase: "deflating",
      cuffMmHg: 61,
    });
    expect(steppedNibp({ ...IDLE_NIBP, phase: "deflating", cuffMmHg: 63 })).toBeUndefined();
    expect(steppedNibp({ ...IDLE_NIBP, phase: "deflating", cuffMmHg: 62 })).toBeUndefined();
    expect(steppedNibp({ ...IDLE_NIBP, phase: "deflating", cuffMmHg: 66 })).toMatchObject({
      phase: "deflating",
      cuffMmHg: 63,
    });
  });

  it("G1-NBP-007 G1-NBP-011 without a snapshot there is no result and the measurement fails as weakPulse", () => {
    expect(resultOf(undefined)).toBeUndefined();
    expect(outcomeOf(IDLE_NIBP, undefined)).toEqual({ kind: "failed", failure: "weakPulse" });
  });
});
