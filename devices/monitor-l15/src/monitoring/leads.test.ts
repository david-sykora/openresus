import { describe, expect, it } from "vitest";

import {
  DEFAULT_SIZE_INDEX,
  LEAD_SIZES,
  cableElectrodes,
  clampSizeIndex,
  electrodeLabel,
  leadElectrodes,
  leadList,
  sizeFactor,
  sizeText,
  toggledSource,
  waveformLead,
} from "./leads.js";

import type { LeadEntry } from "./leads.js";

function names(entries: readonly LeadEntry[]): readonly string[] {
  return entries.map((entry) => (entry.kind === "combo" ? "combo" : entry.source));
}

describe("L15-ECG-012 lead list", () => {
  it("L15-ECG-012 offers Paddles, I, II, III and the combined entry for a short cable or the therapy electrodes alone", () => {
    expect(names(leadList("limb3"))).toEqual(["paddles", "I", "II", "III", "combo"]);
    expect(names(leadList("none"))).toEqual(["paddles", "I", "II", "III", "combo"]);
  });

  it("L15-ECG-012 OQ-272 adds V1 for the 5-wire cable after aVF and before the combined entry", () => {
    expect(names(leadList("limb5"))).toEqual([
      "paddles",
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "V1",
      "combo",
    ]);
  });

  it("L15-ECG-012 OQ-272 adds V1 to V6 for the 12-lead cable after aVF and before the combined entry", () => {
    expect(names(leadList("twelveLead"))).toEqual([
      "paddles",
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
      "combo",
    ]);
  });

  it("L15-ECG-012 offers no chest lead for a short cable or the therapy electrodes alone", () => {
    expect(names(leadList("limb3"))).not.toContain("V1");
    expect(names(leadList("none"))).not.toContain("V1");
  });
});

describe("L15-ECG-002 first press", () => {
  it("L15-ECG-002 toggles Paddles to II and a limb lead to Paddles", () => {
    expect(toggledSource("paddles")).toBe("II");
    expect(toggledSource("I")).toBe("paddles");
    expect(toggledSource("aVF")).toBe("paddles");
  });
});

describe("L15-ECG-003 sizes", () => {
  it("L15-ECG-003 lists 0.25 to 4.0 cm/mV ascending with x1.0 as the default", () => {
    expect(LEAD_SIZES).toEqual([0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4]);
    expect(sizeText(DEFAULT_SIZE_INDEX)).toBe("1.0");
    expect(LEAD_SIZES.map((_size, index) => sizeText(index))).toEqual([
      "0.25",
      "0.5",
      "1.0",
      "1.5",
      "2.0",
      "2.5",
      "3.0",
      "4.0",
    ]);
  });

  it("L15-ECG-003 stops at both ends of the list without wrapping", () => {
    expect(clampSizeIndex(-1)).toBe(0);
    expect(clampSizeIndex(LEAD_SIZES.length)).toBe(LEAD_SIZES.length - 1);
    expect(sizeFactor(7)).toBe(4);
    expect(sizeFactor(99)).toBe(4);
  });
});

describe("L15-ECG-001 sources and electrodes", () => {
  it("L15-ECG-001 draws Paddles as lead II (OQ-255)", () => {
    expect(waveformLead("paddles")).toBe("II");
    expect(waveformLead("aVL")).toBe("aVL");
  });

  it("L15-ECG-015 gives the limb leads their electrodes on every cable and none to Paddles", () => {
    for (const set of ["none", "limb3", "limb5", "twelveLead"] as const) {
      expect(leadElectrodes("paddles", set)).toEqual([]);
      expect(leadElectrodes("I", set)).toEqual(["RA", "LA"]);
      expect(leadElectrodes("II", set)).toEqual(["RA", "LL"]);
      expect(leadElectrodes("III", set)).toEqual(["LA", "LL"]);
      expect(leadElectrodes("aVR", set)).toEqual(["RA", "LA", "LL"]);
      expect(leadElectrodes("aVL", set)).toEqual(["RA", "LA", "LL"]);
      expect(leadElectrodes("aVF", set)).toEqual(["RA", "LA", "LL"]);
    }
  });

  it("L15-ECG-015 OQ-272 gives V1 the electrode V1 on the 12-lead cable and the single chest electrode V on any other cable", () => {
    expect(leadElectrodes("V1", "twelveLead")).toEqual(["RA", "LA", "LL", "V1"]);
    expect(leadElectrodes("V1", "limb5")).toEqual(["RA", "LA", "LL", "V"]);
    expect(leadElectrodes("V1", "limb3")).toEqual(["RA", "LA", "LL", "V"]);
    expect(leadElectrodes("V1", "none")).toEqual(["RA", "LA", "LL", "V"]);
  });

  it("L15-ECG-015 gives V2 to V6 the limb electrodes and the chest electrode of the same name, never RL", () => {
    for (const lead of ["V2", "V3", "V4", "V5", "V6"] as const) {
      expect(leadElectrodes(lead, "twelveLead")).toEqual(["RA", "LA", "LL", lead]);
      expect(leadElectrodes(lead, "limb5")).toEqual(["RA", "LA", "LL", lead]);
      expect(leadElectrodes(lead, "twelveLead")).not.toContain("RL");
    }
  });

  it("L15-ECG-015 lists the electrodes each cable carries", () => {
    expect(cableElectrodes("none")).toEqual([]);
    expect(cableElectrodes("limb3")).toEqual(["RA", "LA", "LL"]);
    expect(cableElectrodes("limb5")).toEqual(["RA", "LA", "RL", "LL", "V"]);
    expect(cableElectrodes("twelveLead")).toEqual([
      "RA",
      "LA",
      "RL",
      "LL",
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
    ]);
  });

  it("L15-ECG-001 labels the chest electrode of a 5-wire cable V1 regardless of position", () => {
    expect(electrodeLabel("V")).toBe("V1");
    expect(electrodeLabel("RA")).toBe("RA");
    expect(electrodeLabel("V3")).toBe("V3");
  });
});
