import { describe, expect, it } from "vitest";

import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import {
  LEAD_NAMES,
  electrodesOfLead,
  monitorB8EcgLeads,
  offeredLeadsOf,
} from "./ecg-lead-table.js";

import type { LeadName } from "./ecg-lead-table.js";

const LIMB: readonly LeadName[] = ["I", "II", "III", "aVR", "aVL", "aVF"];

describe("MonitorB8 ECG lead table", () => {
  it.each<readonly [EcgLeadSet, readonly LeadName[]]>([
    ["none", []],
    ["limb3", ["I", "II", "III"]],
    ["limb5", [...LIMB, "V1"]],
    ["twelveLead", [...LIMB, "V1", "V2", "V3", "V4", "V5", "V6"]],
  ])("B8-ECG-001 the lead set %s offers %j in the order of the menu", (set, leads) => {
    expect(offeredLeadsOf(set)).toEqual(leads);
  });

  it.each<readonly [EcgLeadSet, LeadName, readonly ElectrodeId[]]>([
    ["limb3", "I", ["RA", "LA"]],
    ["limb3", "II", ["RA", "LL"]],
    ["limb3", "III", ["LA", "LL"]],
    ["limb5", "aVR", ["RA", "LA", "LL"]],
    ["limb5", "aVL", ["RA", "LA", "LL"]],
    ["limb5", "aVF", ["RA", "LA", "LL"]],
    ["limb5", "V1", ["RA", "LA", "LL", "V"]],
    ["twelveLead", "V1", ["RA", "LA", "LL", "V1"]],
    ["twelveLead", "V2", ["RA", "LA", "LL", "V2"]],
    ["twelveLead", "V3", ["RA", "LA", "LL", "V3"]],
    ["twelveLead", "V4", ["RA", "LA", "LL", "V4"]],
    ["twelveLead", "V5", ["RA", "LA", "LL", "V5"]],
    ["twelveLead", "V6", ["RA", "LA", "LL", "V6"]],
  ])("B8-ECG-002 on %s the lead %s is made from %j and never from RL", (set, lead, electrodes) => {
    expect(electrodesOfLead(set, lead)).toEqual(electrodes);
    expect(electrodesOfLead(set, lead)).not.toContain("RL");
  });

  it("B8-ECG-002 a lead the set does not offer has no electrodes", () => {
    expect(electrodesOfLead("limb3", "aVL")).toEqual([]);
    expect(electrodesOfLead("limb5", "V2")).toEqual([]);
    expect(electrodesOfLead("none", "II")).toEqual([]);
  });

  it("B8-ECG-001 B8-ECG-002 the definition describes the leads per lead set and the electrodes of each lead from the table of the channels", () => {
    expect(monitorB8EcgLeads.offeredLeads).toEqual({
      none: [],
      limb3: ["I", "II", "III"],
      limb5: [...LIMB, "V1"],
      twelveLead: LEAD_NAMES,
    });
    expect(monitorB8EcgLeads.electrodesOfLeads.map((entry) => entry.lead)).toEqual(LEAD_NAMES);
    for (const lead of LEAD_NAMES) {
      const entry = monitorB8EcgLeads.electrodesOfLeads.find((item) => item.lead === lead);
      expect(entry?.electrodes).toEqual(electrodesOfLead("twelveLead", lead));
    }
  });
});
