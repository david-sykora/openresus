import { describe, expect, it } from "vitest";

import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { patientWith } from "./fixtures.test-support.js";
import { LEAD_OFF_DELAY_MS, leadOffTextsOf, sameLeadOffText } from "./lead-off-texts.js";

import type { CableHistory } from "./lead-off-texts.js";

const SEEN: CableHistory = { limbSeen: true, chestSeen: false };

function attachments(
  set: EcgLeadSet,
  off: readonly ElectrodeId[] = [],
): ReturnType<typeof patientWith>["attachments"] {
  return patientWith({ attachments: { ecgLeads: { set, off: [...off] } } }).attachments;
}

describe("the lead-off texts", () => {
  it("C3-ECG-019 shows no text before the 4-pole cable has delivered a valid ECG (OQ-596)", () => {
    const never: CableHistory = { limbSeen: false, chestSeen: false };
    expect(leadOffTextsOf(attachments("limb5", ["RA"]), never, "code1")).toEqual([]);
    expect(leadOffTextsOf(attachments("none"), never, "code1")).toEqual([]);
  });

  it("C3-ECG-030 treats N as on with limb3: it gives no text for the neutral electrode", () => {
    expect(leadOffTextsOf(attachments("limb3", ["RL"]), SEEN, "code1")).toEqual([]);
    expect(leadOffTextsOf(attachments("limb5", ["RL"]), SEEN, "code1")).toEqual([
      { key: "ecgElectrodeLoose", electrode: "N" },
    ]);
  });

  it("C3-ECG-019 names the electrode in `ECG electrode <X> loose` with the letters of the colour code (C3-ECG-031)", () => {
    expect(leadOffTextsOf(attachments("limb5", ["RA"]), SEEN, "code1")).toEqual([
      { key: "ecgElectrodeLoose", electrode: "R" },
    ]);
    expect(leadOffTextsOf(attachments("limb5", ["RA"]), SEEN, "code2")).toEqual([
      { key: "ecgElectrodeLoose", electrode: "RA" },
    ]);
    expect(leadOffTextsOf(attachments("twelveLead", ["V2"]), SEEN, "code1")).toEqual([
      { key: "ecgElectrodeLoose", electrode: "V2" },
    ]);
  });

  it("C3-ECG-019 shows `ECG electrodes loose` for two or more electrodes and nothing for none", () => {
    expect(leadOffTextsOf(attachments("limb5", ["RA", "LL"]), SEEN, "code1")).toEqual([
      { key: "ecgElectrodesLoose", electrode: "" },
    ]);
    expect(leadOffTextsOf(attachments("limb5"), SEEN, "code1")).toEqual([]);
  });

  it("C3-ECG-019 shows `ECG cable (4-pole) loose` instead of the electrode texts when the lead set becomes none", () => {
    expect(leadOffTextsOf(attachments("none", ["RA"]), SEEN, "code1")).toEqual([
      { key: "ecgCable4Loose", electrode: "" },
    ]);
  });

  it("C3-ECG-019 OQ-679 shows `ECG cable (6-pole) loose` when the lead set falls from twelveLead to a limb set after a valid chest lead", () => {
    const withChest: CableHistory = { limbSeen: true, chestSeen: true };
    expect(leadOffTextsOf(attachments("limb5"), withChest, "code1")).toEqual([
      { key: "ecgCable6Loose", electrode: "" },
    ]);
    expect(leadOffTextsOf(attachments("twelveLead"), withChest, "code1")).toEqual([]);
    expect(leadOffTextsOf(attachments("limb5", ["LA"]), withChest, "code1")).toEqual([
      { key: "ecgElectrodeLoose", electrode: "L" },
      { key: "ecgCable6Loose", electrode: "" },
    ]);
  });

  it("C3-ECG-019 OQ-587 shows a text 1 s after its condition started", () => {
    expect(LEAD_OFF_DELAY_MS).toBe(1000);
  });

  it("C3-ECG-019 tells two texts apart by key and electrode", () => {
    const first = { key: "ecgElectrodeLoose", electrode: "R" } as const;
    expect(sameLeadOffText(first, { key: "ecgElectrodeLoose", electrode: "R" })).toBe(true);
    expect(sameLeadOffText(first, { key: "ecgElectrodeLoose", electrode: "L" })).toBe(false);
    expect(sameLeadOffText(first, { key: "ecgElectrodesLoose", electrode: "" })).toBe(false);
  });
});
