import { describe, expect, it } from "vitest";

import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import { LEAD_NAMES } from "../ecg-lead-table.js";
import {
  NO_ECG_SOURCE,
  drawnLeadOf,
  electrodesOffOf,
  isChoiceValid,
  isElectrodeOn,
  isLeadValid,
  isPadsValid,
  leadOffMessageOf,
} from "./ecg-leads.js";

import type { EcgSourceInput } from "./ecg-leads.js";

/** A cable with some electrodes off. */
function cable(set: EcgLeads["set"], off: readonly ElectrodeId[] = []): EcgLeads {
  return { set, off: [...off] };
}

describe("MonitorD3 ECG electrodes and leads", () => {
  it("D3-ECG-003 an electrode is on when the server cable supplies it and it is not in ecgLeads.off", () => {
    expect(isElectrodeOn(cable("limb3"), "RA")).toBe(true);
    expect(isElectrodeOn(cable("limb3", ["RA"]), "RA")).toBe(false);
    expect(isElectrodeOn(cable("limb3"), "LL")).toBe(true);
  });

  it("D3-ECG-003 an electrode the setting uses but the cable does not supply counts as off: RL and V with limb3, everything with none", () => {
    expect(isElectrodeOn(cable("limb3"), "RL")).toBe(false);
    expect(isElectrodeOn(cable("limb3"), "V")).toBe(false);
    for (const electrode of ["RA", "LA", "LL", "RL", "V"] as const) {
      expect(isElectrodeOn(cable("none"), electrode), electrode).toBe(false);
    }
  });

  it("D3-ECG-003 the chest electrode V1 of the 12-lead cable stands for V, also in the off list", () => {
    expect(isElectrodeOn(cable("twelveLead"), "V")).toBe(true);
    expect(isElectrodeOn(cable("twelveLead", ["V1"]), "V")).toBe(false);
    expect(isElectrodeOn(cable("limb5", ["V1"]), "V")).toBe(false);
    expect(isElectrodeOn(cable("twelveLead", ["V2"]), "V")).toBe(true);
  });

  it.each([
    ["I", ["RA"], false],
    ["I", ["LL"], true],
    ["II", ["LL"], false],
    ["II", ["LA"], true],
    ["III", ["LA"], false],
    ["III", ["RA"], true],
    ["aVR", ["LL"], false],
    ["aVL", ["RA"], false],
    ["aVF", ["LA"], false],
    ["V", ["V"], false],
    ["V", ["RL"], true],
  ] as const)(
    "D3-ECG-004 the lead %s with %j off is valid: %s (RL removes no lead)",
    (lead, off, valid) => {
      expect(isLeadValid(cable("limb5", off), lead)).toBe(valid);
    },
  );

  it("D3-ECG-004 a lead the cable cannot supply is not valid: V and the augmented leads with limb3 and none", () => {
    expect(isLeadValid(cable("limb3"), "V")).toBe(false);
    expect(isLeadValid(cable("limb3"), "aVR")).toBe(true);
    for (const lead of LEAD_NAMES) {
      expect(isLeadValid(cable("none"), lead), lead).toBe(false);
    }
  });

  it("D3-ECG-001 the Pads source is valid while the pads cable is plugged in and the pads are on the patient", () => {
    const input = (padsOnPatient: boolean, therapyCable: boolean): EcgSourceInput => ({
      ...NO_ECG_SOURCE,
      padsOnPatient,
      therapyCable,
    });
    expect(isPadsValid(input(true, true))).toBe(true);
    expect(isPadsValid(input(true, false))).toBe(false);
    expect(isPadsValid(input(false, true))).toBe(false);
    expect(isChoiceValid("pads", input(true, true))).toBe(true);
    expect(isChoiceValid("II", { ...input(true, true), leads: cable("limb3") })).toBe(true);
    expect(isChoiceValid("II", input(true, true))).toBe(false);
  });

  it("D3-ECG-001 D3-ECG-003 the pads draw lead II of the waveform engine (OQ-2422) and V draws V1", () => {
    expect(drawnLeadOf("pads")).toBe("II");
    expect(drawnLeadOf("V")).toBe("V1");
    expect(drawnLeadOf("III")).toBe("III");
  });
});

describe("MonitorD3 lead-off texts", () => {
  it.each([
    ["RA", "ecgRaLeadOff"],
    ["LA", "ecgLaLeadOff"],
    ["LL", "ecgLlLeadOff"],
    ["V", "ecgVLeadOff"],
  ] as const)(
    "D3-ECG-061 D3-MSG-019 exactly one electrode %s off with RL on gives its AHA name: %s",
    (electrode, message) => {
      expect(leadOffMessageOf(electrodesOffOf(cable("limb5", [electrode]), "fiveLead"))).toBe(
        message,
      );
    },
  );

  it("D3-ECG-061 OQ-2425 with 3-Lead RL is not part of the set in use, so one electrode off still gives its name", () => {
    expect(electrodesOffOf(cable("limb3", ["LA"]), "threeLead")).toEqual(["LA"]);
    expect(leadOffMessageOf(electrodesOffOf(cable("limb3", ["LA"]), "threeLead"))).toBe(
      "ecgLaLeadOff",
    );
  });

  it("D3-ECG-061 RL off, two or more electrodes off and the cable none give ECG Lead Off", () => {
    expect(leadOffMessageOf(electrodesOffOf(cable("limb5", ["RL"]), "fiveLead"))).toBe(
      "ecgLeadOff",
    );
    expect(leadOffMessageOf(electrodesOffOf(cable("limb5", ["RA", "LA"]), "fiveLead"))).toBe(
      "ecgLeadOff",
    );
    expect(leadOffMessageOf(electrodesOffOf(cable("limb5", ["RA", "RL"]), "fiveLead"))).toBe(
      "ecgLeadOff",
    );
    expect(electrodesOffOf(cable("none"), "threeLead")).toEqual(["RA", "LA", "LL"]);
    expect(leadOffMessageOf(electrodesOffOf(cable("none"), "threeLead"))).toBe("ecgLeadOff");
  });

  it("D3-ECG-061 no electrode off gives no off list and the 5-Lead RL missing from a limb3 cable is a second electrode off", () => {
    expect(electrodesOffOf(cable("limb5"), "fiveLead")).toEqual([]);
    expect(electrodesOffOf(cable("limb3"), "fiveLead")).toEqual(["RL", "V"]);
    expect(leadOffMessageOf([])).toBe("ecgLeadOff");
  });
});
