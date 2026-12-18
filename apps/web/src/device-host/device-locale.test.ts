import { describe, expect, it } from "vitest";

import { resolveDeviceLocale } from "./device-locale.js";

const AVAILABLE = ["en", "cs", "uk"];

describe("device locale", () => {
  it("uses the language of the setup profile when there is a catalogue for it", () => {
    expect(resolveDeviceLocale({ language: "cs" }, AVAILABLE)).toBe("cs");
    expect(resolveDeviceLocale({ language: "en", volume: 3 }, AVAILABLE)).toBe("en");
  });

  it("falls back to English for a language without a catalogue", () => {
    expect(resolveDeviceLocale({ language: "de" }, AVAILABLE)).toBe("en");
  });

  it.each([undefined, null, "cs", 5, {}, { language: 3 }, { language: null }])(
    "falls back to English for a setup profile without a usable language (%j)",
    (setup) => {
      expect(resolveDeviceLocale(setup, AVAILABLE)).toBe("en");
    },
  );

  it("L15-SET-014 reads the top-level language of a MonitorL15 profile", () => {
    expect(resolveDeviceLocale({ language: "uk" }, AVAILABLE)).toBe("uk");
    expect(resolveDeviceLocale({ language: "cs" }, AVAILABLE)).toBe("cs");
  });

  it("C3-SET-010 reads system.language of a MonitorC3 profile", () => {
    expect(resolveDeviceLocale({ system: { language: "uk" } }, AVAILABLE)).toBe("uk");
    expect(
      resolveDeviceLocale({ system: { language: "cs", other: 1 }, display: {} }, AVAILABLE),
    ).toBe("cs");
  });

  it("gives English for an unknown value and for a profile without either language", () => {
    expect(resolveDeviceLocale({ system: { language: "de" } }, AVAILABLE)).toBe("en");
    expect(resolveDeviceLocale({ system: {} }, AVAILABLE)).toBe("en");
    expect(resolveDeviceLocale({ system: "uk" }, AVAILABLE)).toBe("en");
    expect(resolveDeviceLocale({ display: { language: "uk" } }, AVAILABLE)).toBe("en");
  });

  it("prefers the top-level language when both exist", () => {
    expect(resolveDeviceLocale({ language: "cs", system: { language: "uk" } }, AVAILABLE)).toBe(
      "cs",
    );
  });

  it("L15-SET-014 reads general.language of a MonitorL15 profile", () => {
    expect(resolveDeviceLocale({ general: { language: "uk" } }, AVAILABLE)).toBe("uk");
    expect(resolveDeviceLocale({ general: { language: "de" }, system: {} }, AVAILABLE)).toBe("en");
  });

  it("OQ-2601 a profile without a language field takes the language given for it, a catalogue permitting", () => {
    expect(resolveDeviceLocale({}, AVAILABLE, "uk")).toBe("uk");
    expect(resolveDeviceLocale({ general: {}, display: {} }, AVAILABLE, "cs")).toBe("cs");
    expect(resolveDeviceLocale(undefined, AVAILABLE, "cs")).toBe("cs");
    expect(resolveDeviceLocale({}, AVAILABLE, "de")).toBe("en");
    expect(resolveDeviceLocale({}, AVAILABLE)).toBe("en");
  });

  it("OQ-2601 a model with a language field is unchanged: its own value wins, and an unusable value gives English, not the given language", () => {
    expect(resolveDeviceLocale({ language: "cs" }, AVAILABLE, "uk")).toBe("cs");
    expect(resolveDeviceLocale({ system: { language: "uk" } }, AVAILABLE, "cs")).toBe("uk");
    expect(resolveDeviceLocale({ general: { language: "de" } }, AVAILABLE, "uk")).toBe("en");
    expect(resolveDeviceLocale({ language: null }, AVAILABLE, "uk")).toBe("en");
  });
});
