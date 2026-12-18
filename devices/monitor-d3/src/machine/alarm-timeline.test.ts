import { afterEach, describe, expect, it } from "vitest";

import { ASYSTOLE, cabledPatient } from "../monitoring/patient.test-support.js";
import { alarmOf, beatsUntilHr, presentationOf, quietRig } from "./alarm.test-support.js";
import { showPatient, sensorPatient } from "./monitoring.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

function quiet(position: "monitor" | "manual" | "pacer" | "aed" = "monitor"): MachineRig {
  const rig = quietRig(position);
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

describe("MonitorD3 alarm time line: Monitor mode with the factory profile", () => {
  it("D3-ALM-004 D3-ALM-020 D3-ALM-005 AL01 HR 121 against the high limit 120 gives HR Too High, medium, presented and audible in the frame the HR shows 121", () => {
    const rig = quiet();
    expect(presentationOf(rig).alarms.map((entry) => entry.id)).toEqual([]);
    expect(rig.snapshot().context.monitoring.ecg.hr).toBe(120);
    expect(beatsUntilHr(rig, 496, 121)).toBe(121);
    expect(alarmOf(rig, "hrTooHigh")).toMatchObject({
      priority: "medium",
      presented: true,
      audible: true,
      status: "active",
      activeSinceMs: rig.clock.now(),
    });
  });

  it("D3-ALM-161 D3-ALM-163 D3-ALM-101 Alarm Reset acknowledges it (the mark, not audible, the reset symbol pending) and a new SpO2 Sensor Off clears the pending flag", () => {
    const rig = quiet();
    beatsUntilHr(rig, 496, 121);
    rig.send({ type: "alarm.resetPressed" });
    expect(alarmOf(rig, "hrTooHigh")).toMatchObject({
      status: "acknowledged",
      ackMark: true,
      audible: false,
      presented: true,
    });
    expect(presentationOf(rig).resetPending).toBe(true);
    showPatient(rig, cabledPatient());
    expect(alarmOf(rig, "spo2SensorOff")).toMatchObject({ status: "active", audible: true });
    expect(presentationOf(rig).resetPending).toBe(false);
  });

  it("D3-ALM-164 D3-ALM-170 AL11 HR 120 ends the acknowledged alarm without latching and HR 121 again starts a new, audible one", () => {
    const rig = quiet();
    beatsUntilHr(rig, 496, 121);
    rig.send({ type: "alarm.resetPressed" });
    expect(beatsUntilHr(rig, 500, 120)).toBe(120);
    expect(alarmOf(rig, "hrTooHigh")).toBeUndefined();
    expect(beatsUntilHr(rig, 496, 121)).toBe(121);
    expect(alarmOf(rig, "hrTooHigh")).toMatchObject({
      status: "active",
      audible: true,
      ackMark: false,
      activeSinceMs: rig.clock.now(),
    });
  });

  it("D3-ALM-132 D3-ALM-133 D3-ALM-134 D3-CTL-033 AP04 AP05 an Alarm Pause press gives paused for 120 000 ms, physiological alarms not presented, a technical alarm that starts during the pause presented and silent, a class C alarm restored at the end", () => {
    const rig = quiet();
    beatsUntilHr(rig, 496, 121);
    rig.send({ type: "key.alarmPause" });
    const pressedAt = rig.clock.now();
    expect(presentationOf(rig)).toMatchObject({
      state: "paused",
      pause: { running: true, remainingMs: 120_000 },
    });
    expect(alarmOf(rig, "hrTooHigh")).toMatchObject({ presented: false, audible: false });
    rig.advance(60_000);
    expect(presentationOf(rig).pause.remainingMs).toBe(60_000);
    rig.send({ type: "patient.updated", snapshot: cabledPatient() });
    expect(alarmOf(rig, "spo2SensorOff")).toMatchObject({ presented: true, audible: false });
    rig.advance(60_000 - 1);
    expect(presentationOf(rig).state).toBe("paused");
    rig.advance(1);
    expect(rig.clock.now()).toBe(pressedAt + 120_000);
    expect(presentationOf(rig)).toMatchObject({ state: "normal", pause: { running: false } });
    expect(alarmOf(rig, "spo2SensorOff")).toMatchObject({ presented: true, audible: true });
  });

  it("D3-ALM-050 D3-ALM-065 asystole with a valid cable ECG gives Asystole, high and exclusive, at ecg.asystoleDelayS and not 1 ms before", () => {
    const rig = quiet();
    rig.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    const shownAt = rig.clock.now();
    rig.advance(4999);
    expect(rig.clock.now()).toBe(shownAt + 4999);
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    rig.advance(1);
    expect(alarmOf(rig, "asystole")).toMatchObject({
      status: "active",
      priority: "high",
      exclusive: true,
      inPhysArea: true,
      audible: true,
    });
  });
});
