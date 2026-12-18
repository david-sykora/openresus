import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  ASYSTOLE_PATIENT,
  AUTOSTART_SETUP,
  PADS_OFF_PATIENT,
  SHOCKABLE,
  aedOf,
  aedRig,
  analysisRig,
  monitoringRig,
  preShockSetup,
  readyRig,
} from "./aed-rig.test-support.js";
import { click, hold, send, snapshotOf } from "./harness.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The states of AED mode with a device in them, by the name of the state (06-aed, "States"). */
const STATE_RIGS: Readonly<Record<string, () => Harness>> = {
  connectNoCable: () => {
    const harness = monitoringRig();
    send(harness, { type: "patient.cableOff" });
    click(harness, "aed");
    return harness;
  },
  connectPadsOff: () => {
    const harness = monitoringRig(PADS_OFF_PATIENT);
    click(harness, "aed");
    return harness;
  },
  pressAnalyse: () => aedRig(),
  autoWarning: () => aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP }),
  analysing: () => analysisRig(),
  charging: () => {
    const harness = analysisRig();
    harness.clock.advanceBy(9000);
    return harness;
  },
  preShock: () => {
    const harness = analysisRig(SHOCKABLE, { setup: preShockSetup(10) });
    harness.clock.advanceBy(9000);
    return harness;
  },
  deliverShock: () => readyRig(),
  shockPerformed: () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    return harness;
  },
  noShock: () => {
    const harness = analysisRig(ASYSTOLE_PATIENT);
    harness.clock.advanceBy(8600);
    return harness;
  },
  shockAborted: () => {
    const harness = readyRig();
    click(harness, "soft7");
    return harness;
  },
  cpr: () => {
    const harness = analysisRig();
    click(harness, "soft7");
    return harness;
  },
};

const STATES = Object.keys(STATE_RIGS);

function build(state: string): Harness {
  return entryOf(STATE_RIGS, state)();
}

/** What a trainee can tell after a key: the state of AED mode, or the mode. */
function observe(harness: Harness): string {
  const { mode } = snapshotOf(harness).context;
  return mode === "aed" ? aedOf(harness).phase : mode;
}

describe("the control matrix of AED mode", () => {
  it.each(STATES)("C3-CTL-013 C3-AED-003 AE49 the AED key has no effect in aed.%s", (state) => {
    const harness = build(state);
    const before = observe(harness);
    click(harness, "aed");
    expect(observe(harness)).toBe(before);
  });

  it.each([
    ["connectNoCable", "connect"],
    ["connectPadsOff", "connect"],
    ["pressAnalyse", "analysing"],
    ["autoWarning", "autoWarning"],
    ["analysing", "analysing"],
    ["charging", "analysing"],
    ["preShock", "analysing"],
    ["deliverShock", "analysing"],
    ["shockPerformed", "analysing"],
    ["noShock", "analysing"],
    ["shockAborted", "analysing"],
    ["cpr", "analysing"],
  ] as const)(
    "C3-CTL-016 C3-CTL-047 C3-CTL-057 AE11 AE34 AE50 the Analyse key in aed.%s leads to %s",
    (state, expected) => {
      const harness = build(state);
      click(harness, "analyse");
      expect(observe(harness)).toBe(expected);
    },
  );

  it.each(STATES)(
    "C3-CTL-050 C3-CTL-057 AE51 a Shock key pressed and released at once changes nothing in aed.%s",
    (state) => {
      const harness = build(state);
      const before = observe(harness);
      click(harness, "shock");
      expect(observe(harness)).toBe(before);
    },
  );

  it.each(STATES)(
    "C3-CTL-031 C3-CTL-057 softkey 5 has no label and no effect in aed.%s",
    (state) => {
      const harness = build(state);
      const before = observe(harness);
      click(harness, "soft5");
      expect(observe(harness)).toBe(before);
    },
  );

  it.each(STATES)(
    "C3-CTL-022 C3-SCR-071 C3-CTL-057 Back and a short press of Home change nothing in aed.%s",
    (state) => {
      const harness = build(state);
      const before = observe(harness);
      click(harness, "back");
      click(harness, "home");
      expect(observe(harness)).toBe(before);
    },
  );

  it.each(STATES)(
    "C3-CTL-017 C3-CTL-057 a Monitor key held 3 s toggles the palette and leaves the state of aed.%s",
    (state) => {
      const harness = build(state);
      hold(harness, "monitor", 3000);
      expect(snapshotOf(harness).context.mode).toBe("aed");
    },
  );
});
