import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { trendCaption } from "./trend-caption.js";

const { t } = createTranslator({ locale: "cs", catalogues });

describe("trendCaption", () => {
  it("words the steps of the worsening preset: HR +5 · RR +2 · NIBP −5", () => {
    expect(trendCaption(t, { hr: 5, rr: 2, systolic: -5, diastolic: -5 })).toBe(
      "TF +5 · DF +2 · TK −5",
    );
  });

  it("words the steps of the improving preset: HR −5 · RR −2 · NIBP +5", () => {
    expect(trendCaption(t, { hr: -5, rr: -2, systolic: 5, diastolic: 5 })).toBe(
      "TF −5 · DF −2 · TK +5",
    );
  });

  it("shows both pressures when they step differently, and one when only one steps", () => {
    expect(trendCaption(t, { systolic: -5, diastolic: -3 })).toBe("TK −5/−3");
    expect(trendCaption(t, { diastolic: 4 })).toBe("TK +4");
  });

  it("adds SpO2 and EtCO2 after the blood pressure and leaves a zero step out", () => {
    expect(trendCaption(t, { hr: 0, spo2: -2, etco2: 3 })).toBe("SpO2 −2 · EtCO2 +3");
  });

  it("gives no caption for steps of vitals the buttons do not name", () => {
    expect(trendCaption(t, {})).toBeUndefined();
    expect(trendCaption(t, { temperatureC: 1 })).toBeUndefined();
  });
});
