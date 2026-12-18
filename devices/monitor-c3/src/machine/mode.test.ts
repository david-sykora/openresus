import { describe, expect, it } from "vitest";

import type { MonitorC3Mode } from "@openresus/protocol";

import {
  click,
  enterManual,
  hold,
  inState,
  powerOn,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { pacerOf, runningRig } from "./pacer-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function started(): Harness {
  const harness = startMachine();
  powerOn(harness);
  return harness;
}

function mode(harness: Harness): MonitorC3Mode {
  return snapshotOf(harness).context.mode;
}

/** Brings the device into `target` with the keys of the mode, from monitoring mode. */
function into(harness: Harness, target: MonitorC3Mode): void {
  switch (target) {
    case "monitoring":
      click(harness, "monitor");
      return;
    case "aed":
      click(harness, "aed");
      return;
    case "manual":
      enterManual(harness);
      return;
    case "pacer":
      click(harness, "pacer");
      return;
  }
}

describe("selecting a mode", () => {
  it.each([
    ["monitoring", "aed", "aed"],
    ["manual", "aed", "aed"],
    ["pacer", "aed", "aed"],
    ["monitoring", "analyse", "aed"],
    ["manual", "analyse", "aed"],
    ["pacer", "analyse", "aed"],
  ] as const)(
    "C3-CTL-016 C3-CTL-047 OM05 from %s mode the %s key selects %s mode and does not start an analysis",
    (from, key, to) => {
      const harness = started();
      into(harness, from);
      click(harness, key);
      expect(mode(harness)).toBe(to);
    },
  );

  it.each([
    ["monitoring", "manual"],
    ["aed", "manual"],
    ["pacer", "manual"],
    ["monitoring", "charge"],
    ["aed", "charge"],
    ["pacer", "charge"],
  ] as const)(
    "C3-CTL-048 C3-CTL-049 OM06 from %s mode the %s key selects manual mode and does not charge",
    (from, key) => {
      const harness = started();
      into(harness, from);
      click(harness, key);
      expect(mode(harness)).toBe("manual");
      expect(harness.actions).toHaveLength(1);
    },
  );

  it.each(["monitoring", "aed", "manual"] as const)(
    "C3-CTL-019 OM07 the Pacer key selects pacer mode from %s mode, with no access code",
    (from) => {
      const harness = started();
      into(harness, from);
      click(harness, "pacer");
      expect(mode(harness)).toBe("pacer");
    },
  );

  it("C3-CTL-017 OM08 a short press of Monitor selects monitoring mode from AED and manual mode", () => {
    for (const from of ["aed", "manual"] as const) {
      const harness = started();
      into(harness, from);
      click(harness, "monitor");
      expect(mode(harness)).toBe("monitoring");
    }
  });

  it("C3-CTL-017 C3-CTL-019 OM09 the Pacer key and a short press of Monitor leave pacer mode for monitoring mode", () => {
    for (const key of ["pacer", "monitor"] as const) {
      const harness = started();
      click(harness, "pacer");
      click(harness, key);
      expect(mode(harness)).toBe("monitoring");
    }
  });

  it("C3-CTL-017 a Monitor key held 3 s is no mode change: the release after the hold does nothing", () => {
    const harness = started();
    click(harness, "aed");
    hold(harness, "monitor", 3000);
    expect(mode(harness)).toBe("aed");
  });

  it("C3-CTL-032 a key without a function in the mode changes nothing: AED in AED mode, Manual in manual mode, Monitor in monitoring mode", () => {
    const harness = started();
    click(harness, "monitor");
    expect(mode(harness)).toBe("monitoring");
    click(harness, "aed");
    click(harness, "aed");
    click(harness, "analyse");
    expect(mode(harness)).toBe("aed");
    click(harness, "manual");
    click(harness, "manual");
    click(harness, "charge");
    expect(mode(harness)).toBe("manual");
    expect(harness.actions).toHaveLength(1);
  });

  it("OM10 C3-MAN-004 ignores the AED, Analyse, Pacer and Monitor keys while the manual panel switches in", () => {
    const harness = started();
    click(harness, "manual");
    expect(mode(harness)).toBe("manual");
    expect(snapshotOf(harness).context.therapy.phase).toBe("entering");
    for (const key of ["aed", "analyse", "pacer", "monitor"] as const) {
      click(harness, key);
    }
    expect(mode(harness)).toBe("manual");
    harness.clock.advanceBy(1500);
    expect(snapshotOf(harness).context.therapy.phase).toBe("idle");
    click(harness, "aed");
    expect(mode(harness)).toBe("aed");
  });

  it("OM05 OM06 PA36 while the pacer is active the mode keys do not change the mode: the pacer prompt Switch off pacer? comes first", () => {
    const harness = runningRig();
    click(harness, "monitor");
    for (const key of ["aed", "manual", "charge", "analyse"] as const) {
      click(harness, key);
      expect(pacerOf(harness).prompt?.kind).toBe("defib");
      click(harness, "soft7");
      expect(mode(harness)).toBe("monitoring");
    }
  });

  it("C3-PWR-020 OM14 starts every switch-on in the mode of its key, whatever the previous mission ended in", () => {
    const harness = started();
    click(harness, "pacer");
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    powerOn(harness);
    expect(inState(harness, { on: { mode: "monitoring" } })).toBe(true);
  });

  it("OM01 reports the mode in the context and the mode.enter event once per mode entry", () => {
    const harness = started();
    harness.events.length = 0;
    click(harness, "aed");
    expect(harness.events.filter((type) => type === "mode.enterAed")).toHaveLength(1);
    expect(harness.events.filter((type) => type === "mode.leftAed")).toHaveLength(0);
    click(harness, "monitor");
    expect(harness.events).toContain("mode.leftAed");
  });
});
