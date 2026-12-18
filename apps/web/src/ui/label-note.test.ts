import { describe, expect, it } from "vitest";

import { splitLabelNote } from "./label-note.js";

describe("SX-78 splitLabelNote", () => {
  it("SX-78 splits the name from the bracketed measurement in every language of the units", () => {
    expect(splitLabelNote("EtCO2 (kapnometrie)")).toEqual({
      label: "EtCO2",
      note: "(kapnometrie)",
    });
    expect(splitLabelNote("Артеріальний тиск (NIBP)")).toEqual({
      label: "Артеріальний тиск",
      note: "(NIBP)",
    });
    expect(splitLabelNote("Blood pressure (NIBP)")).toEqual({
      label: "Blood pressure",
      note: "(NIBP)",
    });
  });

  it("SX-78 keeps a text without brackets whole", () => {
    expect(splitLabelNote("Temperature")).toEqual({ label: "Temperature", note: undefined });
  });

  it("SX-78 keeps a text whole when the brackets are not at its end or it is only the brackets", () => {
    expect(splitLabelNote("EtCO2 (kPa) value")).toEqual({
      label: "EtCO2 (kPa) value",
      note: undefined,
    });
    expect(splitLabelNote("(only)")).toEqual({ label: "(only)", note: undefined });
    expect(splitLabelNote("")).toEqual({ label: "", note: undefined });
  });

  it("SX-78 splits at the last brackets only", () => {
    expect(splitLabelNote("Pressure (arterial) (NIBP)")).toEqual({
      label: "Pressure (arterial)",
      note: "(NIBP)",
    });
  });
});
