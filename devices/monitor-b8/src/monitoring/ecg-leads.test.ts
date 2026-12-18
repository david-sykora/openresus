import { describe, expect, it } from "vitest";

import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import {
  anyLimbLeadValid,
  firstElectrodeOff,
  isLeadValid,
  shownLeadOf,
  validLeadsOf,
} from "./ecg-leads.js";

function leads(set: EcgLeads["set"], off: readonly ElectrodeId[] = []): EcgLeads {
  return { set, off: [...off] };
}

describe("MonitorB8 ECG lead validity", () => {
  it.each<readonly [EcgLeads["set"], readonly ElectrodeId[], readonly string[]]>([
    ["limb3", [], ["I", "II", "III"]],
    ["limb3", ["RA"], ["III"]],
    ["limb3", ["LA"], ["II"]],
    ["limb3", ["LL"], ["I"]],
    ["limb3", ["RA", "LA"], []],
    ["limb5", [], ["I", "II", "III", "aVR", "aVL", "aVF", "V1"]],
    ["limb5", ["RL"], ["I", "II", "III", "aVR", "aVL", "aVF", "V1"]],
    ["limb5", ["V"], ["I", "II", "III", "aVR", "aVL", "aVF"]],
    ["limb5", ["LL"], ["I"]],
    ["twelveLead", ["V3"], ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V4", "V5", "V6"]],
    [
      "twelveLead",
      ["RL"],
      ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"],
    ],
    ["none", [], []],
  ])(
    "B8-ECG-002 on %s with %j off the valid leads are %j; RL off removes no lead",
    (set, off, valid) => {
      expect(validLeadsOf(leads(set, off))).toEqual(valid);
    },
  );

  it("B8-ECG-002 a single lead is valid while its set offers it and none of its electrodes is off", () => {
    expect(isLeadValid(leads("limb3"), "aVL")).toBe(false);
    expect(isLeadValid(leads("limb5"), "aVL")).toBe(true);
    expect(isLeadValid(leads("limb5", ["LA"]), "aVL")).toBe(false);
  });
});

describe("MonitorB8 ECG 1 fallback", () => {
  it("B8-ECG-005 ECG 1 shows its set lead while it is valid", () => {
    expect(shownLeadOf(leads("limb5"), "aVL")).toBe("aVL");
  });

  it.each<readonly [EcgLeads["set"], readonly ElectrodeId[], string | undefined]>([
    ["limb3", ["RA"], "III"],
    ["limb3", ["LL"], "I"],
    ["limb3", ["LA"], "II"],
    ["limb5", ["LL"], "I"],
    ["limb3", ["RA", "LA"], undefined],
    ["none", [], undefined],
  ])(
    "B8-ECG-005 on %s with %j off the set lead II falls back to %s (first valid of II, I, III)",
    (set, off, shown) => {
      expect(shownLeadOf(leads(set, off), "II")).toBe(shown);
    },
  );

  it("B8-ECG-003 a setting the set does not offer keeps its value and ECG 1 shows II while it is valid", () => {
    expect(shownLeadOf(leads("limb3"), "aVL")).toBe("II");
    expect(shownLeadOf(leads("limb3", ["RA"]), "aVL")).toBe("III");
  });
});

describe("MonitorB8 lead-off texts input", () => {
  it("B8-ECG-042 a limb lead is valid while any of the six is", () => {
    expect(anyLimbLeadValid(leads("limb3", ["RA"]))).toBe(true);
    expect(anyLimbLeadValid(leads("limb3", ["RA", "LA"]))).toBe(false);
    expect(anyLimbLeadValid(leads("none"))).toBe(false);
  });

  it("B8-ECG-041 the first electrode off in the order RA, LA, LL, RL, V, V1 to V6 gives the text", () => {
    expect(firstElectrodeOff(leads("limb5", ["V", "RL", "LA"]))).toBe("LA");
    expect(firstElectrodeOff(leads("limb5", ["V", "RL"]))).toBe("RL");
    expect(firstElectrodeOff(leads("limb5", ["V"]))).toBe("V");
    expect(firstElectrodeOff(leads("twelveLead", ["V4", "V2"]))).toBe("V2");
    expect(firstElectrodeOff(leads("twelveLead"))).toBeUndefined();
  });

  it("B8-ECG-041 an electrode the cable does not have gives no text", () => {
    expect(firstElectrodeOff(leads("limb3", ["V", "RL"]))).toBeUndefined();
    expect(firstElectrodeOff(leads("none", ["RA"]))).toBeUndefined();
  });
});
