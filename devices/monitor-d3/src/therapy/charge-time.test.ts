import { describe, expect, it } from "vitest";

import { chargeTimeMs } from "./charge-time.js";
import { MANUAL_ENERGIES_J } from "./energy-list.js";

/** The table of 07 "Charge time per energy" in ms, for every energy of the list. */
const TABLE: ReadonlyMap<number, number> = new Map(
  Object.entries({
    1: 200,
    2: 200,
    3: 200,
    4: 200,
    5: 200,
    6: 200,
    7: 200,
    8: 200,
    9: 200,
    10: 200,
    15: 200,
    20: 250,
    30: 370,
    50: 620,
    70: 870,
    100: 1240,
    150: 2070,
    170: 2400,
    200: 2900,
    300: 4340,
    360: 5200,
  }).map(([energy, ms]) => [Number(energy), ms]),
);

describe("MonitorD3 charge time", () => {
  it.each(MANUAL_ENERGIES_J)(
    "D3-MAN-029 the charge time of %i J follows the table of 07",
    (energy) => {
      expect(chargeTimeMs(energy)).toBe(TABLE.get(energy));
    },
  );

  it("D3-MAN-029 the table is 5.20 s at 360 J, 2.90 s at 200 J and 1.24 s at 100 J", () => {
    expect([chargeTimeMs(360), chargeTimeMs(200), chargeTimeMs(100)]).toEqual([5200, 2900, 1240]);
  });

  it("D3-MAN-029 below 100 J the time is proportional (12.4 ms per J) with a floor of 0.20 s", () => {
    expect(chargeTimeMs(15)).toBe(200);
    expect(chargeTimeMs(20)).toBe(250);
    expect(chargeTimeMs(70)).toBe(870);
    expect(chargeTimeMs(1)).toBe(200);
  });

  it("D3-MAN-029 the time rises with the energy and never falls", () => {
    const times = MANUAL_ENERGIES_J.map(chargeTimeMs);
    times.slice(1).forEach((time, index) => {
      expect(time).toBeGreaterThanOrEqual(times.at(index) ?? 0);
    });
  });
});
