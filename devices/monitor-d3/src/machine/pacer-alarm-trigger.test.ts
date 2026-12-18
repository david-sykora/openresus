import { afterEach, describe, expect, it } from "vitest";

import { alarmStateNameOf } from "./alarm-selectors.js";
import { pacerRig } from "./pacer-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A rig on a mode that the test stops at the end. */
function made(position: "monitor" | "manual" | "pacer" | "aed"): MachineRig {
  const rig = pacerRig({ position });
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 Pacer mode and the alarm state", () => {
  it("D3-PAC-006 switching the device on into Pacer mode starts with the alarms active", () => {
    expect(alarmStateNameOf(made("pacer").snapshot().context)).toBe("normal");
  });

  it("D3-PAC-006 entering Pacer mode from Manual Defib mode, where the alarms are off, switches them on", () => {
    const rig = made("manual");
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("off");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
  });

  it("D3-PAC-006 entering Pacer mode from AED mode, where the alarm state is aed, gives normal", () => {
    const rig = made("aed");
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("aed");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
  });

  it("D3-PAC-006 entering Pacer mode from Monitor mode keeps the active state", () => {
    const rig = made("monitor");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
  });

  it("D3-PAC-043 the parameter alarms stay active in Pacer mode, also while pacing: the state stays normal through the seam", () => {
    const rig = made("pacer");
    rig.send({ type: "pacer.start" });
    rig.advance(5000);
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("normal");
  });

  it("D3-PAC-007 leaving Pacer mode for Manual Defib mode switches the alarms off again as that mode defines", () => {
    const rig = made("pacer");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("off");
  });
});
