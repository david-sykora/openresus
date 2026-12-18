import { describe, expect, it } from "vitest";

import { unusableLeads } from "./lead-off.js";
import { cableWith } from "./twelve-lead.test-support.js";

describe("MonitorB8 12-lead lead mapping (B8-L12-010, B8-ECG-002)", () => {
  it("B8-L12-010 OQ-1487 reports all twelve leads off with no cable", () => {
    expect(unusableLeads({ set: "none", off: [] })).toHaveLength(12);
  });

  it("B8-L12-010 OQ-1487 a lead that the cable does not offer is off: the 3-wire cable offers I, II and III", () => {
    expect(unusableLeads({ set: "limb3", off: [] })).toEqual([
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

  it("B8-L12-010 OQ-1487 the single chest electrode V of the 5-wire cable belongs to no standard chest lead, so V1 is off with it", () => {
    expect(unusableLeads({ set: "limb5", off: [] })).toEqual(["V1", "V2", "V3", "V4", "V5", "V6"]);
    expect(unusableLeads({ set: "limb5", off: ["V"] })).toEqual([
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
    ]);
    expect(unusableLeads({ set: "limb5", off: ["LL"] })).toEqual([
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
    ]);
  });

  it("B8-L12-010 the complete 12-lead cable has no lead off", () => {
    expect(unusableLeads({ set: "twelveLead", off: [] })).toEqual([]);
  });

  it("B8-L12-010 B8-ECG-002 a chest electrode that is off takes only its own lead", () => {
    expect(unusableLeads(cableWith(["V4"]))).toEqual(["V4"]);
    expect(unusableLeads(cableWith(["V1", "V6"]))).toEqual(["V1", "V6"]);
  });

  it("B8-L12-010 B8-ECG-002 a limb electrode takes every lead made from it, and RL takes none", () => {
    expect(unusableLeads(cableWith(["LL"]))).toEqual([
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
    ]);
    expect(unusableLeads(cableWith(["RA"])).includes("III")).toBe(false);
    expect(unusableLeads(cableWith(["RA"]))).toHaveLength(11);
    expect(unusableLeads(cableWith(["RL"]))).toEqual([]);
  });
});
