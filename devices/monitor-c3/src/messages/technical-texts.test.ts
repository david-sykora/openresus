import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { entryOf } from "../lookup.js";
import { LINE_KEYS, PRIORITY_MARKS, TECHNICAL_KEYS, TECHNICAL_TEXTS } from "./message-keys.js";
import {
  EMPTY_MESSAGES,
  addTechnical,
  removeTechnical,
  selectTechnicalText,
} from "./message-model.js";

import type { TechnicalKey } from "./message-keys.js";
import type { MessageState } from "./message-model.js";

function withTexts(keys: readonly (readonly [TechnicalKey, number])[]): MessageState {
  return keys.reduce<MessageState>(
    (state, [key, instance]) => addTechnical(state, key, instance, {}),
    EMPTY_MESSAGES,
  );
}

describe("technical texts of the status/alarm line", () => {
  it("C3-ALM-005 shows the highest priority with its marks and the count of all active texts", () => {
    const state = withTexts([
      ["oxiCalibrating", 0],
      ["nibpWeakSignal", 0],
      ["co2SensorLoose", 0],
      ["batteryLow", 2],
    ]);
    const shown = selectTechnicalText(state);
    expect(shown?.entry.key).toBe("batteryLow");
    expect(shown?.priority).toBe("high");
    expect(shown?.marks).toBe("!!!");
    expect(shown?.count).toBe(4);
  });

  it("C3-ALM-005 gives the marks !!!, !! and ! to high, medium and low texts", () => {
    expect(PRIORITY_MARKS).toEqual({ high: "!!!", medium: "!!", low: "!" });
    expect(selectTechnicalText(withTexts([["nibpNoSignal", 0]]))?.marks).toBe("!!");
    expect(selectTechnicalText(withTexts([["oxiCalibrating", 0]]))?.marks).toBe("!");
  });

  it.each([
    {
      name: "the newest among equal priorities",
      texts: [
        ["co2SensorLoose", 0],
        ["batteryLow", 1],
        ["noBatteryInserted", 3],
      ],
      shown: "noBatteryInserted",
    },
    {
      name: "a medium text over a low one added later",
      texts: [
        ["nibpNoSignal", 0],
        ["oxiCalibrating", 0],
      ],
      shown: "nibpNoSignal",
    },
    {
      name: "a high text added first over later medium texts",
      texts: [
        ["selftestFailed", 0],
        ["ecgElectrodesLoose", 0],
        ["nibpWeakSignal", 0],
      ],
      shown: "selftestFailed",
    },
  ] as const)("C3-ALM-009 selects $name", ({ texts, shown }) => {
    expect(selectTechnicalText(withTexts(texts))?.entry.key).toBe(shown);
  });

  it("C3-ALM-009 shows the next text by the same order at once when the shown one ends", () => {
    let state = withTexts([
      ["batteryLow", 1],
      ["batteryLow", 2],
      ["oxiLowPerfusion", 0],
    ]);
    expect(selectTechnicalText(state)?.entry).toMatchObject({ key: "batteryLow", instance: 2 });
    state = removeTechnical(state, "batteryLow", 2);
    expect(selectTechnicalText(state)?.entry).toMatchObject({ key: "batteryLow", instance: 1 });
    state = removeTechnical(state, "batteryLow", 1);
    expect(selectTechnicalText(state)?.entry.key).toBe("oxiLowPerfusion");
    expect(selectTechnicalText(state)?.count).toBe(1);
  });

  it("C3-ALM-010 shows the patient label and the time block again when no text is active", () => {
    const state = removeTechnical(withTexts([["batteryLow", 1]]), "batteryLow", 1);
    expect(selectTechnicalText(state)).toBeUndefined();
    expect(selectTechnicalText(EMPTY_MESSAGES)).toBeUndefined();
  });

  it("C3-MSG-008 holds the complete v1 set of technical texts, each with a priority and a catalogue text", () => {
    expect(TECHNICAL_KEYS).toHaveLength(22);
    for (const key of TECHNICAL_KEYS) {
      const spec = entryOf(TECHNICAL_TEXTS, key);
      expect(["high", "medium", "low"]).toContain(spec.priority);
      expect(catalogueText("en", spec.textKey)).toBeTruthy();
      expect(catalogueText("cs", spec.textKey)).toBeTruthy();
    }
  });

  it("C3-MSG-010 names no physiological text, no alarm-handling text and no unused fault", () => {
    const physiological = /(Low|High)$/u;
    expect(TECHNICAL_KEYS.filter((key) => physiological.test(key))).toEqual(["batteryLow"]);
    const handlingOrFault = /alarmSusp|confirm|shock|check|replace|temperature/iu;
    expect(TECHNICAL_KEYS.filter((key) => handlingOrFault.test(key))).toEqual([]);
  });

  it("C3-MSG-009 shows no physiological or alarm-handling text: none has a technical or line key", () => {
    const keys: readonly string[] = [...TECHNICAL_KEYS, ...LINE_KEYS];
    for (const key of keys) {
      expect(key).not.toMatch(/^(hr|spo2|pr|co2|rr)(Low|High)$|^alarmSusp|^confirmAlarms$/u);
    }
  });

  it("C3-MSG-013 selection uses the long key of the catalogue, never the short form of the patient-module screen", () => {
    const shown = selectTechnicalText(withTexts([["batteryLow", 1]]));
    expect(shown?.textKey).toBe("device.monitorC3.msg.batteryLow");
    expect(catalogueText("en", shown?.textKey ?? "")).toBe("Battery low");
  });
});
