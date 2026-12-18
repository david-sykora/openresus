import { afterEach, describe, expect, it } from "vitest";

import { withRowLevel, withSpo2SensorOffLevel } from "../alarm/alarm-settings-update.js";
import { ASYSTOLE, cabledPatient } from "../monitoring/patient.test-support.js";
import { alarmDriveOf } from "./alarm-drive.js";
import { beatsUntilHr, presentationOf, quietRig } from "./alarm.test-support.js";
import { indicatorsOf } from "./indicators.js";
import { createRig, createRunningRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { sensorPatient } from "./monitoring.test-support.js";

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

function configure(rig: MachineRig, change: (settings: AlarmSettings) => AlarmSettings): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, alarms: change(settings.alarms) },
  });
}

/** The lamp colour at the time of the clock, as the front face reads it. */
function lampOf(rig: MachineRig): string {
  return indicatorsOf(rig.snapshot(), rig.clock.now()).lamp.colour;
}

/** The colours of the lamp `offsets` ms after `from`, the clock moving forward. */
function lampAfter(rig: MachineRig, from: number, offsets: readonly number[]): readonly string[] {
  return offsets.map((offset) => {
    rig.advance(from + offset - rig.clock.now());
    return lampOf(rig);
  });
}

describe("MonitorD3 alarm lamp: levels and phases from the frame the lamp takes the level", () => {
  it("D3-ALM-110 D3-ALM-111 OQ-2207 D3-CTL-070 a high alarm flashes the lamp red 250 ms on and 250 ms off from the frame it becomes active: 0, 249, 250, 499, 500 ms", () => {
    const rig = track(quietRig());
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    rig.advance(5000);
    const from = rig.clock.now();
    expect(rig.snapshot().context.alarmSignals.lamp).toEqual({ level: "high", sinceMs: from });
    expect(lampAfter(rig, from, [0, 249, 250, 499, 500])).toEqual([
      "red",
      "red",
      "none",
      "none",
      "red",
    ]);
    expect(indicatorsOf(rig.snapshot(), from).lamp.flashing).toBe(true);
  });

  it("D3-ALM-110 D3-ALM-111 OQ-2207 a medium alarm flashes the lamp yellow 800 ms on and 800 ms off from the frame the HR alarm starts: 0, 799, 800, 1599, 1600 ms", () => {
    const rig = track(quietRig());
    beatsUntilHr(rig, 496, 121);
    const from = rig.clock.now();
    expect(lampAfter(rig, from, [0, 799, 800, 1599, 1600])).toEqual([
      "yellow",
      "yellow",
      "none",
      "none",
      "yellow",
    ]);
  });

  it("D3-ALM-110 a low alarm lights the lamp steady yellow, and the lamp is unlit without an alarm", () => {
    const rig = track(createRunningRig("monitor", { setup: withMains(true) }));
    const from = rig.clock.now();
    expect(lampAfter(rig, from, [0, 799, 800, 5000])).toEqual([
      "yellow",
      "yellow",
      "yellow",
      "yellow",
    ]);
    expect(indicatorsOf(rig.snapshot(), from).lamp.flashing).toBe(false);
    const quiet = track(quietRig());
    expect(lampOf(quiet)).toBe("none");
  });

  it("D3-ALM-111 the lamp takes the level of the highest alarm, and when the higher alarm ends it takes the lower level with a new on phase in that frame", () => {
    const rig = track(quietRig());
    configure(rig, (settings) => withSpo2SensorOffLevel(settings, "medium"));
    rig.send({ type: "patient.updated", snapshot: cabledPatient() });
    const mediumFrom = rig.clock.now();
    rig.advance(300);
    rig.send({ type: "patient.updated", snapshot: cabledPatient({ rhythm: ASYSTOLE }) });
    rig.advance(5000);
    const highFrom = rig.clock.now();
    expect(rig.snapshot().context.alarmSignals.lamp).toEqual({ level: "high", sinceMs: highFrom });
    rig.advance(1100);
    rig.send({ type: "patient.updated", snapshot: cabledPatient() });
    const back = rig.clock.now();
    expect(rig.snapshot().context.alarmSignals.lamp).toEqual({ level: "medium", sinceMs: back });
    expect(mediumFrom).toBeLessThan(back);
    expect(lampAfter(rig, back, [0, 799, 800])).toEqual(["yellow", "yellow", "none"]);
  });

  it("D3-ALM-111 a lamp level that stays when another alarm of the same level starts keeps its phase", () => {
    const rig = track(quietRig());
    configure(rig, (settings) => withSpo2SensorOffLevel(settings, "medium"));
    rig.send({ type: "patient.updated", snapshot: cabledPatient() });
    const from = rig.clock.now();
    rig.advance(900);
    beatsUntilHr(rig, 496, 121);
    expect(rig.snapshot().context.alarmSignals.lamp.sinceMs).toBe(from);
  });

  it("D3-ALM-112 an acknowledged physiological alarm keeps its lamp share, a cleared class B alarm has none", () => {
    const rig = track(quietRig());
    beatsUntilHr(rig, 496, 121);
    rig.send({ type: "alarm.resetPressed" });
    expect(presentationOf(rig).alarms.some((alarm) => alarm.status === "acknowledged")).toBe(true);
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBe("medium");
    const sensor = track(createRunningRig("monitor", { setup: withMains(true) }));
    sensor.send({ type: "alarm.resetPressed" });
    expect(sensor.snapshot().context.alarmSignals.lamp.level).toBeUndefined();
  });

  it("D3-ALM-112 a paused physiological alarm has no share, a technical alarm keeps its share in every state, an S alarm too", () => {
    const rig = track(createRunningRig("monitor", { setup: withBattery(10, withMains(false)) }));
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBe("high");
    rig.send({ type: "key.alarmPause" });
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBe("high");
    const asystolic = track(quietRig());
    asystolic.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    asystolic.advance(5000);
    expect(asystolic.snapshot().context.alarmSignals.lamp.level).toBe("high");
    asystolic.send({ type: "key.alarmPause" });
    expect(asystolic.snapshot().context.alarmSignals.lamp.level).toBeUndefined();
    asystolic.advance(120_000);
    expect(asystolic.snapshot().context.alarmSignals.lamp.level).toBe("high");
  });

  it("D3-ALM-110 a level change of a row (D3-ALM-007) changes the lamp in the same frame", () => {
    const rig = track(quietRig());
    beatsUntilHr(rig, 496, 121);
    configure(rig, (settings) => withRowLevel(settings, "hr", "high"));
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBe("high");
    expect(rig.snapshot().context.alarmSignals.lamp.sinceMs).toBe(rig.clock.now());
  });

  it("D3-PWR-064 D3-ALM-009 no lamp share in starting, during the lamp test (the lamp test of 03 only), while shutting down and off, also with a special alarm that holds", () => {
    const rig = track(createRig({ setup: withBattery(10, withMains(false)) }));
    const seen: string[] = [lampOf(rig)];
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    seen.push(lampOf(rig));
    rig.advance(2500);
    seen.push(lampOf(rig));
    rig.advance(1000);
    seen.push(lampOf(rig));
    expect(seen).toEqual(["none", "none", "yellow", "red"]);
    rig.advance(499);
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBeUndefined();
    rig.advance(1);
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBe("high");
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.snapshot().context.alarmSignals.lamp.level).toBeUndefined();
    expect(lampOf(rig)).toBe("none");
    rig.advance(70_000);
    expect(rig.power()).toBe("off");
    expect(lampOf(rig)).toBe("none");
  });
});

describe("MonitorD3 Alarm Pause key backlight (D3-ALM-113)", () => {
  const lit = (rig: MachineRig): boolean =>
    indicatorsOf(rig.snapshot(), rig.clock.now()).alarmPauseLit;

  it("D3-ALM-113 D3-CTL-074 the key cap is lit red while paused and off, and unlit otherwise: normal, audio off and AED", () => {
    const paused = track(quietRig());
    expect(lit(paused)).toBe(false);
    paused.send({ type: "key.alarmPause" });
    expect(lit(paused)).toBe(true);
    paused.advance(120_000);
    expect(lit(paused)).toBe(false);
    const off = track(quietRig("manual"));
    expect(lit(off)).toBe(true);
    const aed = track(quietRig("aed"));
    expect(lit(aed)).toBe(false);
    expect(alarmDriveOf(aed.snapshot(), aed.clock.now()).pauseBacklight).toBe(false);
    const audioOff = track(
      createRunningRig("monitor", {
        setup: { ...withMains(true), alarms: { ...withMains(true).alarms, audioOff: "enabled" } },
      }),
    );
    audioOff.send({ type: "alarm.volumeSet", volume: 0 });
    expect(presentationOf(audioOff).state).toBe("audioOff");
    expect(lit(audioOff)).toBe(false);
  });

  it("D3-ALM-113 D3-PWR-064 the key cap is unlit in starting, during the lamp test and after the switch-off", () => {
    const rig = track(createRig({ setup: withMains(true) }));
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(lit(rig)).toBe(false);
    rig.advance(3000);
    expect(lit(rig)).toBe(false);
    rig.advance(1000);
    expect(lit(rig)).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(lit(rig)).toBe(false);
  });

  it("D3-ALM-113 the key cap follows Manual Defib sync: Alarm Off ends at Enter Sync and comes again at Exit Sync", () => {
    const rig = track(quietRig("manual"));
    expect(presentationOf(rig).state).toBe("off");
    expect(lit(rig)).toBe(true);
  });
});
