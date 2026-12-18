import { describe, expect, it } from "vitest";

import { EcgLeadSetSchema } from "@openresus/protocol";

import { monitorD3 } from "./definition.js";
import {
  LEAD_NAMES,
  electrodesOfLead,
  electrodesOfSetting,
  leadsOfSetting,
  monitorD3EcgLeads,
  offeredLeadsOf,
  suppliedElectrodesOf,
  waveformLeadOf,
} from "./ecg-lead-table.js";

describe("MonitorD3 ECG lead table", () => {
  it("D3-ECG-002 the Lead Set 3-Lead offers I, II, III and 5-Lead also aVR, aVL, aVF, V", () => {
    expect(leadsOfSetting("threeLead")).toEqual(["I", "II", "III"]);
    expect(leadsOfSetting("fiveLead")).toEqual(["I", "II", "III", "aVR", "aVL", "aVF", "V"]);
    expect(LEAD_NAMES).toEqual(leadsOfSetting("fiveLead"));
  });

  it("D3-ECG-003 the electrodes of the Lead Set: 3-Lead RA, LA, LL; 5-Lead RA, LA, LL, RL, V", () => {
    expect(electrodesOfSetting("threeLead")).toEqual(["RA", "LA", "LL"]);
    expect(electrodesOfSetting("fiveLead")).toEqual(["RA", "LA", "LL", "RL", "V"]);
  });

  it("D3-ECG-003 the server cable supplies limb3 RA, LA, LL; limb5 also RL and V; twelveLead the same with V1 standing for V; none nothing", () => {
    expect(suppliedElectrodesOf("none")).toEqual([]);
    expect(suppliedElectrodesOf("limb3")).toEqual(["RA", "LA", "LL"]);
    expect(suppliedElectrodesOf("limb5")).toEqual(["RA", "LA", "LL", "RL", "V"]);
    expect(suppliedElectrodesOf("twelveLead")).toEqual(["RA", "LA", "LL", "RL", "V1"]);
  });

  it.each([
    ["I", ["RA", "LA"]],
    ["II", ["RA", "LL"]],
    ["III", ["LA", "LL"]],
    ["aVR", ["RA", "LA", "LL"]],
    ["aVL", ["RA", "LA", "LL"]],
    ["aVF", ["RA", "LA", "LL"]],
    ["V", ["RA", "LA", "LL", "V"]],
  ] as const)(
    "D3-ECG-004 the lead %s is made from %j and RL belongs to no lead",
    (lead, electrodes) => {
      expect(electrodesOfLead(lead)).toEqual(electrodes);
      expect(electrodesOfLead(lead)).not.toContain("RL");
    },
  );

  it("D3-ECG-003 the lead V is the chest lead V1 of the waveform engine; every other lead is its own", () => {
    expect(waveformLeadOf("V")).toBe("V1");
    expect(waveformLeadOf("aVF")).toBe("aVF");
  });

  it("EL-01 the definition offers per server cable none none, limb3 I, II, III, limb5 and twelveLead the seven leads", () => {
    expect(monitorD3EcgLeads.offeredLeads).toEqual({
      none: [],
      limb3: ["I", "II", "III"],
      limb5: ["I", "II", "III", "aVR", "aVL", "aVF", "V"],
      twelveLead: ["I", "II", "III", "aVR", "aVL", "aVF", "V"],
    });
    expect(monitorD3EcgLeads.offeredLeads).toEqual({
      none: offeredLeadsOf("none"),
      limb3: offeredLeadsOf("limb3"),
      limb5: offeredLeadsOf("limb5"),
      twelveLead: offeredLeadsOf("twelveLead"),
    });
    expect(EcgLeadSetSchema.options).toEqual(["none", "limb3", "limb5", "twelveLead"]);
  });

  it("EL-01 the MonitorD3 definition carries this table as its ecgLeads", () => {
    expect(monitorD3.ecgLeads).toBe(monitorD3EcgLeads);
  });

  it("EL-01 the electrodes of each lead are those of D3-ECG-004 and the lead V also lists V1 of the 12-lead cable", () => {
    expect(monitorD3EcgLeads.electrodesOfLeads.map((entry) => entry.lead)).toEqual([...LEAD_NAMES]);
    for (const entry of monitorD3EcgLeads.electrodesOfLeads) {
      const lead = LEAD_NAMES.find((name) => name === entry.lead);
      const expected = lead === undefined ? [] : electrodesOfLead(lead);
      expect(entry.electrodes.filter((electrode) => electrode !== "V1")).toEqual(expected);
      expect(entry.electrodes.includes("V1"), entry.lead).toBe(entry.lead === "V");
      expect(entry.electrodes, entry.lead).not.toContain("RL");
    }
  });
});
