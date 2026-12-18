import { describe, expect, it } from "vitest";

import { monitorD3AlsTrainingProfile, monitorD3FactoryProfile } from "@openresus/protocol";

import {
  CHARGE_PHASES,
  aedEnergyOf,
  countdownSecondsOf,
  isCategoryLocked,
  isPausable,
  isSeriesDone,
  showsMonitoring,
} from "./aed-model.js";
import { cprStep, nsaMonitorFixture } from "./aed-model.test-support.js";

import type { AedPhase } from "./aed-model.js";

const FACTORY = monitorD3FactoryProfile.aed;

/** Every state of the AED. */
const PHASES: readonly AedPhase[] = [
  "connectCable",
  "applyPads",
  "analyzing",
  "shockAdvised",
  "charging",
  "charged",
  "shockDelivered",
  "impedanceHigh",
  "noShock",
  "nsaMonitor",
  "cpr",
];

describe("MonitorD3 AED model", () => {
  it.each([
    [0, 200],
    [1, 300],
    [2, 360],
    [3, 360],
    [40, 360],
  ] as const)("D3-AED-060 the adult energy after %i shocks is %i J", (shocks, energy) => {
    expect(aedEnergyOf(FACTORY, "adult", shocks)).toBe(energy);
  });

  it.each([
    [0, 50],
    [1, 70],
    [2, 100],
    [5, 100],
  ] as const)("D3-AED-060 the paediatric energy after %i shocks is %i J", (shocks, energy) => {
    expect(aedEnergyOf(FACTORY, "pediatric", shocks)).toBe(energy);
  });

  it("D3-SET-401 D3-SET-405 the energies come from the setup group aed", () => {
    const aed = {
      ...monitorD3AlsTrainingProfile.aed,
      energyAdu1: 100 as const,
      energyPed2: 15 as const,
    };
    expect(aedEnergyOf(aed, "adult", 0)).toBe(100);
    expect(aedEnergyOf(aed, "pediatric", 1)).toBe(15);
  });

  it.each([
    [120_000, 119],
    [119_999, 119],
    [119_001, 119],
    [119_000, 118],
    [60_000, 59],
    [1001, 1],
    [1000, 0],
    [1, 0],
    [0, 0],
    [-50, 0],
    [180_000, 179],
  ] as const)(
    "D3-AED-078 the countdown with %i ms left shows %i seconds: whole seconds, the last one shows 0",
    (remaining, seconds) => {
      expect(countdownSecondsOf(remaining)).toBe(seconds);
    },
  );

  it("D3-AED-068 the first line of nsaMonitor starts with No Shock Advised and swaps every 2 s, at 1999 and 2000 ms", () => {
    const state = nsaMonitorFixture(10_000);
    expect(showsMonitoring(state, 10_000)).toBe(false);
    expect(showsMonitoring(state, 11_999)).toBe(false);
    expect(showsMonitoring(state, 12_000)).toBe(true);
    expect(showsMonitoring(state, 13_999)).toBe(true);
    expect(showsMonitoring(state, 14_000)).toBe(false);
    expect(showsMonitoring(state, 9000)).toBe(false);
  });

  it("D3-AED-063 the category is locked in shockAdvised, charging and charged only", () => {
    expect(PHASES.filter((phase) => isCategoryLocked(phase))).toEqual(CHARGE_PHASES);
    expect(isCategoryLocked(undefined)).toBe(false);
  });

  it("D3-AED-090 Pause for CPR is offered in the analysis, charge, shock and no-shock states only", () => {
    expect(PHASES.filter((phase) => isPausable(phase))).toEqual([
      "analyzing",
      "shockAdvised",
      "charging",
      "charged",
      "shockDelivered",
      "noShock",
      "nsaMonitor",
    ]);
  });

  it.each([
    [0, 1, false],
    [1, 1, true],
    [2, 3, false],
    [3, 3, true],
  ] as const)(
    "D3-AED-050 with %i shocks of a series of %i the series is done: %s",
    (series, length, done) => {
      expect(isSeriesDone({ ...cprStep(), series }, { ...FACTORY, shockSeries: length })).toBe(
        done,
      );
    },
  );
});
