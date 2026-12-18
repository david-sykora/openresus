import { describe, expect, it } from "vitest";

import { monitorL15 } from "./definition.js";
import { monitorL15EcgLeads } from "./ecg-lead-table.js";

describe("MonitorL15 ECG lead description", () => {
  it("L15-ECG-012 offers I, II and III for a short cable and for the therapy electrodes alone", () => {
    expect(monitorL15EcgLeads.offeredLeads.limb3).toEqual(["I", "II", "III"]);
    expect(monitorL15EcgLeads.offeredLeads.none).toEqual(["I", "II", "III"]);
  });

  it("L15-ECG-012 adds aVR, aVL, aVF and V1 for a 5-wire cable", () => {
    expect(monitorL15EcgLeads.offeredLeads.limb5).toEqual([
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "V1",
    ]);
  });

  it("L15-ECG-012 adds aVR, aVL, aVF and V1 to V6 for a 12-lead cable", () => {
    expect(monitorL15EcgLeads.offeredLeads.twelveLead).toEqual([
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
    ]);
  });

  it("L15-ECG-001 L15-ECG-015 lists the electrodes of every offered lead, V1 with the electrodes of both chest cables", () => {
    expect(monitorL15EcgLeads.electrodesOfLeads).toEqual([
      { lead: "I", electrodes: ["RA", "LA"] },
      { lead: "II", electrodes: ["RA", "LL"] },
      { lead: "III", electrodes: ["LA", "LL"] },
      { lead: "aVR", electrodes: ["RA", "LA", "LL"] },
      { lead: "aVL", electrodes: ["RA", "LA", "LL"] },
      { lead: "aVF", electrodes: ["RA", "LA", "LL"] },
      { lead: "V1", electrodes: ["RA", "LA", "LL", "V", "V1"] },
      { lead: "V2", electrodes: ["RA", "LA", "LL", "V2"] },
      { lead: "V3", electrodes: ["RA", "LA", "LL", "V3"] },
      { lead: "V4", electrodes: ["RA", "LA", "LL", "V4"] },
      { lead: "V5", electrodes: ["RA", "LA", "LL", "V5"] },
      { lead: "V6", electrodes: ["RA", "LA", "LL", "V6"] },
    ]);
  });

  it("L15-ECG-012 offers no lead that has no electrode entry", () => {
    const listed = monitorL15EcgLeads.electrodesOfLeads.map((entry) => entry.lead);
    expect(listed).toEqual(monitorL15EcgLeads.offeredLeads.twelveLead);
  });

  it("puts the lead description and the battery slot labels on the definition", () => {
    expect(monitorL15.ecgLeads).toBe(monitorL15EcgLeads);
    expect(monitorL15.batterySlotLabelKeys).toEqual({
      well1: "controlPanel.device.battery1",
      well2: "controlPanel.device.battery2",
    });
  });
});
