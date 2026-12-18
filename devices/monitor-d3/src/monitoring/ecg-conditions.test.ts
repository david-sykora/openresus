import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { EcgLeads } from "@openresus/protocol";

import { ecgConditionsOf } from "./ecg-conditions.js";
import { initialEcgSettings } from "./ecg-settings.js";

import type { EcgSettings } from "./ecg-settings.js";

/** The sources with a cable and the pads state. */
function sources(
  leads: EcgLeads,
  pads = false,
  therapyCable = false,
): Parameters<typeof ecgConditionsOf>[0] {
  return { leads, padsOnPatient: pads, therapyCable };
}

/** The factory ECG settings with changes. */
function settings(change: Partial<EcgSettings> = {}): EcgSettings {
  return { ...initialEcgSettings(monitorD3FactoryProfile), ...change };
}

describe("MonitorD3 lead-off and pads-off conditions", () => {
  it("D3-ECG-060 ECG1 a cable lead and not valid: the lead-off condition is active with ECG <YY> Lead Off for one electrode", () => {
    expect(ecgConditionsOf(sources({ set: "limb3", off: ["LL"] }), settings())).toEqual({
      leadOff: "ecgLlLeadOff",
      padsOff: false,
    });
  });

  it("D3-ECG-060 the condition is active also when no cable has been connected since switch-on: ECG Lead Off", () => {
    expect(ecgConditionsOf(sources({ set: "none", off: [] }), settings())).toEqual({
      leadOff: "ecgLeadOff",
      padsOff: false,
    });
  });

  it("D3-ECG-062 a lead-off condition also exists while ECG1 is valid but an electrode of the set in use is off: V off with ECG1 II and 5-Lead", () => {
    const ecg = settings({ leadSet: "fiveLead", ecg1: "II", ecg2: "V" });
    expect(ecgConditionsOf(sources({ set: "limb5", off: ["V"] }), ecg)).toEqual({
      leadOff: "ecgVLeadOff",
      padsOff: false,
    });
  });

  it("D3-ECG-064 the condition ends when the source is valid and all electrodes are on", () => {
    expect(ecgConditionsOf(sources({ set: "limb3", off: [] }), settings())).toEqual({
      leadOff: undefined,
      padsOff: false,
    });
  });

  it("D3-ECG-063 pads off: ECG1 Pads and not valid gives Pads/Paddles Off and no lead-off condition", () => {
    const ecg = settings({ ecg1: "pads" });
    expect(ecgConditionsOf(sources({ set: "limb3", off: ["RA"] }, false, true), ecg)).toEqual({
      leadOff: undefined,
      padsOff: true,
    });
    expect(ecgConditionsOf(sources({ set: "limb3", off: [] }, true, false), ecg).padsOff).toBe(
      true,
    );
  });

  it("D3-ECG-064 pads off ends in the frame the pads are on and the cable is plugged in", () => {
    const ecg = settings({ ecg1: "pads" });
    expect(ecgConditionsOf(sources({ set: "none", off: [] }, true, true), ecg).padsOff).toBe(false);
  });

  it("D3-ECG-060 OQ-2425 a cable electrode off does not raise lead off while ECG1 is Pads", () => {
    const ecg = settings({ ecg1: "pads" });
    expect(
      ecgConditionsOf(sources({ set: "limb3", off: ["LA"] }, true, true), ecg).leadOff,
    ).toBeUndefined();
  });
});
