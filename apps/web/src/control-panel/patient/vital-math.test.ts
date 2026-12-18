import { describe, expect, it } from "vitest";

import {
  ETCO2_KPA_BOUNDS,
  HR_BOUNDS,
  bloodPressureValid,
  clampToBounds,
  kpaToMmHg,
  mmHgToKpa,
  steppedDiastolic,
  steppedSystolic,
  steppedVital,
  vitalEntryValid,
} from "./vital-math.js";

describe("vital-math", () => {
  it("converts EtCO2 mmHg to kPa rounded to 0.1", () => {
    expect(mmHgToKpa(38)).toBe(5.1);
    expect(mmHgToKpa(0)).toBe(0);
    expect(mmHgToKpa(100)).toBe(13.3);
    expect(kpaToMmHg(5.1)).toBe(38);
  });

  it("clamps to bounds and disables a further step at the edge", () => {
    expect(clampToBounds(-1, HR_BOUNDS)).toBe(0);
    expect(clampToBounds(301, HR_BOUNDS)).toBe(300);
    expect(steppedVital(0, -1, HR_BOUNDS)).toBeUndefined();
    expect(steppedVital(300, 1, HR_BOUNDS)).toBeUndefined();
    expect(steppedVital(80, 1, HR_BOUNDS)).toBe(85);
    expect(steppedVital(5.1, 1, ETCO2_KPA_BOUNDS)).toBe(5.2);
  });

  it("keeps diastolic at or below systolic", () => {
    expect(steppedDiastolic(120, 120, 1)).toBeUndefined();
    expect(steppedSystolic(120, 120, -1)).toBeUndefined();
    expect(steppedDiastolic(80, 120, 1)).toBe(85);
    expect(steppedSystolic(120, 80, -1)).toBe(115);
    expect(bloodPressureValid(120, 80)).toBe(true);
    expect(bloodPressureValid(80, 120)).toBe(false);
    expect(vitalEntryValid(98, { min: 0, max: 100, step: 1 })).toBe(true);
    expect(vitalEntryValid(101, { min: 0, max: 100, step: 1 })).toBe(false);
  });
});
