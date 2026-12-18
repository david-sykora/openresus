import { describe, expect, it } from "vitest";

import {
  batteryFromLevel,
  batteryOf,
  bothBelowReplace,
  chargeStatus,
  drainWells,
  failureKey,
  fallbackWell,
  hasUsableCapacity,
  levelStatus,
  selectInUse,
  withBattery,
} from "./battery.js";

import type { Wells } from "./battery.js";

function charged(percent: number): Wells["well1"] {
  return { kind: "charged", chargePercent: percent };
}

function wells(first: Wells["well1"], second: Wells["well2"]): Wells {
  return { well1: first, well2: second };
}

const ABSENT: Wells["well1"] = { kind: "absent" };
const UNRECOGNISED: Wells["well1"] = { kind: "unrecognised" };
const FAULTY: Wells["well1"] = { kind: "faulty" };

describe("battery model", () => {
  it("L15-PWR-020 PW01 turns the level set by the instructor into the content of a well", () => {
    expect(batteryFromLevel(50)).toEqual(charged(50));
    expect(batteryFromLevel(-5)).toEqual(charged(0));
    expect(batteryFromLevel(250)).toEqual(charged(100));
    expect(batteryFromLevel(Number.NaN)).toEqual(charged(0));
    expect(batteryFromLevel("unrecognised")).toEqual(UNRECOGNISED);
    expect(batteryFromLevel("faulty")).toEqual(FAULTY);
    expect(batteryFromLevel("absent")).toEqual(ABSENT);
  });

  it("L15-PWR-020 PW01 reads and replaces one well", () => {
    const start = wells(charged(10), charged(20));
    expect(batteryOf(start, 1)).toEqual(charged(10));
    expect(batteryOf(start, 2)).toEqual(charged(20));
    expect(withBattery(start, 1, ABSENT)).toEqual(wells(ABSENT, charged(20)));
    expect(withBattery(start, 2, ABSENT)).toEqual(wells(charged(10), ABSENT));
  });

  it("L15-PWR-020 PW01 uses the lower-charged battery first", () => {
    expect(selectInUse(wells(charged(80), charged(20)))).toBe(2);
    expect(selectInUse(wells(charged(20), charged(80)))).toBe(1);
    expect(selectInUse(wells(charged(50), charged(50)))).toBe(1);
  });

  it("L15-PWR-020 OQ-219 PW01 chooses a battery below 5 % when it is the lower one and still holds charge", () => {
    expect(selectInUse(wells(charged(4), charged(80)))).toBe(1);
    expect(selectInUse(wells(charged(0), charged(3)))).toBe(2);
  });

  it("L15-PWR-020 OQ-219 PW01 uses the only usable battery and none when no battery can power the device", () => {
    expect(selectInUse(wells(ABSENT, charged(30)))).toBe(2);
    expect(selectInUse(wells(FAULTY, charged(30)))).toBe(2);
    expect(selectInUse(wells(charged(0), ABSENT))).toBeUndefined();
    expect(selectInUse(wells(FAULTY, ABSENT))).toBeUndefined();
  });

  it("L15-PWR-025 OQ-219 PW01 uses an unrecognised battery after a recognised one", () => {
    expect(selectInUse(wells(UNRECOGNISED, charged(90)))).toBe(2);
    expect(selectInUse(wells(UNRECOGNISED, ABSENT))).toBe(1);
    expect(selectInUse(wells(UNRECOGNISED, charged(2)))).toBe(2);
  });

  it("L15-PWR-020 PW04 switches to the other battery when the one in use is below 5 % and the other has adequate charge", () => {
    expect(fallbackWell(wells(charged(4.99), charged(80)), 1)).toBe(2);
    expect(fallbackWell(wells(charged(5), charged(80)), 1)).toBeUndefined();
    expect(fallbackWell(wells(charged(80), charged(4)), 2)).toBe(1);
    expect(fallbackWell(wells(charged(4), UNRECOGNISED), 1)).toBe(2);
  });

  it("L15-PWR-020 PW04 does not switch to a battery that is below 5 % or not usable", () => {
    expect(fallbackWell(wells(charged(4), charged(3)), 1)).toBeUndefined();
    expect(fallbackWell(wells(charged(4), ABSENT), 1)).toBeUndefined();
    expect(fallbackWell(wells(charged(4), FAULTY), 1)).toBeUndefined();
    expect(fallbackWell(wells(charged(4), charged(80)), undefined)).toBeUndefined();
  });

  it("L15-PWR-020 PW04 switches from a battery that can no longer power the device to any usable one", () => {
    expect(fallbackWell(wells(charged(0), charged(3)), 1)).toBe(2);
    expect(fallbackWell(wells(charged(0), ABSENT), 1)).toBeUndefined();
  });

  it("L15-PWR-022 PW12 tells whether any battery can still power the device", () => {
    expect(hasUsableCapacity(wells(charged(0.5), ABSENT))).toBe(true);
    expect(hasUsableCapacity(wells(UNRECOGNISED, ABSENT))).toBe(true);
    expect(hasUsableCapacity(wells(charged(0), FAULTY))).toBe(false);
    expect(hasUsableCapacity(wells(ABSENT, ABSENT))).toBe(false);
  });

  it("L15-PWR-021 PW03 tells when both batteries are below the replace level", () => {
    expect(bothBelowReplace(wells(charged(4), charged(3)))).toBe(true);
    expect(bothBelowReplace(wells(charged(4), charged(5)))).toBe(false);
    expect(bothBelowReplace(wells(charged(4), ABSENT))).toBe(true);
    expect(bothBelowReplace(wells(ABSENT, ABSENT))).toBe(false);
    expect(bothBelowReplace(wells(charged(4), UNRECOGNISED))).toBe(false);
  });

  it("L15-PWR-021 PW02 PW03 PW05 classifies the level of the battery in use at the boundaries", () => {
    const level = (percent: number): string =>
      levelStatus(wells(charged(percent), ABSENT), false, 1).kind;
    expect(level(100)).toBe("ok");
    expect(level(15.01)).toBe("ok");
    expect(level(15)).toBe("low");
    expect(level(5)).toBe("low");
    expect(level(4.99)).toBe("veryLow");
    expect(level(0.01)).toBe("veryLow");
  });

  it("L15-PWR-021 PW02 names the well of the battery in use", () => {
    expect(levelStatus(wells(charged(10), charged(90)), false, 1)).toEqual({
      kind: "low",
      well: 1,
    });
    expect(levelStatus(wells(charged(90), charged(10)), false, 2)).toEqual({
      kind: "low",
      well: 2,
    });
  });

  it("L15-PWR-023 L15-PWR-025 PW07 PW09 raises no low-battery level on auxiliary power or with an unrecognised battery", () => {
    expect(levelStatus(wells(charged(3), ABSENT), true, 1).kind).toBe("ok");
    expect(levelStatus(wells(UNRECOGNISED, ABSENT), false, 1).kind).toBe("ok");
    expect(levelStatus(wells(ABSENT, ABSENT), false, undefined)).toEqual({
      kind: "ok",
      well: undefined,
    });
  });

  it("L15-PWR-023 PW11 classifies the charge on auxiliary power", () => {
    expect(chargeStatus(wells(charged(60), charged(100)), true).kind).toBe("charging");
    expect(chargeStatus(wells(charged(100), ABSENT), true).kind).toBe("full");
    expect(chargeStatus(wells(charged(100), charged(100)), true).kind).toBe("full");
    expect(chargeStatus(wells(ABSENT, ABSENT), true).kind).toBe("none");
    expect(chargeStatus(wells(charged(60), charged(60)), false).kind).toBe("none");
  });

  it("L15-PWR-025 PW10 OQ-220 treats a faulty battery as a charging failure and an unrecognised one as not chargeable", () => {
    expect(chargeStatus(wells(FAULTY, charged(50)), true)).toEqual({
      kind: "failed",
      failedWells: [1],
    });
    expect(chargeStatus(wells(FAULTY, FAULTY), true).failedWells).toEqual([1, 2]);
    expect(chargeStatus(wells(UNRECOGNISED, ABSENT), true).kind).toBe("none");
    expect(chargeStatus(wells(UNRECOGNISED, charged(100)), true).kind).toBe("full");
  });

  it("L15-PWR-025 PW10 names the failure for the message", () => {
    expect(failureKey([1])).toBe("1");
    expect(failureKey([2])).toBe("2");
    expect(failureKey([1, 2])).toBe("both");
  });

  it("L15-PWR-024 PW06 drains only the battery in use, in proportion to the elapsed time", () => {
    const start = wells(charged(80), charged(20));
    expect(drainWells(start, 2, 6, 10_000)).toEqual(wells(charged(80), charged(19)));
    expect(drainWells(start, 2, 6, 60_000)).toEqual(wells(charged(80), charged(14)));
    expect(drainWells(start, 2, 0, 60_000)).toBe(start);
    expect(drainWells(start, 2, 6, 0)).toEqual(start);
  });

  it("L15-PWR-024 PW06 does not drain below 0 % and leaves other wells alone", () => {
    expect(drainWells(wells(charged(0.5), ABSENT), 1, 6, 60_000)).toEqual(
      wells(charged(0), ABSENT),
    );
    expect(drainWells(wells(UNRECOGNISED, ABSENT), 1, 6, 60_000)).toEqual(
      wells(UNRECOGNISED, ABSENT),
    );
    expect(drainWells(wells(ABSENT, ABSENT), undefined, 6, 60_000)).toEqual(wells(ABSENT, ABSENT));
  });
});
