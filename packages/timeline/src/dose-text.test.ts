import { describe, expect, it } from "vitest";

import { doseTextOf, formatDose, localizeDoseText, parseDoseText } from "./dose-text.js";

describe("formatDose", () => {
  it.each([
    [{ amount: 0.5, unit: "mg" } as const, "0.5 mg", "0,5 mg", "0,5 мг"],
    [{ amount: 300, unit: "mg" } as const, "300 mg", "300 mg", "300 мг"],
    [{ amount: 2, unit: "g" } as const, "2 g", "2 g", "2 г"],
    [{ amount: 500, unit: "µg" } as const, "500 µg", "500 µg", "500 мкг"],
    [
      { amount: 50, unit: "ml", concentrationPercent: 8.4 } as const,
      "50 ml 8.4%",
      "50 ml 8,4 %",
      "50 мл 8,4 %",
    ],
  ])("writes %j in English, Czech and Ukrainian", (dose, en, cs, uk) => {
    expect(formatDose(dose, "en")).toBe(en);
    expect(formatDose(dose, "cs")).toBe(cs);
    expect(formatDose(dose, "uk")).toBe(uk);
  });

  it("leaves the route out of the text", () => {
    expect(formatDose({ amount: 0.5, unit: "mg", route: "im" }, "en")).toBe("0.5 mg");
  });
});

describe("doseTextOf", () => {
  it("stores the English form", () => {
    expect(doseTextOf({ amount: 0.5, unit: "mg" })).toBe("0.5 mg");
    expect(doseTextOf({ amount: 10, unit: "ml", concentrationPercent: 10 })).toBe("10 ml 10%");
  });
});

describe("parseDoseText", () => {
  it.each([
    ["0.5 mg", { amount: 0.5, unit: "mg" }],
    ["0,5 mg", { amount: 0.5, unit: "mg" }],
    ["0,5 мг", { amount: 0.5, unit: "mg" }],
    ["500 μg", { amount: 500, unit: "µg" }],
    ["50 ml 8.4%", { amount: 50, unit: "ml", concentrationPercent: 8.4 }],
    ["50 ml 8,4 %", { amount: 50, unit: "ml", concentrationPercent: 8.4 }],
    [" 1 mg ", { amount: 1, unit: "mg" }],
  ])("reads %s as a number and a unit", (text, dose) => {
    expect(parseDoseText(text)).toEqual(dose);
  });

  it.each([
    "two ampoules",
    "1 mmol",
    "0 mg",
    "1mg",
    "1 mg/kg",
    "",
    "1,5,5 mg",
    "1,000 ml",
    "2,500 mg",
    "1.000 mg",
    "0.50 mg",
    "50 ml 8.4 %",
  ])("leaves %j alone", (text) => {
    expect(parseDoseText(text)).toBeUndefined();
  });
});

describe("localizeDoseText", () => {
  it("writes a stored dose in the language of the viewer", () => {
    expect(localizeDoseText("0.5 mg", "cs")).toBe("0,5 mg");
    expect(localizeDoseText("0,5 mg", "en")).toBe("0.5 mg");
    expect(localizeDoseText("100 ml 8.4%", "uk")).toBe("100 мл 8,4 %");
  });

  it("keeps a text the instructor typed as it is", () => {
    expect(localizeDoseText("two ampoules", "cs")).toBe("two ampoules");
  });

  it.each(["en", "cs", "uk"] as const)(
    "keeps a number with a thousands separator as it is in %s",
    (locale) => {
      expect(localizeDoseText("1,000 ml", locale)).toBe("1,000 ml");
      expect(localizeDoseText("2,500 mg", locale)).toBe("2,500 mg");
      expect(localizeDoseText("1.000 mg", locale)).toBe("1.000 mg");
    },
  );

  it("still writes a dose of any language again", () => {
    expect(localizeDoseText("0,5 mg", "en")).toBe("0.5 mg");
    expect(localizeDoseText("0.5 mg", "cs")).toBe("0,5 mg");
    expect(localizeDoseText("50 ml 8,4 %", "en")).toBe("50 ml 8.4%");
    expect(localizeDoseText("500 μg", "uk")).toBe("500 мкг");
  });
});
