import { afterEach, describe, expect, it } from "vitest";

import type { MonitorD3SetupProfile } from "@openresus/protocol";

import {
  withEcgLeadOffLevel,
  withLimit,
  withRowEnabled,
  withRowLevel,
  withVolume,
} from "../alarm/alarm-settings-update.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import {
  alarmIdsOf,
  alarmOf,
  beatsUntilHr,
  presentationOf,
  quietRig,
} from "./alarm.test-support.js";
import { createRig, createRunningRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { showPatient } from "./monitoring.test-support.js";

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

/** The profile in force with changes of its group `alarms`. */
function profileAlarms(changes: Partial<MonitorD3SetupProfile["alarms"]>): MonitorD3SetupProfile {
  const base = withMains(true);
  return { ...base, alarms: { ...base.alarms, ...changes } };
}

/** Changes the alarm settings in force as the `Para. Alarm` table does: one event that replaces the trainee settings. */
function configure(
  rig: MachineRig,
  change: (settings: ReturnType<typeof alarmsOf>) => ReturnType<typeof alarmsOf>,
): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, alarms: change(settings.alarms) },
  });
}

function alarmsOf(rig: MachineRig): AlarmSettings {
  return rig.snapshot().context.traineeSettings.alarms;
}

describe("MonitorD3 alarm model: the machine side", () => {
  it("D3-ALM-003 alarms are device-side: no device action and no protocol event for any alarm, key or state", () => {
    const rig = track(quietRig());
    const before = rig.actions.map((action) => action.type);
    beatsUntilHr(rig, 496, 121);
    rig.send({ type: "alarm.resetPressed" });
    expect(alarmIdsOf(rig)).not.toEqual([]);
    rig.send({ type: "key.alarmPause" });
    rig.advance(120_000);
    expect(rig.actions.map((action) => action.type)).toEqual(before);
  });

  it("D3-ALM-007 D3-SET-200 a change of a limit, of a row's On/Off or of its Level is evaluated at once: an alarm starts or ends in the frame of the change and an active alarm takes its level", () => {
    const rig = track(quietRig());
    expect(alarmIdsOf(rig)).toEqual([]);
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    expect(alarmOf(rig, "hrTooHigh")).toMatchObject({
      status: "active",
      priority: "medium",
      activeSinceMs: rig.clock.now(),
    });
    configure(rig, (settings) => withRowLevel(settings, "hr", "high"));
    expect(alarmOf(rig, "hrTooHigh")?.priority).toBe("high");
    configure(rig, (settings) => withRowEnabled(settings, "hr", false));
    expect(alarmOf(rig, "hrTooHigh")).toBeUndefined();
    configure(rig, (settings) => withRowEnabled(settings, "hr", true));
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 120));
    expect(alarmOf(rig, "hrTooHigh")).toBeUndefined();
  });

  it("D3-ALM-007 D3-SET-201 D3-ALM-030 switching the PR row on switches the HR row off in the same frame and ends its alarm", () => {
    const rig = track(quietRig());
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    expect(alarmOf(rig, "hrTooHigh")).toBeDefined();
    configure(rig, (settings) => withRowEnabled(settings, "pr", true));
    expect(alarmsOf(rig).rows.hr.enabled).toBe(false);
    expect(alarmOf(rig, "hrTooHigh")).toBeUndefined();
  });

  it("D3-ALM-009 during the lamp test nothing is evaluated or presented and the Alarm Pause key has no effect and no tone; at its end the alarms start", () => {
    const rig = track(createRig({ setup: withBattery("absent", withMains(true)) }));
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2500);
    expect(rig.snapshot().context.alarms.running).toBe(false);
    const tones = rig.sound.plays.length;
    rig.send({ type: "press.alarmPause" });
    rig.send({ type: "release.alarmPause" });
    expect(rig.sound.plays).toHaveLength(tones);
    expect(rig.snapshot().context.alarmState.name).toBe("normal");
    expect(presentationOf(rig).alarms).toEqual([]);
    rig.advance(1500);
    expect(alarmOf(rig, "noBattery")).toMatchObject({ presented: true, audible: true });
    rig.send({ type: "press.alarmPause" });
    expect(presentationOf(rig).state).toBe("paused");
  });

  it("D3-ALM-010 D3-PWR-090 at every switch-on there is no instance, no pause, no acknowledgement and no latch, and the settings come from the profile in force", () => {
    const rig = track(createRunningRig("monitor", { setup: profileAlarms({ latching: true }) }));
    showPatient(rig, cabledPatient());
    rig.send({ type: "key.alarmPause" });
    configure(rig, (settings) => withVolume(withEcgLeadOffLevel(settings, "high"), 7));
    expect(presentationOf(rig).state).toBe("paused");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(30_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.alarms).toMatchObject({
      running: false,
      set: { instances: [] },
      ackSources: [],
    });
    expect(rig.snapshot().context.alarmState).toMatchObject({
      name: "normal",
      pause: { status: "none" },
    });
    expect(alarmsOf(rig)).toMatchObject({ latching: true, ecgLeadOffLevel: "low", volume: 2 });
    rig.advance(4000);
    expect(presentationOf(rig).state).toBe("normal");
  });

  it("D3-ALM-142 the Alarm Pause key works with a menu open and does not close it", () => {
    const rig = track(createRunningRig("monitor", { setup: withMains(true) }));
    rig.send({ type: "press.menu" });
    rig.send({ type: "release.menu" });
    const panel = rig.snapshot().context.panel;
    expect(panel).toBeDefined();
    const tones = rig.sound.plays.filter((play) => play.id === "tone-key").length;
    rig.send({ type: "press.alarmPause" });
    rig.send({ type: "release.alarmPause" });
    expect(presentationOf(rig).state).toBe("paused");
    expect(rig.snapshot().context.panel).toEqual(panel);
    expect(rig.sound.plays.filter((play) => play.id === "tone-key")).toHaveLength(tones + 1);
    rig.send({ type: "press.alarmPause" });
    expect(presentationOf(rig).state).toBe("normal");
  });
});
