import { describe, expect, it } from "vitest";

import { MonitorC3StatusSchema } from "@openresus/protocol";

import { hold, startMachine } from "./harness.test-support.js";
import {
  PADS_OFF,
  changePatient,
  click,
  detents,
  giveHr,
  pacerModeRig,
  pacerRig,
  runningRig,
  setIntensity,
  snapshotOf,
} from "./pacer-rig.test-support.js";
import { pacerDisplayOf, pacerMarkersOf } from "./selectors/pacer.js";
import { statusOf } from "./selectors/status.js";

import type { Harness } from "./harness.test-support.js";

function display(harness: Harness): ReturnType<typeof pacerDisplayOf> {
  return pacerDisplayOf(snapshotOf(harness));
}

function status(harness: Harness): ReturnType<typeof statusOf>["pacer"] {
  return statusOf(snapshotOf(harness)).pacer;
}

describe("the display of the pacer panel", () => {
  it("C3-PAC-009 C3-PAC-010 shows nothing outside pacer mode", () => {
    const harness = pacerRig();
    expect(display(harness)).toBeUndefined();
    click(harness, "pacer");
    click(harness, "monitor");
    expect(display(harness)).toBeUndefined();
  });

  it("C3-PAC-003 C3-PAC-010 shows the picture with the values behind it, then the basic panel with DEMAND, 0 mA and 70/min", () => {
    const harness = pacerRig();
    click(harness, "pacer");
    expect(display(harness)).toEqual({
      panel: "placement",
      therapy: "inactive",
      mode: "demand",
      overdrive: false,
      intensityMa: 0,
      frequency: 70,
      selected: undefined,
      placement: true,
    });
    click(harness, "soft4");
    expect(display(harness)).toMatchObject({ panel: "basic", placement: false });
  });

  it("C3-PAC-019 C3-PAC-025 shows the selected field", () => {
    const harness = pacerModeRig();
    click(harness, "soft3");
    expect(display(harness)?.selected).toBe("intensity");
    click(harness, "soft5");
    expect(display(harness)?.selected).toBe("frequency");
    click(harness, "soft7");
    expect(display(harness)?.selected).toBeUndefined();
  });

  it("C3-PAC-010 C3-PAC-033 shows line 2 FIX or DEMAND and line 3 (OVERDRIVE) under DEMAND", () => {
    const harness = pacerModeRig();
    click(harness, "soft4");
    click(harness, "soft3");
    expect(display(harness)).toMatchObject({ mode: "fix", overdrive: false });
    giveHr(harness, 100);
    click(harness, "soft4");
    click(harness, "soft4");
    click(harness, "soft4");
    click(harness, "soft5");
    expect(display(harness)).toMatchObject({ mode: "demand", overdrive: true, frequency: 90 });
  });

  it("OQ-807 C3-MAN-004 the panel stays as it was at the Manual key for the 1.5 s of the switch, then the display goes", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1);
    click(harness, "soft7");
    click(harness, "manual");
    expect(display(harness)).toMatchObject({ panel: "basic", frequency: 75 });
    harness.clock.advanceBy(1499);
    expect(display(harness)).toBeDefined();
    harness.clock.advanceBy(1);
    expect(display(harness)).toBeUndefined();
  });
});

describe("the markers of the pacer", () => {
  it("C3-PAC-041 C3-PAC-042 C3-PAC-091 follow the pulses in pacer and in monitoring mode", () => {
    const harness = runningRig();
    harness.clock.advanceBy(1715);
    const at = harness.clock.now();
    expect(pacerMarkersOf(snapshotOf(harness), at)).toMatchObject({
      stim: "off",
      lozenge: true,
      pulseTimesMs: [at],
    });
    expect(pacerMarkersOf(snapshotOf(harness), at + 100).stim).toBe("on");
    click(harness, "monitor");
    expect(pacerMarkersOf(snapshotOf(harness), at + 100)).toMatchObject({
      stim: "on",
      pulseTimesMs: [at],
    });
  });

  it("C3-PAC-042 hides STIM and the lozenge while the pacer is inactive or the circuit is open", () => {
    const harness = pacerModeRig();
    const markers = pacerMarkersOf(snapshotOf(harness), harness.clock.now());
    expect(markers).toEqual({ stim: "hidden", lozenge: false, pulseTimesMs: [] });
    setIntensity(harness, 10);
    changePatient(harness, PADS_OFF);
    expect(pacerMarkersOf(snapshotOf(harness), harness.clock.now()).stim).toBe("hidden");
  });
});

describe("the pacer in the status", () => {
  it("C3-PAC-097 reports the inactive pacer with the start values while the device is on, and nothing while it is off", () => {
    const harness = pacerRig();
    expect(status(harness)).toEqual({
      on: false,
      rateBpm: 70,
      currentMa: 0,
      mode: "demand",
      overdrive: false,
      paused: false,
    });
    expect(MonitorC3StatusSchema.safeParse(statusOf(snapshotOf(harness))).success).toBe(true);
  });

  it("C3-PAC-097 C3-PAC-098 reports the set values, FIX as fix, DEMAND and OVERDRIVE as demand with overdrive", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    setIntensity(harness, 20);
    expect(status(harness)).toMatchObject({
      on: true,
      currentMa: 20,
      mode: "demand",
      overdrive: false,
    });
    click(harness, "soft4");
    click(harness, "soft5");
    expect(status(harness)).toMatchObject({ mode: "demand", overdrive: true, rateBpm: 90 });
    click(harness, "soft4");
    click(harness, "soft3");
    expect(status(harness)).toMatchObject({ mode: "fix", overdrive: false });
  });

  it("C3-PAC-099 reports a stopped pause for the pause, the circuit open and the ECG loss, without a pauseKind otherwise", () => {
    const harness = runningRig();
    expect(status(harness)).not.toHaveProperty("pauseKind");
    click(harness, "soft6");
    click(harness, "soft3");
    expect(status(harness)).toMatchObject({ on: true, paused: true, pauseKind: "stopped" });
    expect(MonitorC3StatusSchema.safeParse(statusOf(snapshotOf(harness))).success).toBe(true);
    const open = runningRig();
    changePatient(open, PADS_OFF);
    expect(status(open)).toMatchObject({ paused: true, pauseKind: "stopped" });
  });

  it("C3-PAC-097 the status has no pacer while the device is off", () => {
    const harness = startMachine({});
    expect(statusOf(snapshotOf(harness)).pacer).toBeUndefined();
    const on = runningRig();
    hold(on, "on", 8000);
    expect(statusOf(snapshotOf(on)).pacer).toBeUndefined();
  });
});
