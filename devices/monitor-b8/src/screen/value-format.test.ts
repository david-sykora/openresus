import { describe, expect, it } from "vitest";

import { NO_VALUE_TEXT, limitDisplay, numberText, valueText } from "./value-format.js";

import type { ValueFormat } from "./value-format.js";

const WHOLE: ValueFormat = { decimals: 0, min: 0, max: 300 };
const TEMPERATURE: ValueFormat = { decimals: 1, min: 0, max: 50 };

describe("MonitorB8 value formatter", () => {
  it("B8-SCR-095 no value shows three dashes", () => {
    expect(NO_VALUE_TEXT).toBe("---");
    expect(valueText(undefined, WHOLE)).toBe("---");
    expect(valueText(Number.NaN, WHOLE)).toBe("---");
    expect(valueText(Number.POSITIVE_INFINITY, WHOLE)).toBe("---");
  });

  it("B8-SCR-115 values are rounded half up to whole numbers: 59.49 gives 59, 59.5 gives 60, 60.5 gives 61", () => {
    expect(numberText(59.49, 0)).toBe("59");
    expect(numberText(59.5, 0)).toBe("60");
    expect(numberText(60.5, 0)).toBe("61");
    expect(numberText(0.4999, 0)).toBe("0");
    expect(numberText(0.5, 0)).toBe("1");
  });

  it("B8-SCR-115 the temperature has one decimal that is always shown: .049 rounds down, .05 rounds up, 37 reads 37.0", () => {
    expect(numberText(36.049, 1)).toBe("36.0");
    expect(numberText(36.05, 1)).toBe("36.1");
    expect(numberText(36.04999, 1)).toBe("36.0");
    expect(numberText(37, 1)).toBe("37.0");
    expect(numberText(0.05, 1)).toBe("0.1");
    expect(numberText(21.8, 1)).toBe("21.8");
  });

  it("B8-SCR-115 no leading zero, no plus sign and no minus sign on a zero", () => {
    expect(numberText(7, 0)).toBe("7");
    expect(numberText(-0.04, 1)).toBe("0.0");
    expect(numberText(-0.4, 0)).toBe("0");
    expect(numberText(0, 1)).toBe("0.0");
    expect(numberText(5, 0).startsWith("+")).toBe(false);
  });

  it("B8-SCR-115 a value in exponent notation is rounded all the same", () => {
    expect(numberText(1e-7, 1)).toBe("0.0");
    expect(numberText(1.5e21, 0)).toBe("1.5e+21");
  });

  it("B8-SCR-116 the decimal separator is a point whatever the language of the runtime", () => {
    expect(numberText(36.6, 1)).toBe("36.6");
    expect(numberText(36.6, 1)).not.toContain(",");
  });

  it("B8-SCR-117 a value outside the display range shows dashes; the ends of the range are inside it", () => {
    expect(valueText(0, WHOLE)).toBe("0");
    expect(valueText(300, WHOLE)).toBe("300");
    expect(valueText(-1, WHOLE)).toBe("---");
    expect(valueText(301, WHOLE)).toBe("---");
    expect(valueText(300.4, { ...WHOLE, max: 300.4 })).toBe("300");
    expect(valueText(50, TEMPERATURE)).toBe("50.0");
    expect(valueText(50.1, TEMPERATURE)).toBe("---");
  });

  it("B8-SCR-118 B8-SCR-039 a limit has the resolution of its value and a limit that is off reads OFF", () => {
    expect(limitDisplay(150, 0)).toEqual({ kind: "value", text: "150" });
    expect(limitDisplay(39, 1)).toEqual({ kind: "value", text: "39.0" });
    expect(limitDisplay(34, 1)).toEqual({ kind: "value", text: "34.0" });
    expect(limitDisplay(38.5, 1)).toEqual({ kind: "value", text: "38.5" });
    expect(limitDisplay("off", 0)).toEqual({ kind: "off" });
    expect(limitDisplay("off", 1)).toEqual({ kind: "off" });
  });
});
