import { describe, expect, it } from "vitest";

import { arePhysiologicalAlarmsPresented } from "../alarm/alarm-state.js";
import { aedRig } from "./aed-rig.test-support.js";
import { alarmResetOfferedIn, alarmStateNameOf } from "./alarm-selectors.js";
import { createRig } from "./machine-rig.test-support.js";
import { manualRig } from "./manual-rig.test-support.js";
import { monitorD3Machine } from "./monitor-d3-machine.js";

import type { AlarmTriggerParams } from "./actions/alarm-state-actions.js";

describe("MonitorD3 AED alarm state through the seam", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-AED-100 AP09 AP10 AP11 entering AED mode from %s sets the state aed through applyAlarmTrigger mode.aed; physiological alarms are not presented",
    (from) => {
      const rig = manualRig({ position: from });
      rig.send({ type: "modeKnob.turn", position: "aed" });
      expect(alarmStateNameOf(rig.snapshot().context)).toBe("aed");
      expect(arePhysiologicalAlarmsPresented(rig.snapshot().context.alarmState)).toBe(false);
    },
  );

  it("D3-AED-100 D3-ALM-138 the state aed holds in every AED state and through a charge, a shock and the CPR status", () => {
    const rig = aedRig();
    for (const wait of [3000, 6000, 8000, 6000, 1000]) {
      rig.advance(wait);
      expect(alarmStateNameOf(rig.snapshot().context)).toBe("aed");
    }
    rig.send({ type: "press.shock" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("aed");
  });

  it("D3-AED-100 the mode trigger of the entry is raised by name: the alarm state is written only by applyAlarmTrigger, in the order of the entry", () => {
    const calls: string[] = [];
    const machine = monitorD3Machine.provide({
      actions: {
        applyAlarmTrigger: (_args, params: AlarmTriggerParams) => {
          calls.push(params.trigger);
        },
      },
    });
    const rig = createRig({ machine });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    calls.length = 0;
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(calls).toEqual(["mode.aed"]);
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
  });

  it("D3-AED-100 D3-AED-102 leaving AED mode: the trigger of the new mode ends the state aed (Monitor mode normal, Manual Defib mode off)", () => {
    const rig = aedRig();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("off");
  });

  it("D3-AED-100 D3-ALM-160 the Alarm Reset label is never offered in AED mode", () => {
    const rig = aedRig();
    expect(alarmResetOfferedIn(rig.snapshot().context)).toBe(false);
  });
});
