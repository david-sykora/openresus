import { describe, expect, it } from "vitest";

import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import { unusableLeads } from "./lead-off.js";

const CHEST = ["V1", "V2", "V3", "V4", "V5", "V6"] as const;

function cable(set: EcgLeads["set"], off: readonly ElectrodeId[] = []): EcgLeads {
  return { set, off: [...off] };
}

describe("unusableLeads", () => {
  it("L15-ECG-015 TL-08 has every lead off with no ECG cable", () => {
    expect(unusableLeads(cable("none"))).toEqual(["I", "II", "III", "aVR", "aVL", "aVF", ...CHEST]);
  });

  it("L15-ECG-015 has no lead off with the 12-lead cable and no electrode off", () => {
    expect(unusableLeads(cable("twelveLead"))).toEqual([]);
  });

  it("L15-ECG-015 has the chest leads off with the 3-wire cable, which has no chest electrode", () => {
    expect(unusableLeads(cable("limb3"))).toEqual(CHEST);
  });

  it("L15-ECG-015 has V2 to V6 off with the 5-wire cable and V1 on, from the single chest electrode V", () => {
    expect(unusableLeads(cable("limb5"))).toEqual(["V2", "V3", "V4", "V5", "V6"]);
    expect(unusableLeads(cable("limb5", ["V"]))).toEqual(CHEST);
  });

  it("L15-ECG-015 has exactly the lead of a chest electrode off when it is off on the 12-lead cable", () => {
    for (const lead of CHEST) {
      expect(unusableLeads(cable("twelveLead", [lead]))).toEqual([lead]);
    }
  });

  it("L15-ECG-015 has every lead that uses a limb electrode off when it is off", () => {
    expect(unusableLeads(cable("twelveLead", ["RA"]))).toEqual([
      "I",
      "II",
      "aVR",
      "aVL",
      "aVF",
      ...CHEST,
    ]);
    expect(unusableLeads(cable("limb5", ["LA"]))).toEqual([
      "I",
      "III",
      "aVR",
      "aVL",
      "aVF",
      ...CHEST,
    ]);
    expect(unusableLeads(cable("twelveLead", ["LL"]))).toEqual([
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      ...CHEST,
    ]);
  });

  it("OQ-254 takes no lead off for the reference electrode", () => {
    expect(unusableLeads(cable("twelveLead", ["RL"]))).toEqual([]);
  });

  it("L15-ECG-015 lists a lead once when several of its electrodes are off", () => {
    expect(unusableLeads(cable("twelveLead", ["V3", "V4", "RA"]))).toEqual([
      "I",
      "II",
      "aVR",
      "aVL",
      "aVF",
      ...CHEST,
    ]);
  });
});
