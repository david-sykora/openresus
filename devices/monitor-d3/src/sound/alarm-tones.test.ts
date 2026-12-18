import { afterEach, describe, expect, it } from "vitest";

import type { Clock, PlayToneCall } from "@openresus/device-sdk";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { withSpo2SensorOffLevel } from "../alarm/alarm-settings-update.js";
import { beatsUntilHr, presentationOf } from "../machine/alarm.test-support.js";
import {
  createRig,
  createRunningRig,
  withBattery,
  withMains,
} from "../machine/machine-rig.test-support.js";
import { sensorPatient } from "../machine/monitoring.test-support.js";
import { ASYSTOLE, cabledPatient } from "../monitoring/patient.test-support.js";
import { driveAlarmTones } from "./alarm-tone-drive.js";
import { playedIds, stoppedIds, toneRig } from "./alarm-tone.test-support.js";
import { statusOfSound } from "./sound-status.js";

import type { ToneRig, ToneRigOptions } from "./alarm-tone.test-support.js";

const rigs: ToneRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function start(options: ToneRigOptions = {}): ToneRig {
  const rig = toneRig({ setup: withMains(true), ...options });
  rigs.push(rig);
  return rig;
}

function profileWith(alarms: Partial<MonitorD3SetupProfile["alarms"]>): MonitorD3SetupProfile {
  const base = withMains(true);
  return { ...base, alarms: { ...base.alarms, ...alarms } };
}

/** The tone plays of the audio service. */
function plays(rig: ToneRig): readonly PlayToneCall[] {
  return rig.audio.calls.flatMap((call) => (call.type === "playTone" ? [call] : []));
}

/** The length of one pass of a played tone in ms. */
function passMs(call: PlayToneCall | undefined): number {
  return (call?.definition.segments ?? []).reduce((sum, segment) => sum + segment.durationMs, 0);
}

/** HR 121: the medium alarm `HR Too High`. */
function mediumAlarm(rig: ToneRig): void {
  beatsUntilHr(rig.rig, 496, 121);
  rig.send({ type: "notice.show" });
}

/** Asystole of the cabled patient: the high alarm 5 s later. */
function highAlarm(rig: ToneRig): void {
  rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
  rig.advance(5000);
}

/** `SpO2 Sensor Off` set to medium and the sensor off: a medium technical alarm, audible. */
function sensorOffAlarm(rig: ToneRig): void {
  rig.configure((settings) => withSpo2SensorOffLevel(settings, "medium"));
  rig.send({ type: "patient.updated", snapshot: cabledPatient() });
}

function mark(rig: ToneRig): void {
  rig.audio.clearCalls();
}

describe("MonitorD3 alarm tones: which tone sounds", () => {
  it("D3-ALM-120 D3-ALM-008 D3-SND-009 one alarm tone at a time, the one of the highest audible level: low, then medium replaces it, then high", () => {
    const rig = start({ make: (options) => createRunningRig("monitor", options) });
    expect(playedIds(rig.audio)).toEqual(["tone-alarm-low"]);
    mark(rig);
    rig.send({ type: "patient.updated", snapshot: sensorPatient() });
    mediumAlarm(rig);
    expect(playedIds(rig.audio)).toEqual(["tone-alarm-medium"]);
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-low"]);
    mark(rig);
    highAlarm(rig);
    expect(playedIds(rig.audio)).toEqual(["tone-alarm-high"]);
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-medium"]);
  });

  it("D3-ALM-124 D3-SND-010 a higher level stops the running burst and starts its own in the frame it becomes the tone level", () => {
    const rig = start();
    sensorOffAlarm(rig);
    rig.advance(3000);
    mark(rig);
    rig.send({ type: "patient.updated", snapshot: cabledPatient({ rhythm: ASYSTOLE }) });
    rig.advance(4999);
    expect(plays(rig)).toEqual([]);
    rig.advance(1);
    const at = rig.rig.clock.now();
    expect(plays(rig).map((call) => [call.definition.id, call.atMs])).toEqual([
      ["tone-alarm-high", at],
    ]);
    expect(rig.audio.calls.filter((call) => call.type === "stopTone")).toEqual([
      { type: "stopTone", id: "tone-alarm-medium", atMs: at },
    ]);
  });

  it("D3-ALM-124 D3-ALM-125 a lower level takes over from its beginning in the frame the higher alarm ends, and an alarm that ends in its silence plays nothing more", () => {
    const rig = start();
    sensorOffAlarm(rig);
    rig.send({ type: "patient.updated", snapshot: cabledPatient({ rhythm: ASYSTOLE }) });
    rig.advance(7000);
    mark(rig);
    rig.send({ type: "patient.updated", snapshot: cabledPatient() });
    const at = rig.rig.clock.now();
    expect(plays(rig).map((call) => [call.definition.id, call.atMs])).toEqual([
      ["tone-alarm-medium", at],
    ]);
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-high"]);
    mark(rig);
    rig.advance(500);
    rig.send({ type: "patient.updated", snapshot: sensorPatient() });
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-medium"]);
    mark(rig);
    rig.advance(60_000);
    expect(plays(rig)).toEqual([]);
  });

  it("D3-ALM-124 the same level keeps its pattern and interval: a second medium alarm starting or ending leaves the running tone alone", () => {
    const rig = start();
    sensorOffAlarm(rig);
    rig.advance(3000);
    mark(rig);
    beatsUntilHr(rig.rig, 496, 121);
    rig.send({ type: "notice.show" });
    expect(
      presentationOf(rig.rig).alarms.filter((alarm) => alarm.priority === "medium"),
    ).toHaveLength(2);
    beatsUntilHr(rig.rig, 500, 120);
    rig.send({ type: "notice.show" });
    expect(rig.audio.calls).toEqual([]);
  });
});

describe("MonitorD3 alarm tones: the pass of each level and the intervals", () => {
  it.each([
    ["high", 13_500, 3, 6500],
    ["medium", 21_000, 30, 31_000],
    ["low", 20_000, 16, 16_000],
  ] as const)(
    "D3-ALM-121 D3-ALM-122 D3-ALM-123 D3-SND-011 the %s pass lasts %i ms at the factory interval, %i ms with another interval",
    (level, factoryMs, interval, otherMs) => {
      const key =
        level === "high"
          ? "toneIntervalHighS"
          : level === "medium"
            ? "toneIntervalMediumS"
            : "toneIntervalLowS";
      for (const [alarms, expected] of [
        [{}, factoryMs],
        [{ [key]: interval }, otherMs],
      ] as const) {
        const rig = start({ setup: profileWith(alarms) });
        if (level === "high") {
          highAlarm(rig);
        } else if (level === "medium") {
          mediumAlarm(rig);
        } else {
          rig.send({ type: "patient.updated", snapshot: cabledPatient() });
        }
        const call = plays(rig).at(-1);
        expect(call?.definition.id).toBe(`tone-alarm-${level === "low" ? "low" : level}`);
        expect(passMs(call)).toBe(expected);
        expect(call?.definition.repeat).toBe("continuous");
      }
    },
  );
});

describe("MonitorD3 alarm tones: volume, special alarms and the alarm states", () => {
  it("D3-ALM-126 D3-ALM-151 a new session volume applies from the next burst: nothing at once, the same tone again at the pass start with the new gain", () => {
    const rig = start();
    sensorOffAlarm(rig);
    const first = plays(rig).at(-1);
    const startedAt = first?.atMs ?? 0;
    rig.advance(3000);
    mark(rig);
    rig.send({ type: "alarm.volumeSet", volume: 8 });
    expect(rig.audio.calls).toEqual([]);
    rig.advance(21_000 - 3000 - 1);
    expect(rig.audio.calls).toEqual([]);
    rig.advance(1);
    const next = plays(rig);
    expect(next.map((call) => [call.definition.id, call.atMs])).toEqual([
      ["tone-alarm-medium", startedAt + 21_000],
    ]);
    expect((next[0]?.definition.gain ?? 0) / (first?.definition.gain ?? 1)).toBeCloseTo(4, 5);
  });

  it("D3-ALM-126 D3-ALM-078 D3-SND-012 a special alarm plays at the full volume step whatever the session volume", () => {
    const rig = start({ setup: withBattery(10, withMains(false)) });
    expect(presentationOf(rig.rig).alarms.map((alarm) => alarm.id)).toContain("lowBattery");
    const call = plays(rig).at(-1);
    expect(call?.definition.id).toBe("tone-alarm-high");
    expect(call?.definition.gain).toBeCloseTo(0.36, 5);
  });

  it("D3-ALM-129 the pause countdown, the minute change of its text and the state change make no alarm sound", () => {
    const rig = start();
    rig.send({ type: "key.alarmPause" });
    mark(rig);
    rig.advance(125_000);
    expect(rig.audio.calls).toEqual([]);
  });

  it("D3-ALM-120 D3-ALM-132 D3-ALM-134 D3-SND-012 paused: the alarm tone stops at once and nothing sounds until the pause ends, then the alarm that still holds sounds again from its beginning", () => {
    const rig = start();
    highAlarm(rig);
    mark(rig);
    rig.send({ type: "key.alarmPause" });
    const pressedAt = rig.rig.clock.now();
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-high"]);
    mark(rig);
    rig.advance(119_999);
    expect(plays(rig)).toEqual([]);
    rig.advance(1);
    expect(plays(rig).map((call) => [call.definition.id, call.atMs])).toEqual([
      ["tone-alarm-high", pressedAt + 120_000],
    ]);
  });

  it("D3-ALM-120 D3-ALM-136 D3-ALM-138 alarm off (Manual Defib) and AED mode: no physiological or technical alarm tone, a special alarm sounds in both", () => {
    for (const position of ["manual", "aed"] as const) {
      const rig = start({ position, setup: withBattery(10, withMains(false)) });
      expect(
        plays(rig).map((call) => call.definition.id),
        position,
      ).toEqual(["tone-alarm-high"]);
      const quiet = start({ position });
      quiet.send({ type: "patient.updated", snapshot: cabledPatient() });
      quiet.advance(30_000);
      expect(plays(quiet), position).toEqual([]);
    }
  });

  it("D3-ALM-153 D3-ALM-120 audio off (volume 0): every alarm stays presented but no tone sounds except a special alarm", () => {
    const rig = start({ setup: profileWith({ audioOff: "enabled" }) });
    mediumAlarm(rig);
    mark(rig);
    rig.send({ type: "alarm.volumeSet", volume: 0 });
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-medium"]);
    expect(presentationOf(rig.rig)).toMatchObject({ state: "audioOff" });
    expect(presentationOf(rig.rig).alarms.some((alarm) => alarm.presented)).toBe(true);
    mark(rig);
    rig.advance(30_000);
    expect(plays(rig)).toEqual([]);
  });

  it("D3-ALM-009 D3-ALM-211 D3-PWR-064 no alarm tone in starting, during the lamp test, while shutting down and off, also with a special alarm that holds", () => {
    const rig = start({
      setup: withBattery(10, withMains(false)),
      make: (options) => createRig(options),
    });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(3900);
    expect(plays(rig)).toEqual([]);
    rig.advance(100);
    expect(plays(rig).map((call) => call.definition.id)).toEqual(["tone-alarm-high"]);
    mark(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-high"]);
    mark(rig);
    rig.advance(5000);
    expect(rig.rig.power()).toBe("shuttingDown");
    expect(plays(rig)).toEqual([]);
    rig.advance(70_000);
    expect(rig.rig.power()).toBe("off");
    expect(plays(rig)).toEqual([]);
  });

  it("D3-ALM-009 D3-PWR-064 a loss of power ends the alarm tone at once and no alarm tone follows in noPower", () => {
    const rig = start({
      setup: withBattery("absent", withMains(true)),
      make: (options) => createRunningRig("monitor", options),
    });
    expect(playedIds(rig.audio)).toEqual(["tone-alarm-low"]);
    mark(rig);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.rig.power()).toBe("noPower");
    expect(stoppedIds(rig.audio)).toEqual(["tone-alarm-low"]);
    mark(rig);
    rig.advance(60_000);
    expect(plays(rig)).toEqual([]);
  });
  it("D3-ALM-009 D3-PWR-047 D3-PWR-064 the switch-off of the depleted battery ends the alarm tone and no alarm tone follows in noPower", () => {
    const rig = start({
      setup: withBattery(1, withMains(false)),
      make: (options) => createRunningRig("monitor", options),
    });
    rig.advance(2000);
    expect(playedIds(rig.audio)).toContain("tone-alarm-high");
    rig.advance(180_000);
    expect(rig.rig.power()).toBe("noPower");
    expect(rig.rig.snapshot().context.alarms.running).toBe(false);
    mark(rig);
    rig.advance(60_000);
    expect(plays(rig)).toEqual([]);
  });
});

describe("MonitorD3 alarm tones: the reminder (AP18, D3-ALM-127)", () => {
  function reminding(extra: Partial<MonitorD3SetupProfile["alarms"]> = {}): ToneRig {
    const rig = start({
      setup: profileWith({ audioOff: "enabled", reminderTone: true, ...extra }),
      status: () => "verified",
    });
    rig.send({ type: "alarm.volumeSet", volume: 0 });
    mark(rig);
    return rig;
  }

  const reminders = (rig: ToneRig): readonly number[] =>
    plays(rig).flatMap((call) => (call.definition.id === "tone-alarm-reminder" ? [call.atMs] : []));

  it.each(["off", "audio off"] as const)(
    "D3-ALM-127 AP18 %s: the reminder is planned 60 s after the state began and every 60 s while it lasts (59 999 ms nothing)",
    (kind) => {
      const rig =
        kind === "off"
          ? start({
              position: "manual",
              status: () => "verified",
              setup: profileWith({ reminderTone: true }),
            })
          : reminding();
      const began = rig.rig.snapshot().context.alarmSignals.state.sinceMs;
      mark(rig);
      rig.advance(began + 59_999 - rig.rig.clock.now());
      expect(reminders(rig)).toEqual([]);
      rig.advance(1);
      expect(reminders(rig)).toEqual([began + 60_000]);
      rig.advance(60_000);
      expect(reminders(rig)).toEqual([began + 60_000, began + 120_000]);
    },
  );

  it("D3-ALM-127 D3-SET-215 the reminder plays at alarms.reminderVolume: high, med and low differ", () => {
    const gains = (["high", "medium", "low"] as const).map((level) => {
      const rig = reminding({ reminderVolume: level });
      rig.advance(60_000);
      return plays(rig).find((call) => call.definition.id === "tone-alarm-reminder")?.definition
        .gain;
    });
    expect(gains.every((gain) => gain !== undefined)).toBe(true);
    expect(new Set(gains).size).toBe(3);
  });

  it("D3-ALM-127 D3-SET-214 with alarms.reminderTone off nothing is planned; never while paused and never in AED mode", () => {
    const off = start({ position: "manual", status: () => "verified" });
    off.advance(180_000);
    expect(reminders(off)).toEqual([]);
    const paused = start({ status: () => "verified", setup: profileWith({ reminderTone: true }) });
    paused.send({ type: "key.alarmPause" });
    mark(paused);
    paused.advance(119_000);
    expect(reminders(paused)).toEqual([]);
    const aed = start({
      position: "aed",
      status: () => "verified",
      setup: profileWith({ reminderTone: true }),
    });
    aed.advance(180_000);
    expect(reminders(aed)).toEqual([]);
  });

  it("D3-ALM-128 MD-21 the reminder tone is unsure: its schedule runs (the request counts it) but the audio service hears nothing", () => {
    expect(statusOfSound("tone-alarm-reminder")).toBe("unsure");
    const rig = start({
      position: "manual",
      status: statusOfSound,
      setup: profileWith({ reminderTone: true }),
    });
    mark(rig);
    rig.advance(125_000);
    expect(rig.audio.calls).toEqual([]);
  });

  it("D3-ALM-127 a state that ends restarts the count: leaving audio off and entering it again plans 60 s from the new start", () => {
    const rig = reminding();
    rig.advance(30_000);
    rig.send({ type: "alarm.volumeSet", volume: 5 });
    rig.advance(40_000);
    expect(reminders(rig)).toEqual([]);
    rig.send({ type: "alarm.volumeSet", volume: 0 });
    const began = rig.rig.clock.now();
    rig.advance(60_000);
    expect(reminders(rig)).toEqual([began + 60_000]);
  });
});

describe("MonitorD3 alarm tones: timers that fire early", () => {
  it("D3-ALM-127 AP18 a reminder timer delivered 1 ms early sets itself again: the reminder is counted once, at its due time, and none is lost", () => {
    const rig = reminding();
    const clock = rig.rig.clock;
    // Only the first timer of each due time fires early, as a real timer that is a little early does.
    let fireEarly = true;
    const early: Clock = {
      now: () => clock.now(),
      setTimeout: (callback, delayMs) => {
        const delay = fireEarly ? Math.max(0, delayMs - 1) : delayMs;
        fireEarly = !fireEarly;
        return clock.setTimeout(callback, delay);
      },
      clearTimeout: (handle) => {
        clock.clearTimeout(handle);
      },
      setInterval: (callback, periodMs) => clock.setInterval(callback, periodMs),
      clearInterval: (handle) => {
        clock.clearInterval(handle);
      },
    };
    const requests: number[] = [];
    const cancel = driveAlarmTones(
      (request) => {
        requests.push(request.reminderTriggers);
      },
      early,
      rig.rig.snapshot(),
    );
    const began = rig.rig.snapshot().context.alarmSignals.state.sinceMs;
    clock.advanceBy(began + 60_000 - clock.now() - 1);
    expect(requests.at(-1)).toBe(0);
    clock.advanceBy(1);
    expect(requests.at(-1)).toBe(1);
    clock.advanceBy(59_999);
    expect(requests.at(-1)).toBe(1);
    clock.advanceBy(1);
    expect(requests.at(-1)).toBe(2);
    expect(Math.max(...requests)).toBe(2);
    cancel();
  });

  function reminding(): ToneRig {
    const rig = start({
      setup: profileWith({ audioOff: "enabled", reminderTone: true }),
      status: () => "verified",
    });
    rig.send({ type: "alarm.volumeSet", volume: 0 });
    return rig;
  }
});
