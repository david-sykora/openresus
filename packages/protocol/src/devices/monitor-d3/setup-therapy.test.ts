import { describe, expect, it } from "vitest";

import {
  acceptsPatched,
  choice,
  expectSetting,
  numberChoice,
  range,
  stepped,
  toggle,
} from "./setup-profile.test-support.js";
import { D3_ENERGIES_J } from "./setup-values.js";

import type { Patch } from "./setup-profile.test-support.js";

const ADULT_ENERGIES = [100, 150, 170, 200, 300, 360] as const;
const PED_ENERGIES = [10, 15, 20, 30, 50, 70, 100] as const;
const DISARM_TIMES = [30, 60, 90, 120] as const;
const CPR_TIMES = [30, 60, 90, 120, 150, 180] as const;
const CPR_MODES = ["30:2", "15:2", "compressionOnly"] as const;

/** The patches that set the three adult AED energies. */
function adultSeries(first: number, second: number, third: number): readonly Patch[] {
  return [
    { path: "aed.energyAdu1", value: first },
    { path: "aed.energyAdu2", value: second },
    { path: "aed.energyAdu3", value: third },
  ];
}

/** The patches that set the three paediatric AED energies. */
function pedSeries(first: number, second: number, third: number): readonly Patch[] {
  return [
    { path: "aed.energyPed1", value: first },
    { path: "aed.energyPed2", value: second },
    { path: "aed.energyPed3", value: third },
  ];
}

describe("D3-SET-030, D3-SET-031 and D3-SET-450 to D3-SET-456 manual therapy", () => {
  it("D3-SET-030 manual.therapyAccess is direct, confirmed or password, factory direct", () => {
    choice("manual.therapyAccess", ["direct", "confirmed", "password"]);
  });

  it("D3-SET-031 manual.therapyPassword is four digits as text, factory 0000", () => {
    expectSetting(
      "manual.therapyPassword",
      ["0000", "0123", "9999"],
      ["", "000", "00000", "12a4", "-123", 1234, 0, null, undefined],
    );
  });

  it("D3-SET-450 manual.defaultEnergyAdu is 100, 150, 170, 200, 300 or 360 J, factory 200", () => {
    numberChoice("manual.defaultEnergyAdu", ADULT_ENERGIES, [0, 1, 10, 50, 99, 201, 361]);
  });

  it("D3-SET-451 manual.defaultEnergyPed is 10, 15, 20, 30, 50, 70 or 100 J, factory 50", () => {
    numberChoice("manual.defaultEnergyPed", PED_ENERGIES, [0, 1, 5, 25, 101, 150, 360]);
  });

  it("D3-SET-452 manual.autoDisarmS is 30, 60, 90 or 120 s, factory 60", () => {
    numberChoice("manual.autoDisarmS", DISARM_TIMES, [0, 15, 45, 150]);
  });

  it("D3-SET-453 manual.monitorPara is spo2, nibp, co2 or off, factory off", () => {
    choice("manual.monitorPara", ["spo2", "nibp", "co2", "off"]);
    expect(acceptsPatched({ path: "manual.monitorPara", value: "CO2" })).toBe(false);
    expect(acceptsPatched({ path: "manual.monitorPara", value: "SpO2" })).toBe(false);
  });

  it("D3-SET-454 manual.chargeToneVolume is high, med or low, factory med", () => {
    choice("manual.chargeToneVolume", ["high", "med", "low"]);
    expect(acceptsPatched({ path: "manual.chargeToneVolume", value: "medium" })).toBe(false);
  });

  it("D3-SET-455 manual.impedanceIndicator is a boolean, factory off", () => {
    toggle("manual.impedanceIndicator");
  });

  it("D3-SET-456 manual.maxEnergy is 360 J, the only value", () => {
    numberChoice("manual.maxEnergy", [], [0, 1, 200, 359, 361, "360"]);
  });

  it("D3-SET-490 manual.syncAfterShock is a boolean, factory off", () => {
    toggle("manual.syncAfterShock");
  });

  it("D3-SET-491 manual.remoteSync is a boolean, factory off", () => {
    toggle("manual.remoteSync");
  });
});

describe("D3-SET-400 to D3-SET-413 AED", () => {
  it("D3-SET-400 aed.shockSeries is 1, 2 or 3, factory 1", () => {
    numberChoice("aed.shockSeries", [1, 2, 3], [0, 4, 1.5, -1]);
  });

  it("D3-SET-401 aed.energyAdu1 is 100, 150, 170, 200, 300 or 360 J, factory 200", () => {
    expectSetting("aed.energyAdu1", [100, 150, 170], [0, 1, 50, 99, 201, 361, "200", null]);
    for (const first of ADULT_ENERGIES) {
      expect(acceptsPatched(...adultSeries(first, 360, 360)), `${String(first)} J`).toBe(true);
    }
  });

  it("D3-SET-402 aed.energyAdu2 is an energy of the list from energyAdu1 to 360 J, factory 300", () => {
    expectSetting("aed.energyAdu2", [200, 360], [0, 99, 150, 361, 120, "300", null]);
    for (const second of D3_ENERGIES_J) {
      expect(acceptsPatched(...adultSeries(100, second, 360)), `${String(second)} J`).toBe(
        second >= 100,
      );
    }
    expect(acceptsPatched(...adultSeries(200, 150, 360))).toBe(false);
    expect(acceptsPatched(...adultSeries(200, 200, 360))).toBe(true);
  });

  it("D3-SET-403 aed.energyAdu3 is an energy of the list from energyAdu2 to 360 J, factory 360", () => {
    expectSetting("aed.energyAdu3", [300], [0, 150, 361, 400, "360", null]);
    for (const third of D3_ENERGIES_J) {
      expect(acceptsPatched(...adultSeries(100, 100, third)), `${String(third)} J`).toBe(
        third >= 100,
      );
    }
    expect(acceptsPatched(...adultSeries(200, 300, 200))).toBe(false);
    expect(acceptsPatched(...adultSeries(200, 300, 300))).toBe(true);
  });

  it("D3-SET-404 aed.energyPed1 is 10, 15, 20, 30, 50, 70 or 100 J, factory 50", () => {
    expectSetting("aed.energyPed1", [10, 15, 20], [0, 1, 5, 25, 101, 150, "50", null]);
    for (const first of PED_ENERGIES) {
      expect(acceptsPatched(...pedSeries(first, 100, 100)), `${String(first)} J`).toBe(true);
    }
  });

  it("D3-SET-405 aed.energyPed2 is an energy of the list from energyPed1 to 100 J, factory 70", () => {
    expectSetting("aed.energyPed2", [50, 100], [0, 20, 101, 150, 360, 60, "70", null]);
    for (const second of D3_ENERGIES_J) {
      expect(acceptsPatched(...pedSeries(10, second, 100)), `${String(second)} J`).toBe(
        second >= 10 && second <= 100,
      );
    }
    expect(acceptsPatched(...pedSeries(50, 30, 100))).toBe(false);
  });

  it("D3-SET-406 aed.energyPed3 is an energy of the list from energyPed2 to 100 J, factory 100", () => {
    expectSetting("aed.energyPed3", [70], [0, 50, 101, 150, 360, "100", null]);
    for (const third of D3_ENERGIES_J) {
      expect(acceptsPatched(...pedSeries(10, 10, third)), `${String(third)} J`).toBe(
        third >= 10 && third <= 100,
      );
    }
    expect(acceptsPatched(...pedSeries(50, 70, 50))).toBe(false);
  });

  it("D3-SET-401 D3-SET-402 D3-SET-403 the adult energies and the paediatric energies are ordered separately", () => {
    expect(acceptsPatched(...adultSeries(360, 360, 360), ...pedSeries(10, 10, 10))).toBe(true);
    expect(acceptsPatched(...adultSeries(100, 100, 100), ...pedSeries(100, 100, 100))).toBe(true);
    expect(acceptsPatched(...adultSeries(300, 200, 360))).toBe(false);
    expect(acceptsPatched(...pedSeries(70, 50, 100))).toBe(false);
  });

  it("D3-SET-407 aed.autoDisarmS is 30, 60, 90 or 120 s, factory 30", () => {
    numberChoice("aed.autoDisarmS", DISARM_TIMES, [0, 15, 45, 150]);
  });

  it("D3-SET-408 aed.cprTimeS is 30 to 180 s in steps of 30, factory 120", () => {
    numberChoice("aed.cprTimeS", CPR_TIMES, [0, 15, 45, 181, 210]);
  });

  it("D3-SET-409 aed.nsaAction is monitor or cpr, factory cpr", () => {
    choice("aed.nsaAction", ["monitor", "cpr"]);
  });

  it("D3-SET-410 aed.voicePrompts is a boolean, factory on", () => {
    toggle("aed.voicePrompts");
  });

  it("D3-SET-411 aed.voiceVolume is high, med or low, factory high", () => {
    choice("aed.voiceVolume", ["high", "med", "low"]);
  });

  it("D3-SET-412 aed.voicePromptIntervalS is off or 30 to 180 s in steps of 30, factory 30", () => {
    expectSetting(
      "aed.voicePromptIntervalS",
      ["off", ...CPR_TIMES],
      [0, 15, 45, 181, "Off", "30", null, undefined],
    );
  });

  it("D3-SET-413 aed.initialCprTimeS is off or 30 to 180 s in steps of 30, factory off", () => {
    expectSetting(
      "aed.initialCprTimeS",
      ["off", ...CPR_TIMES],
      [0, 15, 45, 181, "Off", "30", null, undefined],
    );
  });
});

describe("D3-SET-500 to D3-SET-504 pacer and D3-SET-457 to D3-SET-459 CPR", () => {
  it("D3-SET-500 pacer.rate is 30 to 210 ppm in steps of 5, factory 70", () => {
    stepped("pacer.rate", 30, 210, 5);
  });

  it("D3-SET-501 pacer.output is 0 to 200 mA in whole mA, factory 30", () => {
    range("pacer.output", 0, 200);
  });

  it("D3-SET-502 pacer.outputStep is 1, 2 or 5 mA, factory 5", () => {
    numberChoice("pacer.outputStep", [1, 2, 5], [0, 3, 4, 10]);
  });

  it("D3-SET-503 pacer.defaultMode is demand or fixed, factory demand", () => {
    choice("pacer.defaultMode", ["demand", "fixed"]);
    expect(acceptsPatched({ path: "pacer.defaultMode", value: "nonDemand" })).toBe(false);
  });

  it("D3-SET-504 pacer.pulseWidth is 20 or 40 ms, factory 20", () => {
    numberChoice("pacer.pulseWidth", [20, 40], [0, 10, 30, 60]);
  });

  it("D3-SET-457 cpr.metronome is a boolean, factory on", () => {
    toggle("cpr.metronome");
  });

  it("D3-SET-458 cpr.modeAdu is 30:2, 15:2 or compressionOnly, factory 30:2", () => {
    choice("cpr.modeAdu", CPR_MODES);
    expect(acceptsPatched({ path: "cpr.modeAdu", value: "Compression only" })).toBe(false);
  });

  it("D3-SET-459 cpr.modePed is 30:2, 15:2 or compressionOnly, factory 15:2", () => {
    choice("cpr.modePed", CPR_MODES);
    expect(acceptsPatched({ path: "cpr.modePed", value: "continuous" })).toBe(false);
  });
});
