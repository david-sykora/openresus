import { describe, expect, it } from "vitest";

import { monitorC3 } from "./definition.js";
import { monitorC3EcgLeads } from "./ecg-lead-table.js";

describe("MonitorC3 ECG lead description", () => {
  it("offers the seven limb leads of the 4-pole cable for every lead set up to five wires", () => {
    const limb = ["I", "II", "III", "aVR", "aVL", "aVF", "-aVR"];
    expect(monitorC3EcgLeads.offeredLeads.none).toEqual(limb);
    expect(monitorC3EcgLeads.offeredLeads.limb3).toEqual(limb);
    expect(monitorC3EcgLeads.offeredLeads.limb5).toEqual(limb);
  });

  it("adds the chest leads V1 to V6 with the lead set twelveLead only", () => {
    expect(monitorC3EcgLeads.offeredLeads.twelveLead).toEqual([
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "-aVR",
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
    ]);
  });

  it("lists the electrodes of every offered lead: R is RA, L is LA, F is LL", () => {
    expect(monitorC3EcgLeads.electrodesOfLeads).toEqual([
      { lead: "I", electrodes: ["RA", "LA"] },
      { lead: "II", electrodes: ["RA", "LL"] },
      { lead: "III", electrodes: ["LA", "LL"] },
      { lead: "aVR", electrodes: ["RA", "LA", "LL"] },
      { lead: "aVL", electrodes: ["RA", "LA", "LL"] },
      { lead: "aVF", electrodes: ["RA", "LA", "LL"] },
      { lead: "-aVR", electrodes: ["RA", "LA", "LL"] },
      { lead: "V1", electrodes: ["RA", "LA", "LL", "V1"] },
      { lead: "V2", electrodes: ["RA", "LA", "LL", "V2"] },
      { lead: "V3", electrodes: ["RA", "LA", "LL", "V3"] },
      { lead: "V4", electrodes: ["RA", "LA", "LL", "V4"] },
      { lead: "V5", electrodes: ["RA", "LA", "LL", "V5"] },
      { lead: "V6", electrodes: ["RA", "LA", "LL", "V6"] },
    ]);
  });

  it("gives every offered lead its electrodes and leaves the neutral electrode out", () => {
    const described = monitorC3EcgLeads.electrodesOfLeads.map((entry) => entry.lead);
    for (const leads of Object.values(monitorC3EcgLeads.offeredLeads)) {
      for (const lead of leads) {
        expect(described, lead).toContain(lead);
      }
    }
    for (const entry of monitorC3EcgLeads.electrodesOfLeads) {
      expect(entry.electrodes, entry.lead).not.toContain("RL");
    }
  });

  it("puts the lead description on the definition", () => {
    expect(monitorC3.ecgLeads).toBe(monitorC3EcgLeads);
  });
});
