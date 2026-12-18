import { describe, expect, it } from "vitest";

import type { ElectrodeId } from "@openresus/protocol";

import { patientWith } from "../monitoring/fixtures.test-support.js";
import { unusableLeads } from "./lead-off.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";

const ALL_TWELVE = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

function leadsOf(
  set: "none" | "limb5" | "twelveLead",
  off: readonly ElectrodeId[] = [],
  pads = false,
): readonly string[] {
  const overrides: PatientOverrides = { attachments: { pads, ecgLeads: { set, off: [...off] } } };
  return unusableLeads(patientWith(overrides).attachments);
}

describe("C3-L12-019 C3-ECG-014 the leads that are not valid", () => {
  it("C3-L12-019 with no cable every lead is off, the pads do not help", () => {
    expect(leadsOf("none")).toEqual(ALL_TWELVE);
    expect(leadsOf("none", [], true)).toEqual(ALL_TWELVE);
  });

  it("C3-L12-019 C3-ECG-014 with the 4-pole cable the chest leads are off and the limb leads are valid", () => {
    expect(leadsOf("limb5")).toEqual(["V1", "V2", "V3", "V4", "V5", "V6"]);
  });

  it("C3-L12-019 with the 6-pole cable and all electrodes on, nothing is off", () => {
    expect(leadsOf("twelveLead")).toEqual([]);
  });

  it("C3-L12-019 C3-ECG-014 one electrode off loses only the leads that use it", () => {
    expect(leadsOf("twelveLead", ["V3"])).toEqual(["V3"]);
    expect(leadsOf("twelveLead", ["RA"])).toEqual([
      "I",
      "II",
      "aVR",
      "aVL",
      "aVF",
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
    ]);
  });

  it("C3-L12-019 OQ-584 the neutral electrode loses no lead", () => {
    expect(leadsOf("twelveLead", ["RL"])).toEqual([]);
  });
});
