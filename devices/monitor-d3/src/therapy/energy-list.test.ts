import { describe, expect, it } from "vitest";

import { MANUAL_ENERGIES_J, canStepEnergy, steppedEnergy } from "./energy-list.js";

describe("MonitorD3 energy list", () => {
  it("D3-MAN-016 the list is 1 to 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300 and 360 J and the maximum is 360 J", () => {
    expect(MANUAL_ENERGIES_J).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360,
    ]);
    expect(MANUAL_ENERGIES_J.at(0)).toBe(1);
    expect(MANUAL_ENERGIES_J.at(-1)).toBe(360);
  });

  it("D3-MAN-017 energyUp selects the next higher energy and energyDown the next lower one, through the whole list", () => {
    MANUAL_ENERGIES_J.slice(0, -1).forEach((energy, index) => {
      expect(steppedEnergy(energy, 1)).toBe(MANUAL_ENERGIES_J[index + 1]);
      expect(steppedEnergy(MANUAL_ENERGIES_J[index + 1] ?? 1, -1)).toBe(energy);
    });
  });

  it("D3-MAN-018 at 360 J energyUp and at 1 J energyDown change nothing and do not wrap", () => {
    expect(steppedEnergy(360, 1)).toBe(360);
    expect(steppedEnergy(1, -1)).toBe(1);
    expect(canStepEnergy(360, 1)).toBe(false);
    expect(canStepEnergy(1, -1)).toBe(false);
    expect(canStepEnergy(360, -1)).toBe(true);
    expect(canStepEnergy(1, 1)).toBe(true);
  });
});
