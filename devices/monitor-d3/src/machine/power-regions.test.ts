import { afterEach, describe, expect, it } from "vitest";

import { INITIAL_ALARM_STATE } from "../alarm/alarm-state.js";
import { aedOf, aedRig, NOT_SHOCKABLE } from "./aed-rig.test-support.js";
import { chargeFully, manualRig, therapyOf, tapKey } from "./manual-rig.test-support.js";
import { nibpOf, showCuff } from "./nibp.test-support.js";
import { pacerRig, startPacing } from "./pacer-rig.test-support.js";
import { missionRuntimeMs, modeOf } from "./selectors.js";
import { cursorOf, press, turn } from "./ui.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { TraineeSettings } from "./trainee-settings.js";

const rigs: MachineRig[] = [];

/** The patient the therapy needs besides the cuff: the pads and the 3-wire cable. */
const WITH_PADS: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb3", off: [] } },
};

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The trainee settings with one value of every group changed from the factory profile. */
function changed(current: TraineeSettings): TraineeSettings {
  return {
    ...current,
    category: "pediatric",
    highContrast: true,
    brightness: 3,
    keyVolume: 7,
    voiceVolume: "low",
    ecg: { ...current.ecg, gain1: current.ecg.gain1 === "x1" ? "x2" : "x1", qrsVolume: 6 },
    spo2: { ...current.spo2, sensitivity: "low", nibpSimul: true },
    co2: { ...current.co2, apneaTimeS: 40 },
    nibp: { ...current.nibp, interval: 15 },
    alarms: { ...current.alarms, volume: 9, latching: true },
  };
}

/** The cursor home of Manual Defib mode (D3-SCR-062). */
const MANUAL_HOME = "ecg1Lead";

/** A device in Manual Defib mode with a mission in every region that the retention must not keep. */
function busyMission(): MachineRig {
  const rig = manualRig({ manual: { syncAfterShock: false } });
  rigs.push(rig);
  showCuff(rig, WITH_PADS);
  rig.send({
    type: "trainee.settingsChanged",
    settings: changed(rig.snapshot().context.traineeSettings),
  });
  tapKey(rig, "nibp");
  rig.advance(60_000);
  chargeFully(rig);
  expect(nibpOf(rig).lastResult).toBeDefined();
  tapKey(rig, "shock");
  expect(therapyOf(rig).manual?.message?.kind).toBe("shockDelivered");
  rig.advance(1000);
  chargeFully(rig);
  rig.send({ type: "sync.enter" });
  rig.send({ type: "sync.confirm" });
  tapKey(rig, "event");
  press(rig);
  turn(rig, 2);
  expect(cursorOf(rig)).not.toBe(MANUAL_HOME);
  return rig;
}

/** What a new mission leaves in every region (D3-PWR-090); the runtime has counted from the turn, the start-up included. */
function expectFreshMission(rig: MachineRig, sinceTurnMs: number): void {
  const { context } = rig.snapshot();
  expect(missionRuntimeMs(rig.snapshot(), rig.clock.now())).toBe(sinceTurnMs);
  expect(therapyOf(rig).shocks).toBe(0);
  expect(therapyOf(rig).charge).toBeUndefined();
  expect(therapyOf(rig).manual?.sync.on).not.toBe(true);
  expect(nibpOf(rig).phase).toBe("idle");
  expect(nibpOf(rig).lastResult).toBeUndefined();
  expect(therapyOf(rig).manual?.message).toBeUndefined();
  expect(context.mark).toBeUndefined();
  expect(context.pacer).toBeUndefined();
  expect(context.metronome.running).toBe(false);
  expect(context.dialog).toBeUndefined();
  expect(context.panel).toBeUndefined();
  // A device switched on into Manual Defib starts with the alarms off (D3-ALM-130): the `normal` of the sync is gone.
  expect(context.alarmState).toEqual({ ...INITIAL_ALARM_STATE, name: "off" });
}

describe("MonitorD3 power: a loss of power across every region (D3-PWR-034)", () => {
  it("D3-PWR-034 D3-PWR-033 a restart 59.999 s after the loss keeps the settings of every group the trainee changed, and nothing of the mission: no runtime, shocks, charge, sync, NIBP result, mark or alarm state", () => {
    const rig = busyMission();
    const kept = rig.snapshot().context.traineeSettings;
    expect(kept.category).toBe("pediatric");
    expect(therapyOf(rig).shocks).toBeGreaterThan(0);
    expect(rig.snapshot().context.alarmState.name).toBe("normal");
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    expect(rig.power()).toBe("noPower");
    rig.advance(59_999);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(rig.power()).toBe("starting");
    expect(rig.snapshot().context.traineeSettings).toEqual(kept);
    rig.advance(2000);
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(rig.snapshot().context.traineeSettings).toEqual(kept);
    expectFreshMission(rig, 2000);
  });

  it("D3-PWR-034 D3-PWR-035 a restart at 60.000 s takes the profile in force: every changed setting is back to the profile", () => {
    const rig = busyMission();
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    rig.advance(60_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(2000);
    const after = rig.snapshot().context.traineeSettings;
    expect(after.category).toBe("adult");
    expect(after.highContrast).toBe(false);
    expect(after.brightness).toBe(8);
    expect(after.keyVolume).toBe(2);
    expect(after.alarms.volume).toBe(2);
    expect(after.alarms.latching).toBe(false);
    expect(after.nibp.interval).toBe("manual");
    expect(after.spo2.nibpSimul).toBe(false);
    expect(after.co2.apneaTimeS).toBe(20);
    expectFreshMission(rig, 2000);
  });
});

describe("MonitorD3 power: a new mission resets every region (D3-PWR-090)", () => {
  it("D3-PWR-090 a switch-off and a new switch-on reset the messages, shock counter, NIBP, marks, sync, charge, cursor and alarm states at once", () => {
    const rig = busyMission();
    expect(therapyOf(rig).shocks).toBeGreaterThan(0);
    expect(rig.snapshot().context.mark).toBeDefined();
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    expect(rig.power()).toBe("off");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    expect(modeOf(rig.snapshot())).toBe("manual");
    expectFreshMission(rig, 4000);
    expect(cursorOf(rig)).toBe(MANUAL_HOME);
    expect(rig.snapshot().context.traineeSettings.category).toBe("adult");
  });

  it("D3-PWR-090 D3-PAC-002 a new mission after Pacer mode with pacing on starts with the pacer off and the cursor on the pacer home", () => {
    const rig = pacerRig();
    rigs.push(rig);
    startPacing(rig);
    expect(rig.snapshot().context.pacer?.running).toBe(true);
    turn(rig, 1);
    expect(cursorOf(rig)).not.toBe("pacerRate");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    rig.advance(4000);
    expect(modeOf(rig.snapshot())).toBe("pacer");
    expect(rig.snapshot().context.pacer?.running).toBe(false);
    expect(cursorOf(rig)).toBe("pacerRate");
    expect(rig.snapshot().context.metronome.running).toBe(false);
  });

  it("D3-PWR-090 D3-AED-081 a new mission after the AED CPR status with the metronome starts with the metronome off and no AED state", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rigs.push(rig);
    tapKey(rig, "soft1");
    rig.advance(4000);
    expect(rig.snapshot().context.metronome.running).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_500);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(4000);
    expect(rig.snapshot().context.metronome.running).toBe(false);
    expect(aedOf(rig)?.phase).not.toBe("cpr");
    expect(cursorOf(rig)).toBe("ecg1Gain");
  });
});
