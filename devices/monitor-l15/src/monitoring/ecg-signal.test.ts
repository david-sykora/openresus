import { describe, expect, it } from "vitest";

import type { Attachments, EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { patientWith } from "../screen/patient.test-support.js";
import { ecgSignal } from "./ecg-signal.js";

function limbPatient(off: readonly ElectrodeId[], set: EcgLeadSet = "limb5"): Attachments {
  return patientWith({ attachments: { pads: false, ecgLeads: { set, off: [...off] } } })
    .attachments;
}

describe("L15-ECG-004 Paddles signal", () => {
  it("L15-ECG-004 is ok with the therapy electrodes on the patient", () => {
    expect(
      ecgSignal("paddles", patientWith({ attachments: { pads: true } }).attachments).kind,
    ).toBe("ok");
  });

  it("L15-ECG-004 is paddlesOff without them, also before the first snapshot", () => {
    expect(
      ecgSignal("paddles", patientWith({ attachments: { pads: false } }).attachments).kind,
    ).toBe("paddlesOff");
    expect(ecgSignal("paddles", undefined).kind).toBe("paddlesOff");
  });
});

describe("L15-ECG-005 electrodes off", () => {
  it("L15-ECG-005 names the one electrode of the lead that is off", () => {
    expect(ecgSignal("II", limbPatient(["RA"]))).toEqual({
      kind: "electrodesOff",
      offLabels: ["RA"],
    });
    expect(ecgSignal("II", limbPatient(["LL"])).offLabels).toEqual(["LL"]);
  });

  it("L15-ECG-005 lists several electrodes of the lead", () => {
    expect(ecgSignal("II", limbPatient(["RA", "LL"])).offLabels).toEqual(["RA", "LL"]);
  });

  it("L15-ECG-005 ignores an electrode the lead does not use and the reference electrode", () => {
    expect(ecgSignal("II", limbPatient(["LA"])).kind).toBe("ok");
    expect(ecgSignal("II", limbPatient(["RL"])).kind).toBe("ok");
  });

  it("L15-ECG-005 labels the chest electrode V1 for a V lead", () => {
    expect(ecgSignal("V1", limbPatient(["V"])).offLabels).toEqual(["V1"]);
  });
});

describe("L15-ECG-006 no leads", () => {
  it("L15-ECG-006 is noLeads for a limb lead with no cable and no electrodes at all", () => {
    expect(ecgSignal("II", limbPatient([], "none")).kind).toBe("noLeads");
    expect(ecgSignal("II", undefined).kind).toBe("noLeads");
  });

  it("L15-ECG-006 OQ-256 is ok for a limb lead with the therapy electrodes alone", () => {
    const pads = patientWith({
      attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
    }).attachments;
    expect(ecgSignal("II", pads).kind).toBe("ok");
  });

  it("L15-PAC-012 OQ-186 the pads cannot sense the ECG while pacing: noLeads for a limb lead with the therapy electrodes alone", () => {
    const pads = patientWith({
      attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
    }).attachments;
    expect(ecgSignal("II", pads, true).kind).toBe("noLeads");
    expect(ecgSignal("II", pads, false).kind).toBe("ok");
  });

  it("L15-PAC-012 pacing does not change a limb lead with an ECG cable or Paddles", () => {
    expect(ecgSignal("II", limbPatient([]), true).kind).toBe("ok");
    expect(ecgSignal("II", limbPatient(["RA"]), true).kind).toBe("electrodesOff");
    expect(
      ecgSignal("paddles", patientWith({ attachments: { pads: true } }).attachments, true).kind,
    ).toBe("ok");
  });
});

describe("L15-ECG-005 chest leads", () => {
  const CHEST_LEADS = ["V1", "V2", "V3", "V4", "V5", "V6"] as const;

  it("L15-ECG-005 L15-ECG-015 is ok for every chest lead of the 12-lead cable with no electrode off", () => {
    for (const lead of CHEST_LEADS) {
      expect(ecgSignal(lead, limbPatient([], "twelveLead"))).toEqual({ kind: "ok", offLabels: [] });
    }
  });

  it("L15-ECG-005 L15-ECG-015 names the chest electrode of the lead when it is off on the 12-lead cable", () => {
    for (const lead of CHEST_LEADS) {
      expect(ecgSignal(lead, limbPatient([lead], "twelveLead"))).toEqual({
        kind: "electrodesOff",
        offLabels: [lead],
      });
    }
  });

  it("L15-ECG-005 L15-ECG-015 ignores the chest electrodes of other chest leads and the reference electrode", () => {
    expect(
      ecgSignal("V3", limbPatient(["V1", "V2", "V4", "V5", "V6", "RL"], "twelveLead")).kind,
    ).toBe("ok");
  });

  it("L15-ECG-005 L15-ECG-015 names the limb electrode and the chest electrode in the cable order of the lead", () => {
    expect(ecgSignal("V4", limbPatient(["V4", "RA"], "twelveLead")).offLabels).toEqual([
      "RA",
      "V4",
    ]);
  });

  it("L15-ECG-005 L15-ECG-015 labels the single chest electrode V of the 5-wire cable V1", () => {
    expect(ecgSignal("V1", limbPatient([], "limb5")).kind).toBe("ok");
    expect(ecgSignal("V1", limbPatient(["V"], "limb5"))).toEqual({
      kind: "electrodesOff",
      offLabels: ["V1"],
    });
  });

  it("L15-ECG-005 L15-ECG-015 lets a limb electrode off take a chest lead off on both cables", () => {
    expect(ecgSignal("V2", limbPatient(["LL"], "twelveLead")).offLabels).toEqual(["LL"]);
    expect(ecgSignal("V1", limbPatient(["RA"], "limb5")).offLabels).toEqual(["RA"]);
  });

  it("L15-ECG-005 OQ-367 counts a chest lead whose electrode the cable does not have as off", () => {
    expect(ecgSignal("V3", limbPatient([], "limb5"))).toEqual({
      kind: "electrodesOff",
      offLabels: ["V3"],
    });
    expect(ecgSignal("V6", limbPatient([], "limb3")).offLabels).toEqual(["V6"]);
    expect(ecgSignal("V1", limbPatient([], "limb3")).offLabels).toEqual(["V1"]);
  });

  it("L15-ECG-005 OQ-367 names a missing chest electrode together with an electrode that is off", () => {
    expect(ecgSignal("V3", limbPatient(["RA"], "limb5")).offLabels).toEqual(["RA", "V3"]);
  });

  it("L15-ECG-006 OQ-367 leaves the rule for no ECG cable as it is for a chest lead", () => {
    expect(ecgSignal("V3", limbPatient([], "none")).kind).toBe("noLeads");
    const pads = patientWith({
      attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
    }).attachments;
    expect(ecgSignal("V3", pads).kind).toBe("ok");
    expect(ecgSignal("V3", pads, true).kind).toBe("noLeads");
  });

  it("L15-ECG-005 does not change a limb lead on any cable", () => {
    for (const set of ["limb3", "limb5", "twelveLead"] as const) {
      expect(ecgSignal("aVF", limbPatient([], set)).kind).toBe("ok");
      expect(ecgSignal("I", limbPatient(["LA"], set)).offLabels).toEqual(["LA"]);
    }
  });
});
