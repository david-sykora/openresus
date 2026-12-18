import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { FOUR_TARGETS, fixedTargets, noticeTarget } from "../input/input.test-support.js";
import { SCREEN_THEME } from "../screen/theme.js";
import { monitorB8Machine, statusOf } from "./index.js";
import { createOnRig, createRig, withStartMode } from "./machine-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

describe("MonitorB8 what the model leaves out (03, 01)", () => {
  it("B8-PWR-060 the standby of the button is the only standby: the machine has no patient standby state or event", () => {
    expect(Object.keys(monitorB8Machine.config.states ?? {})).not.toContain("patientStandby");
    const rig = createRig({ setup: withStartMode("instant") });
    rigs.push(rig);
    rig.send({ type: "press.power" });
    expect(JSON.stringify(rig.snapshot().value)).not.toMatch(/atient/u);
  });

  it("B8-PWR-061 B8-SET-030 the screen has one brightness: the machine has no brightness state and the screen no filter", () => {
    const rig = createRig();
    rigs.push(rig);
    expect(Object.keys(rig.snapshot().context).join(" ")).not.toMatch(/bright|dim|ambient/iu);
    expect(Object.keys(monitorB8FactoryProfile).join(" ")).not.toMatch(/bright|display/iu);
    expect(Object.keys(SCREEN_THEME).join(" ")).not.toMatch(/bright|dim/iu);
  });

  it("B8-PWR-062 B8-CTL-007 the processing unit, the rear switches and the USB link are not modelled: no state, no field in the status", () => {
    const rig = createRig();
    rigs.push(rig);
    expect(Object.keys(statusOf(rig.snapshot())).sort()).toEqual([
      "mains",
      "powered",
      "setupProfileId",
    ]);
    expect(JSON.stringify(Object.keys(monitorB8Machine.config.states ?? {}))).not.toMatch(
      /usb|processing|rear|link/iu,
    );
  });

  it("B8-SET-009 B8-SET-031 B8-SET-033 B8-SET-035 B8-SET-036 the settings that are not profile fields are fixed or come from the instructor: no colour, screen setup, care unit or profile choice exists in the profile or the machine events", () => {
    const profileGroups = Object.keys(monitorB8FactoryProfile);
    expect(profileGroups).toEqual([
      "general",
      "ecg",
      "spo2",
      "nibp",
      "co2",
      "temperature",
      "alarms",
      "sounds",
      "twelveLead",
      "simulation",
    ]);
    expect(SCREEN_THEME.background).toBe("#000000");
    const rig = createRig();
    rigs.push(rig);
    expect(Object.keys(rig.snapshot().context)).not.toContain("palette");
  });

  it("B8-SET-032 B8-CTL-028 touch is never switched off: a touch acts after any earlier input, there is no touch-off state", () => {
    const rig = createOnRig(fixedTargets(FOUR_TARGETS), withStartMode("instant"));
    rigs.push(rig);
    expect(Object.keys(rig.snapshot().context).join(" ")).not.toMatch(/touchoff|touchdisabled/iu);
    rig.advance(30_000);
    rig.send({ type: "touch.press", x: 150, y: 150 });
    expect(rig.snapshot().context.focus).toBe("a");
  });

  it("B8-OPT-009 B8-OPT-018 a touch on the notice box in the alarm area has no effect: the box is no focus target", () => {
    const rig = createOnRig(() => [noticeTarget("patientBox", 960, 10, true, 100)]);
    rigs.push(rig);
    rig.send({ type: "notice.show" });
    rig.send({ type: "touch.press", x: 200, y: 50 });
    rig.send({ type: "touch.release", x: 200, y: 50 });
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(rig.snapshot().context.messages.entries).toHaveLength(1);
    rig.advance(2999);
    expect(rig.snapshot().context.messages.entries).toHaveLength(1);
  });

  it("B8-SET-036 B8-PWR-005 the monitor offers no profile selection: the only event that changes the profile is the instructor's setup.changed", () => {
    const rig = createRig();
    rigs.push(rig);
    rig.send({
      type: "setup.changed",
      profileId: rig.snapshot().context.profileId,
      profile: monitorB8FactoryProfile,
    });
    expect(rig.snapshot().context.pending?.profileId).toBe("factory");
  });
});
