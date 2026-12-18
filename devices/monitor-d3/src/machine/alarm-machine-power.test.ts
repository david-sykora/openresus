import { afterEach, describe, expect, it } from "vitest";

import {
  withEcgLeadOffLevel,
  withLimit,
  withRowEnabled,
  withVolume,
} from "../alarm/alarm-settings-update.js";
import { cabledPatient, ASYSTOLE } from "../monitoring/patient.test-support.js";
import {
  alarmIdsOf,
  alarmOf,
  beatsUntilHr,
  presentationOf,
  quietRig,
} from "./alarm.test-support.js";
import { createRunningRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { showPatient, sensorPatient } from "./monitoring.test-support.js";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function track(rig: MachineRig): MachineRig {
  rigs.push(rig);
  return rig;
}

/** Changes the alarm settings in force as the `Para. Alarm` table does: one event that replaces the trainee settings. */
function configure(rig: MachineRig, change: (settings: AlarmSettings) => AlarmSettings): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, alarms: change(settings.alarms) },
  });
}

/** A quiet device with the asystole rhythm shown and the time at which Asystole is due. */
interface Asystolic {
  readonly rig: MachineRig;
  readonly dueAt: number;
}

const mains = (on: boolean) => ({ type: "server.setMains", on, source: "instructor" }) as const;

describe("MonitorD3 alarms across the patient category, the switch-off and a loss of power", () => {
  it("D3-ALM-210 D3-ALM-054 a change of the patient category restores On/Off, Level and the limits of every row from the profile for the new category and the extreme rate limits follow it; every alarm is evaluated at once", () => {
    const rig = track(quietRig());
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    expect(alarmOf(rig, "hrTooHigh")).toBeDefined();
    rig.send({ type: "category.set", category: "pediatric" });
    expect(alarmOf(rig, "hrTooHigh")).toBeUndefined();
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.ped).toEqual({
      high: 160,
      low: 75,
    });
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.adu.high).toBe(119);
    rig.send({ type: "category.set", category: "adult" });
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.adu.high).toBe(120);
    expect(alarmOf(rig, "hrTooHigh")).toBeUndefined();
    expect(beatsUntilHr(rig, 352, 170)).toBe(170);
    expect(alarmIdsOf(rig)).toEqual(expect.arrayContaining(["hrTooHigh", "extremeTachy"]));
    rig.send({ type: "category.set", category: "pediatric" });
    expect(alarmIdsOf(rig)).toContain("hrTooHigh");
    expect(alarmIdsOf(rig)).not.toContain("extremeTachy");
  });

  it("D3-ALM-211 D3-ALM-010 the switch-off ends every alarm, pause and acknowledgement at once; the countdown has no alarm; a turn back during it starts the alarms fresh", () => {
    const rig = track(quietRig());
    beatsUntilHr(rig, 496, 121);
    rig.send({ type: "alarm.resetPressed" });
    rig.send({ type: "key.alarmPause" });
    expect(presentationOf(rig).state).toBe("paused");
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("shuttingDown");
    expect(presentationOf(rig).alarms).toEqual([]);
    expect(rig.snapshot().context.alarms).toMatchObject({
      running: false,
      set: { instances: [] },
      ackSources: [],
    });
    expect(rig.snapshot().context.alarmState).toMatchObject({
      name: "normal",
      pause: { status: "none" },
    });
    rig.advance(3000);
    expect(presentationOf(rig).alarms).toEqual([]);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.alarms.running).toBe(true);
    expect(presentationOf(rig)).toMatchObject({
      state: "normal",
      pause: { running: false },
      resetPending: false,
    });
    showPatient(rig, cabledPatient());
    expect(alarmOf(rig, "spo2SensorOff")).toMatchObject({ presented: true, audible: true });
  });

  it("D3-ALM-211 a turn back to Manual Defib during the countdown gives off", () => {
    const rig = track(createRunningRig("monitor", { setup: withMains(true) }));
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(presentationOf(rig).state).toBe("off");
  });

  it("D3-ALM-211 D3-ALM-212 a loss of power ends every alarm and pause; a restart within 59.999 s keeps the session alarm settings (rows, volume, lead-off levels) and none of the instances, pause, acknowledgements or latches; 60 s takes the profile", () => {
    for (const [wait, kept] of [
      [59_999, true],
      [60_000, false],
    ] as const) {
      const rig = track(
        createRunningRig("monitor", { setup: withBattery("absent", withMains(true)) }),
      );
      configure(rig, (settings) =>
        withVolume(withEcgLeadOffLevel(withRowEnabled(settings, "spo2", false), "high"), 7),
      );
      rig.send({ type: "key.alarmPause" });
      expect(presentationOf(rig).state).toBe("paused");
      rig.send(mains(false));
      expect(rig.power()).toBe("noPower");
      expect(presentationOf(rig).alarms).toEqual([]);
      expect(rig.snapshot().context.alarmState.name).toBe("normal");
      rig.advance(wait);
      rig.send(mains(true));
      expect(rig.power()).toBe("starting");
      rig.advance(4000);
      const alarms = rig.snapshot().context.traineeSettings.alarms;
      expect(alarms.rows.spo2.enabled, String(wait)).toBe(!kept);
      expect(alarms.volume, String(wait)).toBe(kept ? 7 : 2);
      expect(alarms.ecgLeadOffLevel, String(wait)).toBe(kept ? "high" : "low");
      expect(presentationOf(rig).state).toBe("normal");
      expect(rig.snapshot().context.alarmState.pause.status).toBe("none");
      expect(rig.snapshot().context.alarms.ackSources).toEqual([]);
    }
  });

  it("D3-ALM-212 D3-ALM-154 AP19 OQ-2472 audio off survives a loss of power as the session volume 0: a restart within 59.999 s gives volume 0 and audioOff in Monitor mode, 60 s the profile volume and normal", () => {
    for (const [wait, kept] of [
      [59_999, true],
      [60_000, false],
    ] as const) {
      const rig = track(
        createRunningRig("monitor", { setup: withBattery("absent", withMains(true)) }),
      );
      configure(rig, (settings) => ({ ...settings, audioOff: "enabled" }));
      rig.send({ type: "alarm.volumeSet", volume: 0 });
      expect(presentationOf(rig).state).toBe("audioOff");
      expect(rig.snapshot().context.traineeSettings.alarms.volume).toBe(0);
      rig.send(mains(false));
      expect(rig.snapshot().context.alarmState.name).toBe("normal");
      expect(rig.snapshot().context.traineeSettings.alarms.volume).toBe(0);
      rig.advance(wait);
      rig.send(mains(true));
      rig.advance(4000);
      expect(rig.snapshot().context.traineeSettings.alarms.volume, String(wait)).toBe(kept ? 0 : 2);
      expect(presentationOf(rig).state, String(wait)).toBe(kept ? "audioOff" : "normal");
    }
  });

  it("D3-ALM-213 D3-MSG-013 the Not Implemented notice is never an alarm and changes no alarm, lamp level, audibility or state", () => {
    const rig = track(quietRig());
    beatsUntilHr(rig, 496, 121);
    const before = presentationOf(rig);
    const runtime = rig.snapshot().context.alarms;
    rig.send({ type: "press.soft1" });
    expect(rig.snapshot().context.alarmState.name).toBe("normal");
    expect(rig.snapshot().context.alarms).toBe(runtime);
    expect(presentationOf(rig)).toEqual(before);
    expect(alarmIdsOf(rig)).not.toContain("notImplemented");
  });
});

describe("MonitorD3 alarms: a change exactly when a timed event is due", () => {
  /** A quiet device with the asystole rhythm shown: Asystole is due after 5 s. */
  function asystolic(before?: (rig: MachineRig) => void): Asystolic {
    const rig = track(quietRig());
    before?.(rig);
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    return { rig, dueAt: rig.clock.now() + 5000 };
  }

  it("D3-ALM-050 D3-ALM-059 AL03 AL04 a change of the rhythm at the very moment the onset delay is due, before the wake-up: no alarm; after the wake-up: the alarm, ended in the same frame", () => {
    // The timer of the test is set first, so it runs before the wake-up of the alarms at the same time.
    const first = asystolic((rig) => {
      rig.clock.setTimeout(() => {
        rig.send({ type: "patient.updated", snapshot: sensorPatient() });
      }, 5000);
    });
    first.rig.advance(5000);
    expect(first.rig.clock.now()).toBe(first.dueAt);
    expect(alarmIdsOf(first.rig)).not.toContain("asystole");
    first.rig.advance(10_000);
    expect(alarmIdsOf(first.rig)).not.toContain("asystole");
    const second = asystolic();
    second.rig.advance(5000);
    expect(alarmOf(second.rig, "asystole")?.status).toBe("active");
    second.rig.send({ type: "patient.updated", snapshot: sensorPatient() });
    expect(alarmOf(second.rig, "asystole")).toBeUndefined();
  });

  it("D3-ALM-134 AP05 an Alarm Pause press at the very moment the pause ends: before the wake-up it ends the pause, after it starts a new one; the pause never runs twice", () => {
    const early = track(quietRig());
    const end = early.clock.now() + 120_000;
    // The timer of the test is set first, so it runs before the wake-up of the pause at the same time.
    early.clock.setTimeout(() => {
      early.send({ type: "key.alarmPause" });
    }, 120_000);
    early.send({ type: "key.alarmPause" });
    early.advance(120_000);
    expect(early.clock.now()).toBe(end);
    expect(presentationOf(early)).toMatchObject({ state: "normal", pause: { running: false } });
    early.advance(240_000);
    expect(presentationOf(early).state).toBe("normal");
    const late = track(quietRig());
    late.send({ type: "key.alarmPause" });
    late.advance(120_000);
    expect(presentationOf(late).state).toBe("normal");
    late.send({ type: "key.alarmPause" });
    expect(presentationOf(late)).toMatchObject({
      state: "paused",
      pause: { running: true, remainingMs: 120_000 },
    });
  });

  it("D3-ALM-140 D3-ALM-134 a mode change to Manual Defib at the very moment the pause ends gives off, once", () => {
    const rig = track(quietRig());
    rig.clock.setTimeout(() => {
      rig.send({ type: "modeKnob.turn", position: "manual" });
    }, 120_000);
    rig.send({ type: "key.alarmPause" });
    rig.advance(120_000);
    expect(presentationOf(rig).state).toBe("off");
    rig.advance(10_000);
    expect(presentationOf(rig).state).toBe("off");
  });

  it("D3-ALM-011 each due time is handled once: a pending alarm and a running pause cause a bounded number of wake-ups and always move forward", () => {
    const { rig } = asystolic();
    rig.send({ type: "key.alarmPause" });
    const before = rig.events.filter((event) => event.type === "alarm.wake").length;
    rig.advance(300_000);
    const wakes = rig.events.filter((event) => event.type === "alarm.wake").length - before;
    // Each wake-up shows once per microstep it causes: the event and the settling after the onset (2), the event, the end of the pause, the settling after the pause end and the noting of the lamp and the state (4).
    expect(wakes).toBeLessThanOrEqual(6);
    expect(rig.snapshot().context.alarms.wakeAt).toBeUndefined();
  });

  it("D3-ALM-011 the settling is idempotent: an event that changes nothing leaves the alarms object as it was, and one delayed wake-up is pending at most", () => {
    const { rig } = asystolic();
    const runtime = rig.snapshot().context.alarms;
    expect(runtime.wakeAt).toBeDefined();
    rig.send({ type: "notice.show" });
    expect(rig.snapshot().context.alarms).toBe(runtime);
    const timers = rig.clock.pendingTimerCount();
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    expect(rig.clock.pendingTimerCount()).toBe(timers);
  });
});
