import { describe, expect, it } from "vitest";

import { alarmResetOfferedIn, alarmStateNameOf } from "./alarm-selectors.js";
import { createRig } from "./machine-rig.test-support.js";
import { manualProfile, manualRig } from "./manual-rig.test-support.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";

import type { AlarmStateTrigger } from "../alarm/alarm-state.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/** The alarm state name of the rig. */
function stateOf(rig: MachineRig): string {
  return alarmStateNameOf(rig.snapshot().context);
}

describe("MonitorD3 alarm state call sites of the seam", () => {
  it.each([
    ["monitor", "normal"],
    ["pacer", "normal"],
    ["manual", "off"],
    ["aed", "aed"],
  ] as const)(
    "D3-ALM-130 AP01 to AP03 the lamp test ends in %s mode in the state %s",
    (position, expected) => {
      const rig = manualRig({ position });
      expect(stateOf(rig)).toBe(expected);
    },
  );

  it("D3-ALM-130 AP02 switched on into manual the state is off at the end of the lamp test", () => {
    const rig = createRig({ setup: manualProfile() });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(3999);
    expect(stateOf(rig)).toBe("off");
    rig.advance(1);
    expect(stateOf(rig)).toBe("off");
  });

  it("D3-ALM-130 AP01 switched on into monitor the state is normal and Alarm Reset is offered by the selector", () => {
    const rig = createRig({ setup: manualProfile() });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(stateOf(rig)).toBe("normal");
    expect(alarmResetOfferedIn(rig.snapshot().context)).toBe(true);
  });

  it("D3-MAN-005 AP08 entering Manual Defib sets off from Monitor mode, and AP07 entering Monitor mode ends it", () => {
    const rig = manualRig({ position: "monitor" });
    expect(stateOf(rig)).toBe("normal");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(stateOf(rig)).toBe("off");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(stateOf(rig)).toBe("normal");
  });

  it("D3-MAN-005 AP08 the manual therapy access decides: a turn that asks does not set off before the access is granted", () => {
    const rig = manualRig({ position: "monitor", manual: { therapyAccess: "confirmed" } });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(stateOf(rig)).toBe("normal");
    rig.send({ type: "access.granted", mode: "manual" });
    expect(stateOf(rig)).toBe("off");
  });

  it("D3-SYN-006 AP07, AP12 switching sync on ends alarm off: the state is normal and Alarm Reset is offered", () => {
    const rig = manualRig();
    expect(alarmResetOfferedIn(rig.snapshot().context)).toBe(false);
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    expect(stateOf(rig)).toBe("normal");
    expect(alarmResetOfferedIn(rig.snapshot().context)).toBe(true);
  });

  it("D3-MAN-006 D3-SYN-007 AP08 every exit from sync sets off again: Exit Sync and the automatic end after a shock", () => {
    const exit = manualRig();
    exit.send({ type: "sync.enter" });
    exit.send({ type: "sync.confirm" });
    exit.send({ type: "sync.exit" });
    expect(stateOf(exit)).toBe("off");
    const automatic = manualRig();
    automatic.send({ type: "sync.enter" });
    automatic.send({ type: "sync.confirm" });
    automatic.send({ type: "press.charge" });
    automatic.advance(2900);
    automatic.send({ type: "press.shock" });
    automatic.advance(100);
    automatic.send({ type: "patient.qrs", at: automatic.clock.now(), qrsMs: 90 });
    automatic.advance(100);
    expect(stateOf(automatic)).toBe("off");
  });

  it("D3-SYN-007 leaving the mode with sync on does not apply sync.exited: the alarm state of the new mode decides", () => {
    const rig = manualRig();
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(stateOf(rig)).toBe("normal");
  });

  it("D3-PWR-090 the alarm state is fresh at every new mission", () => {
    const rig = manualRig();
    expect(stateOf(rig)).toBe("off");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(30_000);
    expect(rig.power()).toBe("off");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(stateOf(rig)).toBe("normal");
    rig.advance(4000);
    expect(stateOf(rig)).toBe("normal");
  });
});

/** A rig and the triggers its `applyAlarmTrigger` received. */
interface TriggerRecordingRig {
  readonly rig: MachineRig;
  readonly triggers: AlarmStateTrigger[];
}

describe("MonitorD3 alarm state writer of the seam", () => {
  /** A rig in which `applyAlarmTrigger` only records its trigger: no other path may change the state. */
  function recordingRig(position: "monitor" | "manual"): TriggerRecordingRig {
    const triggers: AlarmStateTrigger[] = [];
    const machine = monitorD3Machine.provide({
      actions: {
        applyAlarmTrigger: (_args, params) => {
          triggers.push(params.trigger);
        },
      },
    });
    const rig = manualRig({ position, rig: { machine } });
    triggers.length = 0;
    return { rig, triggers };
  }

  it("D3-ALM-130 the lamp test end goes through applyAlarmTrigger and nothing else writes the state", () => {
    const triggers: AlarmStateTrigger[] = [];
    const machine = monitorD3Machine.provide({
      actions: {
        applyAlarmTrigger: (_args, params) => {
          triggers.push(params.trigger);
        },
      },
    });
    const rig = manualRig({ position: "monitor", rig: { machine } });
    expect(triggers).toEqual(["mode.monitor", "lampTest.end"]);
    expect(stateOf(rig)).toBe("normal");
  });

  it("D3-MAN-005 the mode entries raise applyAlarmTrigger and leave the state to it", () => {
    const { rig, triggers } = recordingRig("monitor");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(triggers).toEqual(["mode.manual"]);
    expect(stateOf(rig)).toBe("normal");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(triggers).toEqual(["mode.manual", "mode.monitor"]);
    expect(stateOf(rig)).toBe("normal");
  });

  it("D3-SYN-006 D3-SYN-007 sync entered and exited raise applyAlarmTrigger in order", () => {
    const { rig, triggers } = recordingRig("manual");
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    expect(triggers).toEqual(["sync.entered"]);
    rig.send({ type: "sync.exit" });
    expect(triggers).toEqual(["sync.entered", "sync.exited"]);
    expect(stateOf(rig)).toBe("normal");
  });
});
