import { describe, expect, it } from "vitest";

import type { EcgLeadSet, EcgLeads, ElectrodeId } from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { FAKE_ECG_LEADS } from "../preparation/fake-registry.test-support.js";
import {
  ecgLeadsEqual,
  ecgLeadsValue,
  electrodeGroupOf,
  electrodeGroupsOf,
  electrodeHintOf,
  electrodeLabelOf,
  electrodesOfCable,
  joinWithConjunction,
} from "./ecg-leads.js";

const L15_LEADS = findDeviceDefinition("monitor-l15")?.ecgLeads;

describe("ecg-leads", () => {
  it("DV-03 lists electrodes of each cable and none for none", () => {
    expect(electrodesOfCable("none")).toEqual([]);
    expect(electrodesOfCable("limb3")).toEqual(["RA", "LA", "LL"]);
  });

  it("DV-03 limits off electrodes to the cable and clears them without a cable", () => {
    expect(ecgLeadsValue("limb3", ["RA", "V1"])).toEqual({ set: "limb3", off: ["RA"] });
    expect(ecgLeadsValue("none", ["RA"])).toEqual({ set: "none", off: [] });
  });

  it("EL-02 MX-64 shows V as V1", () => {
    expect(electrodeLabelOf("V")).toBe("V1");
    expect(electrodeLabelOf("RA")).toBe("RA");
  });

  it("EL-05 groups the electrodes of each cable", () => {
    expect(electrodeGroupOf("RL")).toBe("limb");
    expect(electrodeGroupOf("V")).toBe("chest");
    expect(electrodeGroupsOf("none")).toEqual({ limb: [], chest: [] });
    expect(electrodeGroupsOf("limb3")).toEqual({ limb: ["RA", "LA", "LL"], chest: [] });
    expect(electrodeGroupsOf("limb5")).toEqual({ limb: ["RA", "LA", "RL", "LL"], chest: ["V"] });
    expect(electrodeGroupsOf("twelveLead").chest).toEqual(["V1", "V2", "V3", "V4", "V5", "V6"]);
  });

  it("EL-07 lists the leads of each limb electrode among those the cable offers", () => {
    const leads = (electrode: ElectrodeId, set: EcgLeadSet): readonly string[] =>
      electrodeHintOf(electrode, set, L15_LEADS).leads;
    expect(leads("RA", "limb3")).toEqual(["I", "II"]);
    expect(leads("LA", "limb3")).toEqual(["I", "III"]);
    expect(leads("LL", "limb3")).toEqual(["II", "III"]);
    expect(leads("RA", "limb5")).toEqual(["I", "II", "aVR", "aVL", "aVF", "V1"]);
    expect(leads("LA", "twelveLead")).toEqual([
      "I",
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
    expect(leads("LL", "limb5")).toEqual(["II", "III", "aVR", "aVL", "aVF", "V1"]);
    expect(electrodeHintOf("RA", "limb3", L15_LEADS).kind).toBe("limb");
  });

  it("EL-07 has the default, reference and chest hints", () => {
    expect(electrodeHintOf(undefined, "limb3", L15_LEADS).kind).toBe("default");
    expect(electrodeHintOf("RL", "limb5", L15_LEADS).kind).toBe("reference");
    expect(electrodeHintOf("V", "limb5", L15_LEADS).kind).toBe("chest");
    expect(electrodeHintOf("V4", "twelveLead", L15_LEADS).kind).toBe("chest");
  });

  it("EL-07 joins with a comma and the conjunction before the last item", () => {
    expect(joinWithConjunction([], "a")).toBe("");
    expect(joinWithConjunction(["I"], "a")).toBe("I");
    expect(joinWithConjunction(["I", "II"], "a")).toBe("I a II");
    expect(joinWithConjunction(["I", "II", "III"], "and")).toBe("I, II and III");
  });

  it("EL-09 compares cable and off electrodes ignoring order", () => {
    const base: EcgLeads = { set: "twelveLead", off: ["RA", "LL"] };
    expect(ecgLeadsEqual(base, { set: "twelveLead", off: ["LL", "RA"] })).toBe(true);
    expect(ecgLeadsEqual(base, { set: "limb5", off: ["RA", "LL"] })).toBe(false);
    expect(ecgLeadsEqual(base, { set: "twelveLead", off: ["RA"] })).toBe(false);
    expect(ecgLeadsEqual(base, { set: "twelveLead", off: ["RA", "LL", "V1"] })).toBe(false);
    expect(ecgLeadsEqual({ set: "none", off: [] }, { set: "none", off: ["RA"] })).toBe(true);
    expect(ecgLeadsEqual({ set: "limb3", off: ["V1"] }, { set: "limb3", off: [] })).toBe(true);
  });
});

describe("ecg-leads of a model that is not MonitorL15", () => {
  it("reads the leads of an electrode from the lead description of the shown device", () => {
    expect(electrodeHintOf("RA", "limb3", FAKE_ECG_LEADS)).toEqual({
      kind: "limb",
      leads: ["X", "Z"],
    });
    expect(electrodeHintOf("LL", "limb3", FAKE_ECG_LEADS).leads).toEqual(["X", "Y"]);
  });

  it("lists only the leads the model offers for the cable", () => {
    expect(electrodeHintOf("LL", "limb5", FAKE_ECG_LEADS).leads).toEqual(["X", "Y"]);
    expect(electrodeHintOf("RA", "limb5", FAKE_ECG_LEADS).leads).toEqual(["X"]);
    expect(electrodeHintOf("RA", "twelveLead", FAKE_ECG_LEADS).leads).toEqual([]);
    expect(electrodeHintOf("RA", "none", FAKE_ECG_LEADS).leads).toEqual([]);
  });

  it("keeps the default text for a model without a lead description", () => {
    expect(electrodeHintOf("RA", "limb3", undefined)).toEqual({ kind: "default", leads: [] });
    expect(electrodeHintOf("RL", "limb3", undefined).kind).toBe("reference");
    expect(electrodeHintOf("V", "limb5", undefined).kind).toBe("chest");
  });

  it("reads the lead description of MonitorL15 from its definition", () => {
    expect(L15_LEADS?.offeredLeads.limb3).toEqual(["I", "II", "III"]);
  });
});

describe("ecg-leads of MonitorC3", () => {
  const C3_LEADS = findDeviceDefinition("monitor-c3")?.ecgLeads;

  it("CC-09 reads the leads of an electrode from the lead table of MonitorC3", () => {
    expect(electrodeHintOf("RA", "limb3", C3_LEADS).leads).toEqual([
      "I",
      "II",
      "aVR",
      "aVL",
      "aVF",
      "-aVR",
    ]);
    expect(electrodeHintOf("LL", "limb3", C3_LEADS).leads).toEqual([
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "-aVR",
    ]);
  });

  it("CC-09 differs from the table of MonitorL15 for the same cable", () => {
    expect(electrodeHintOf("RA", "limb3", L15_LEADS).leads).toEqual(["I", "II"]);
    expect(electrodeHintOf("RA", "limb3", C3_LEADS).leads).not.toEqual(["I", "II"]);
  });

  it("CC-09 adds a chest lead only with the 12-lead cable", () => {
    expect(electrodeHintOf("LA", "twelveLead", C3_LEADS).leads).toContain("V6");
    expect(electrodeHintOf("LA", "limb5", C3_LEADS).leads).not.toContain("V6");
  });
});
