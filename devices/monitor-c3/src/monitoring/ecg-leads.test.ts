import { describe, expect, it } from "vitest";

import type { ElectrodeId, EcgLeadSet } from "@openresus/protocol";

import {
  electrodeName,
  hasValidChestLead,
  hasValidLimbLead,
  isLeadValid,
  leadChoicesOf,
  offElectrodes,
} from "./ecg-leads.js";
import { patientWith } from "./fixtures.test-support.js";

import type { LeadId } from "./ecg-leads.js";

/** Attachments with a cable and the electrodes that are off. */
function cable(
  set: EcgLeadSet,
  off: readonly ElectrodeId[] = [],
  pads = false,
): ReturnType<typeof patientWith>["attachments"] {
  return patientWith({ attachments: { pads, ecgLeads: { set, off: [...off] } } }).attachments;
}

const LIMB: readonly LeadId[] = ["I", "II", "III", "aVR", "aVL", "aVF", "-aVR"];

describe("lead validity", () => {
  it("C3-ECG-001 gives the limb leads with the 4-pole cable and no lead without a cable", () => {
    for (const lead of LIMB) {
      expect(isLeadValid(lead, cable("limb5")), lead).toBe(true);
      expect(isLeadValid(lead, cable("limb3")), lead).toBe(true);
      expect(isLeadValid(lead, cable("none")), lead).toBe(false);
    }
  });

  it("C3-ECG-001 gives the chest leads V1 to V6 with the 6-pole cable only", () => {
    const chest: readonly LeadId[] = ["V1", "V2", "V3", "V4", "V5", "V6"];
    for (const lead of chest) {
      expect(isLeadValid(lead, cable("twelveLead")), lead).toBe(true);
      expect(isLeadValid(lead, cable("limb5")), lead).toBe(false);
      expect(isLeadValid(lead, cable("limb3")), lead).toBe(false);
    }
  });

  it("C3-ECG-001 gives the lead DE with the pads on the patient whatever the cable says", () => {
    expect(isLeadValid("DE", cable("none", [], true))).toBe(true);
    expect(isLeadValid("DE", cable("limb5", [], false))).toBe(false);
  });

  it("C3-ECG-014 loses only the leads that use an electrode that is off", () => {
    const rightArmOff = cable("limb5", ["RA"]);
    expect(LIMB.filter((lead) => isLeadValid(lead, rightArmOff))).toEqual(["III"]);
    const leftLegOff = cable("limb5", ["LL"]);
    expect(LIMB.filter((lead) => isLeadValid(lead, leftLegOff))).toEqual(["I"]);
    const leftArmOff = cable("limb5", ["LA"]);
    expect(LIMB.filter((lead) => isLeadValid(lead, leftArmOff))).toEqual(["II"]);
  });

  it("C3-ECG-014 requires the electrode of the chest lead besides R, L and F", () => {
    const v2Off = cable("twelveLead", ["V2"]);
    expect(isLeadValid("V2", v2Off)).toBe(false);
    expect(isLeadValid("V1", v2Off)).toBe(true);
    expect(isLeadValid("V3", cable("twelveLead", ["RA"]))).toBe(false);
  });

  it("C3-ECG-014 OQ-584 loses no lead when the neutral electrode N is off and ignores the single chest electrode V", () => {
    const neutralOff = cable("limb5", ["RL"]);
    expect(LIMB.every((lead) => isLeadValid(lead, neutralOff))).toBe(true);
    expect(LIMB.every((lead) => isLeadValid(lead, cable("limb5", ["V"])))).toBe(true);
  });

  it("C3-ECG-019 arms the texts by a valid limb lead and by a valid chest lead", () => {
    expect(hasValidLimbLead(cable("limb5"))).toBe(true);
    expect(hasValidLimbLead(cable("limb5", ["RA", "LA"]))).toBe(false);
    expect(hasValidLimbLead(cable("none", [], true))).toBe(false);
    expect(hasValidChestLead(cable("twelveLead"))).toBe(true);
    expect(hasValidChestLead(cable("limb5"))).toBe(false);
  });
});

describe("lead sets and electrode names", () => {
  it("C3-ECG-030 lists the electrodes of the connected cable that are off, in the order of the texts, and ignores V", () => {
    expect(offElectrodes({ set: "limb5", off: ["RL", "V", "RA", "V1"] })).toEqual(["RA", "RL"]);
    expect(offElectrodes({ set: "twelveLead", off: ["V3", "LL", "V1"] })).toEqual([
      "LL",
      "V1",
      "V3",
    ]);
    expect(offElectrodes({ set: "none", off: ["RA"] })).toEqual([]);
    expect(offElectrodes({ set: "limb3", off: ["RL", "RA"] })).toEqual(["RA"]);
  });

  it("C3-ECG-031 names the electrodes R, L, F, N with code 1 and RA, LA, LL, RL with code 2", () => {
    const limb: readonly ElectrodeId[] = ["RA", "LA", "LL", "RL"];
    expect(limb.map((electrode) => electrodeName(electrode, "code1"))).toEqual([
      "R",
      "L",
      "F",
      "N",
    ]);
    expect(limb.map((electrode) => electrodeName(electrode, "code2"))).toEqual([
      "RA",
      "LA",
      "LL",
      "RL",
    ]);
  });

  it("C3-ECG-031 always names the chest electrodes V1 to V6 and gives the single chest electrode V no name", () => {
    expect(electrodeName("V4", "code1")).toBe("V4");
    expect(electrodeName("V4", "code2")).toBe("V4");
    expect(electrodeName("V", "code1")).toBeUndefined();
  });

  it("C3-ECG-032 offers Auto II/DE, DE and the limb leads, and the chest leads only with the lead set twelveLead", () => {
    expect(leadChoicesOf("limb5")).toEqual(["auto", "DE", ...LIMB]);
    expect(leadChoicesOf("none")).toEqual(["auto", "DE", ...LIMB]);
    expect(leadChoicesOf("twelveLead")).toEqual([
      "auto",
      "DE",
      ...LIMB,
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
    ]);
  });
});
