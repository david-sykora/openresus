import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import {
  ECG_FILTERS,
  GAIN_ORDER,
  ecg1ChoicesOf,
  ecg2ChoicesOf,
  enteringMode,
  filterOf,
  initialEcgSettings,
  leavingMode,
  nextGainOf,
  notchShown,
  withEcg1,
  withEcg2,
  withFilter,
  withLeadSet,
  withNextLead,
} from "./ecg-settings.js";

import type { EcgSettings } from "./ecg-settings.js";

/** The factory ECG settings with changes. */
function settings(change: Partial<EcgSettings> = {}): EcgSettings {
  return { ...initialEcgSettings(monitorD3FactoryProfile), ...change };
}

describe("MonitorD3 ECG settings at a switch-on", () => {
  it("D3-SET-100 D3-SET-101 D3-SET-102 D3-SET-103 D3-SET-104 the factory profile gives 3-Lead, ECG1 II, ECG2 V, gain X 1, sweep 25 mm/s", () => {
    const ecg = settings();
    expect(ecg).toMatchObject({
      leadSet: "threeLead",
      ecg1: "II",
      ecg2: "V",
      gain1: "x1",
      sweepMmPerS: 25,
    });
    expect(ecg.ecg1Saved).toBeUndefined();
  });

  it("D3-SET-105 D3-SET-106 D3-SET-107 D3-SET-108 D3-SET-109 the factory profile gives bandwidth Therapy, QRS Volume 2, Paced No, Arrhythmia Off; the notch is on", () => {
    expect(settings()).toMatchObject({
      filter: "therapy",
      qrsVolume: 2,
      paced: false,
      arrhythmia: false,
      notchOn: true,
    });
  });

  it("D3-SET-110 D3-SET-111 D3-SET-112 D3-SET-113 D3-SET-114 D3-SET-115 D3-SET-116 the thresholds start from the profile", () => {
    expect(settings().thresholds).toEqual({
      asystoleDelayS: 5,
      vtachRateBpm: 130,
      vbrdRateBpm: 40,
      extremeTachyAduBpm: 160,
      extremeTachyPedBpm: 180,
      extremeBradyAduBpm: 35,
      extremeBradyPedBpm: 50,
    });
  });

  it("D3-ECG-023 ECG1 starts with ecg.gain of the profile, ECG2 with X 1, whatever the profile says", () => {
    const profile: MonitorD3SetupProfile = {
      ...monitorD3FactoryProfile,
      ecg: { ...monitorD3FactoryProfile.ecg, gain: "x4" },
    };
    expect(initialEcgSettings(profile)).toMatchObject({ gain1: "x4", gain2: "x1" });
  });
});

describe("MonitorD3 ECG1 choices and the lead key", () => {
  it("D3-ECG-005 D3-ECG-006 Monitor and Manual Defib offer the cable leads then Pads; Pacer the cable leads only; AED none", () => {
    expect(ecg1ChoicesOf("threeLead", "monitor")).toEqual(["I", "II", "III", "pads"]);
    expect(ecg1ChoicesOf("fiveLead", "manual")).toEqual([
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "V",
      "pads",
    ]);
    expect(ecg1ChoicesOf("threeLead", "pacer")).toEqual(["I", "II", "III"]);
    expect(ecg1ChoicesOf("fiveLead", "aed")).toEqual([]);
  });

  it("D3-ECG-007 EC01 each press selects the next choice and wraps after the last", () => {
    let ecg = settings({ ecg1: "I" });
    const seen: string[] = [];
    for (let press = 0; press < 5; press += 1) {
      ecg = withNextLead(ecg, "monitor");
      seen.push(ecg.ecg1);
    }
    expect(seen).toEqual(["II", "III", "pads", "I", "II"]);
  });

  it("D3-ECG-007 in Pacer mode the key wraps among the cable leads and never selects Pads; in AED mode it changes nothing", () => {
    const pacer = settings({ ecg1: "III" });
    expect(withNextLead(pacer, "pacer").ecg1).toBe("I");
    const aed = settings({ ecg1: "pads" });
    expect(withNextLead(aed, "aed")).toBe(aed);
  });

  it("D3-ECG-007 with 5-Lead the order is I, II, III, aVR, aVL, aVF, V, Pads", () => {
    let ecg = settings({ leadSet: "fiveLead", ecg1: "aVF", ecg2: "I" });
    ecg = withNextLead(ecg, "monitor");
    expect(ecg.ecg1).toBe("V");
    ecg = withNextLead(ecg, "monitor");
    expect(ecg.ecg1).toBe("pads");
  });
});

describe("MonitorD3 ECG1 and ECG2 swap rules", () => {
  it("D3-ECG-010 ECG2 offers the cable leads except the ECG1 lead", () => {
    const ecg = settings({ leadSet: "fiveLead", ecg1: "II", ecg2: "V" });
    expect(ecg2ChoicesOf(ecg)).toEqual(["I", "III", "aVR", "aVL", "aVF", "V"]);
  });

  it("D3-ECG-010 ECG2 is changed by the knob only to a lead other than ECG1, and does not exist with 3-Lead", () => {
    const five = settings({ leadSet: "fiveLead", ecg1: "II", ecg2: "V" });
    expect(withEcg2(five, "aVR").ecg2).toBe("aVR");
    expect(withEcg2(five, "II")).toBe(five);
    const three = settings();
    expect(withEcg2(three, "I")).toBe(three);
  });

  it("D3-ECG-011 ECG1 set to the ECG2 lead swaps them", () => {
    const ecg = withEcg1(settings({ leadSet: "fiveLead", ecg1: "II", ecg2: "V" }), "V");
    expect(ecg).toMatchObject({ ecg1: "V", ecg2: "II" });
  });

  it("D3-ECG-011 from Pads ECG2 takes the first cable lead not used by ECG1", () => {
    const ecg = withEcg1(settings({ leadSet: "fiveLead", ecg1: "pads", ecg2: "I" }), "I");
    expect(ecg).toMatchObject({ ecg1: "I", ecg2: "II" });
    const again = withEcg1(settings({ leadSet: "fiveLead", ecg1: "pads", ecg2: "II" }), "II");
    expect(again).toMatchObject({ ecg1: "II", ecg2: "I" });
  });

  it("D3-ECG-011 an ECG1 choice that is not the ECG2 lead changes only ECG1; the same choice changes nothing", () => {
    const ecg = settings({ leadSet: "fiveLead", ecg1: "II", ecg2: "V" });
    expect(withEcg1(ecg, "III")).toMatchObject({ ecg1: "III", ecg2: "V" });
    expect(withEcg1(ecg, "II")).toBe(ecg);
  });
});

describe("MonitorD3 Lead Set change", () => {
  it("D3-ECG-012 from 5-Lead to 3-Lead an ECG1 lead not offered becomes II and an ECG2 lead not offered the first free lead", () => {
    const ecg = withLeadSet(settings({ leadSet: "fiveLead", ecg1: "aVR", ecg2: "V" }), "threeLead");
    expect(ecg).toMatchObject({ leadSet: "threeLead", ecg1: "II", ecg2: "I" });
  });

  it("D3-ECG-012 a lead the new set offers stays; Pads stays; ECG2 never equals ECG1", () => {
    const keeps = withLeadSet(
      settings({ leadSet: "fiveLead", ecg1: "III", ecg2: "I" }),
      "threeLead",
    );
    expect(keeps).toMatchObject({ ecg1: "III", ecg2: "I" });
    const pads = withLeadSet(
      settings({ leadSet: "fiveLead", ecg1: "pads", ecg2: "V" }),
      "threeLead",
    );
    expect(pads.ecg1).toBe("pads");
    expect(pads.ecg2).toBe("I");
    const clash = withLeadSet(
      settings({ leadSet: "fiveLead", ecg1: "aVL", ecg2: "II" }),
      "threeLead",
    );
    expect(clash).toMatchObject({ ecg1: "II", ecg2: "I" });
  });

  it("D3-ECG-012 from 3-Lead to 5-Lead nothing is taken away", () => {
    const ecg = withLeadSet(settings({ ecg1: "III", ecg2: "V" }), "fiveLead");
    expect(ecg).toMatchObject({ leadSet: "fiveLead", ecg1: "III", ecg2: "V" });
  });
});

describe("MonitorD3 ECG mode rules", () => {
  it("D3-ECG-009 EC03 entering Manual Defib sets ECG1 Pads and leaving it keeps Pads", () => {
    const manual = enteringMode(settings({ ecg1: "III" }), "manual");
    expect(manual.ecg1).toBe("pads");
    expect(leavingMode(manual, "manual").ecg1).toBe("pads");
    expect(enteringMode(manual, "monitor").ecg1).toBe("pads");
  });

  it("D3-ECG-009 EC04 entering Pacer sets lead II and leaving Pacer restores the choice in force before the entry", () => {
    const pacer = enteringMode(settings({ ecg1: "pads" }), "pacer");
    expect(pacer).toMatchObject({ ecg1: "II", ecg1Saved: "pads" });
    const back = leavingMode(pacer, "pacer");
    expect(back.ecg1).toBe("pads");
    expect(back.ecg1Saved).toBeUndefined();
  });

  it("D3-ECG-009 entering AED shows Pads and leaving AED restores the choice before AED; Monitor keeps the choice", () => {
    const aed = enteringMode(settings({ ecg1: "III" }), "aed");
    expect(aed).toMatchObject({ ecg1: "pads", ecg1Saved: "III" });
    expect(leavingMode(aed, "aed").ecg1).toBe("III");
    const kept = settings({ ecg1: "III" });
    expect(enteringMode(kept, "monitor")).toBe(kept);
    expect(leavingMode(kept, "monitor")).toBe(kept);
  });

  it("D3-ECG-009 leaving Pacer or AED without a remembered choice changes nothing", () => {
    const plain = settings();
    expect(leavingMode(plain, "pacer")).toBe(plain);
    expect(leavingMode(plain, "aed")).toBe(plain);
  });
});

describe("MonitorD3 ECG gain, filter and notch", () => {
  it("D3-ECG-022 EC11 the gain steps X 0.25, X 0.5, X 1, X 2, X 4, Auto, then X 0.25 again", () => {
    expect(GAIN_ORDER).toEqual(["x0.25", "x0.5", "x1", "x2", "x4", "auto"]);
    expect(GAIN_ORDER.map((gain) => nextGainOf(gain))).toEqual([
      "x0.5",
      "x1",
      "x2",
      "x4",
      "auto",
      "x0.25",
    ]);
  });

  it("D3-ECG-030 with a cable lead the filter is the cable setting among Monitor, Therapy, Diagnostic", () => {
    expect(ECG_FILTERS).toEqual(["monitor", "therapy", "diagnostic"]);
    expect(filterOf(settings({ filter: "monitor" }))).toBe("monitor");
    expect(filterOf(settings({ filter: "diagnostic" }))).toBe("diagnostic");
  });

  it("D3-ECG-031 with Pads the filter is always Therapy and the cable setting is kept for the next cable lead", () => {
    const pads = settings({ ecg1: "pads", filter: "diagnostic" });
    expect(filterOf(pads)).toBe("therapy");
    expect(pads.filter).toBe("diagnostic");
  });

  it("D3-ECG-033 with Monitor or Therapy the notch label is always shown", () => {
    expect(notchShown(settings({ filter: "monitor", notchOn: false }))).toBe(true);
    expect(notchShown(settings({ filter: "therapy", notchOn: false }))).toBe(true);
    expect(notchShown(settings({ ecg1: "pads", filter: "diagnostic", notchOn: false }))).toBe(true);
  });

  it("D3-ECG-034 with Diagnostic the notch is on each time Diagnostic is chosen and its label shows only while on", () => {
    const first = withFilter(settings(), "diagnostic");
    expect(first.notchOn).toBe(true);
    const off = { ...first, notchOn: false };
    expect(notchShown(off)).toBe(false);
    expect(withFilter(off, "monitor").filter).toBe("monitor");
    expect(withFilter(withFilter(off, "monitor"), "diagnostic").notchOn).toBe(true);
    expect(withFilter(off, "diagnostic").notchOn).toBe(false);
  });
});
