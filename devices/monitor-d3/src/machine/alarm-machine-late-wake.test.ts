import { afterEach, describe, expect, it } from "vitest";
import { assign } from "xstate";

import { ASYSTOLE } from "../monitoring/patient.test-support.js";
import { ALARM_WAKE_ID } from "./actions/alarm-actions.js";
import { settledAlarmsOf } from "./actions/alarm-state-actions.js";
import { alarmIdsOf, alarmOf, presentationOf, quietRig } from "./alarm.test-support.js";
import { base } from "./base-setup.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";
import { sensorPatient } from "./monitoring.test-support.js";

import type { MonitorD3Event } from "./events.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/**
 * The machine whose settling sets no delayed wake-up: it models a `alarm.wake` that a background tab
 * delivers late or never, so only the events that arrive can end a pause or start a delayed alarm.
 */
const machineWithoutWake: typeof monitorD3Machine = monitorD3Machine.provide({
  actions: {
    settleAlarms: assign({ alarms: ({ context }) => settledAlarmsOf(context) }),
  },
});

/** The machine whose settling sets the wake-up 1 ms early, as a real timer can deliver it. */
const machineWithEarlyWake: typeof monitorD3Machine = monitorD3Machine.provide({
  actions: {
    settleAlarms: base.enqueueActions(({ context, enqueue }) => {
      const alarms = settledAlarmsOf(context);
      enqueue.assign({ alarms });
      enqueue.cancel(ALARM_WAKE_ID);
      if (alarms.wakeAt !== undefined) {
        const delay = Math.max(0, Math.floor(alarms.wakeAt - context.clock.now()) - 1);
        enqueue.raise({ type: "alarm.wake" }, { id: ALARM_WAKE_ID, delay });
      }
    }),
  },
});

const PAUSE_MS = 120_000;
const ONSET_MS = 5000;

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The monitoring wake-ups of the device fall on whole seconds, so each test starts off them: no other event coincides with a due time. */
const OFF_SECOND_MS = 250;

function quiet(options: Parameters<typeof quietRig>[1] = {}): MachineRig {
  const rig = quietRig("monitor", options);
  rig.advance(OFF_SECOND_MS);
  rigs.push(rig);
  return rig;
}

/** An event that leaves the alarm state as it is. */
interface NeutralEvent {
  readonly name: string;
  readonly eventOf: (rig: MachineRig) => MonitorD3Event;
}

/** The snapshot again, a QRS complex, a host command that changes nothing. */
const NEUTRAL_EVENTS: readonly NeutralEvent[] = [
  {
    name: "patient.updated",
    eventOf: (): MonitorD3Event => ({ type: "patient.updated", snapshot: sensorPatient() }),
  },
  {
    name: "patient.qrs",
    eventOf: (rig): MonitorD3Event => ({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 }),
  },
  {
    name: "server.setMains",
    eventOf: (): MonitorD3Event => ({ type: "server.setMains", on: true, source: "instructor" }),
  },
];

describe("MonitorD3 alarms: a due time is never lost, with a late or missing wake-up", () => {
  it.each(NEUTRAL_EVENTS)(
    "D3-ALM-134 AP05 the pause that ran out ends with the first $name after its end, exactly at the end and 1 ms later, without any wake-up",
    ({ eventOf }) => {
      for (const delay of [PAUSE_MS, PAUSE_MS + 1]) {
        const rig = quiet({ machine: machineWithoutWake });
        rig.send({ type: "key.alarmPause" });
        rig.advance(delay - 1);
        if (delay === PAUSE_MS) {
          rig.send(eventOf(rig));
          expect(presentationOf(rig)).toMatchObject({
            state: "paused",
            pause: { running: true, remainingMs: 1 },
          });
          rig.advance(1);
        } else {
          rig.advance(2);
        }
        rig.send(eventOf(rig));
        expect(presentationOf(rig)).toMatchObject({ state: "normal", pause: { running: false } });
        rig.advance(PAUSE_MS);
        rig.send(eventOf(rig));
        expect(presentationOf(rig).state).toBe("normal");
      }
    },
  );

  it.each(NEUTRAL_EVENTS)(
    "D3-ALM-134 AP05 a $name at the very moment the pause ends, before the wake-up of the alarms: the pause ends and stays ended",
    ({ eventOf }) => {
      const rig = quiet();
      // The timer of the test is set first, so it runs before the wake-up of the pause at the same time.
      rig.clock.setTimeout(() => {
        rig.send(eventOf(rig));
      }, PAUSE_MS);
      rig.send({ type: "key.alarmPause" });
      rig.advance(PAUSE_MS);
      expect(presentationOf(rig)).toMatchObject({ state: "normal", pause: { running: false } });
      rig.advance(2 * PAUSE_MS);
      expect(presentationOf(rig).state).toBe("normal");
      expect(rig.snapshot().context.alarms.wakeAt).toBeUndefined();
    },
  );

  it("D3-ALM-134 AP05 the alarms that hold when the pause ends are presented by the event that finds the end", () => {
    const rig = quiet({ machine: machineWithoutWake });
    rig.send({ type: "key.alarmPause" });
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    rig.advance(PAUSE_MS + 1);
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    expect(rig.snapshot().context.alarmState.name).toBe("normal");
    expect(alarmOf(rig, "asystole")?.status).toBe("active");
  });

  it("D3-ALM-050 D3-ALM-011 an onset delay that ran out starts its alarm with the first event at or after its time, without any wake-up, and not before", () => {
    const rig = quiet({ machine: machineWithoutWake });
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    rig.advance(ONSET_MS - 1);
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    expect(alarmIdsOf(rig)).not.toContain("asystole");
    rig.advance(1);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    expect(alarmOf(rig, "asystole")?.status).toBe("active");
    const late = quiet({ machine: machineWithoutWake });
    late.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    late.advance(ONSET_MS + 1);
    late.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(alarmOf(late, "asystole")?.status).toBe("active");
  });

  it("D3-ALM-133 D3-ALM-011 AL03 no other alarm event is timed: a latched alarm waits for the key and a delayed alarm that ends before its onset never starts, with or without a wake-up", () => {
    for (const options of [{ machine: machineWithoutWake }, {}]) {
      const rig = quiet(options);
      rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
      rig.advance(ONSET_MS - 1);
      rig.send({ type: "patient.updated", snapshot: sensorPatient() });
      rig.advance(10 * ONSET_MS);
      expect(alarmIdsOf(rig)).not.toContain("asystole");
      expect(rig.snapshot().context.alarms.wakeAt).toBeUndefined();
    }
  });

  it("D3-ALM-134 AP05 a wake-up that arrives 1 ms early sets itself again: the pause ends at its end without any other event", () => {
    const rig = quiet({ machine: machineWithEarlyWake });
    rig.send({ type: "key.alarmPause" });
    rig.advance(PAUSE_MS - 1);
    expect(rig.snapshot().context.alarmState.name).toBe("paused");
    rig.advance(1);
    expect(rig.snapshot().context.alarmState.name).toBe("normal");
    expect(rig.snapshot().context.alarms.wakeAt).toBeUndefined();
  });

  it("D3-ALM-050 D3-ALM-011 AL04 a wake-up that arrives 1 ms early sets itself again: the onset starts its alarm at its time without any other event, and not before", () => {
    const rig = quiet({ machine: machineWithEarlyWake });
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    rig.advance(ONSET_MS - 1);
    expect(alarmIdsOf(rig)).not.toContain("asystole");
    rig.advance(1);
    expect(alarmOf(rig, "asystole")?.status).toBe("active");
  });
});
