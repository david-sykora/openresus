import { describe, expect, it } from "vitest";

import { flashHideOf } from "./block-flash.js";
import { NO_FLASH_HIDE } from "./block-model.js";

import type { FlashingNumeric } from "../alarm/alarm-flash.js";

const item = (
  target: FlashingNumeric["target"],
  side?: FlashingNumeric["side"],
): FlashingNumeric => ({ target, side, sinceMs: 0 });

describe("MonitorD3 flashing numerics: what a block hides in the not drawn phase", () => {
  it("D3-ALM-105 D3-ALM-106 each block hides its own numeric and the violated limit: ECG the HR, PR the PR, SpO2 the SpO2, CO2 the EtCO2, NIBP the systolic part", () => {
    expect(flashHideOf("ecgBlock", [item("hr", "high")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      value: true,
      high: true,
    });
    expect(flashHideOf("prBlock", [item("pr", "low")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      value: true,
      low: true,
    });
    expect(flashHideOf("spo2Block", [item("spo2", "low")], 500)).toMatchObject({
      value: true,
      low: true,
    });
    expect(flashHideOf("co2Block", [item("etco2", "high")], 500)).toMatchObject({
      value: true,
      high: true,
    });
    expect(flashHideOf("nibpBlock", [item("nibpSys", "high")], 500)).toMatchObject({
      sys: true,
      high: true,
    });
  });

  it("D3-ALM-106 the other numerics of the blocks: awRR and FiCO2 of the CO2 block, the mean and the diastolic part of the NIBP block (their limits are not drawn)", () => {
    expect(flashHideOf("co2Block", [item("awrr", "high")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      awrr: true,
    });
    expect(flashHideOf("co2Block", [item("fico2", "high")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      fi: true,
    });
    expect(flashHideOf("nibpBlock", [item("nibpMean", "low")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      mean: true,
    });
    expect(flashHideOf("nibpBlock", [item("nibpDia", "high")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      dia: true,
    });
  });

  it("D3-ALM-107 SpO2 Desat hides the SpO2 numeric without a limit, and a numeric of another block hides nothing here", () => {
    expect(flashHideOf("spo2Block", [item("spo2")], 500)).toEqual({
      ...NO_FLASH_HIDE,
      value: true,
    });
    expect(flashHideOf("ecgBlock", [item("spo2", "low")], 500)).toEqual(NO_FLASH_HIDE);
    expect(flashHideOf("co2Block", [item("hr", "low")], 500)).toEqual(NO_FLASH_HIDE);
  });

  it("D3-ALM-105 in the drawn phase nothing is hidden: 0, 499 and 1000 ms", () => {
    for (const ms of [0, 499, 1000, 1499]) {
      expect(flashHideOf("ecgBlock", [item("hr", "high")], ms), String(ms)).toEqual(NO_FLASH_HIDE);
    }
  });
});
