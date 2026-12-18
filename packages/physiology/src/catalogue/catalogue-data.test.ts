import { describe, expect, it } from "vitest";

import { createPatientCatalogue } from "./create-patient-catalogue.js";
import { GENERATOR_IDS } from "./generator-params.js";

import type { CataloguePreset, CatalogueRhythm } from "./index.js";

/** The 19 base rhythms of docs/architecture/physiology.md, as catalogue ids. */
const BASE_RHYTHMS = [
  "sinus",
  "atrial-fibrillation",
  "atrial-flutter",
  "svt",
  "junctional",
  "vt-pulse",
  "vt-pulseless",
  "polymorphic-vt",
  "vf",
  "vf-coarse",
  "vf-fine",
  "bundle-branch-block",
  "av-block-1",
  "av-block-2-mobitz-1",
  "av-block-2-mobitz-2",
  "av-block-3",
  "asystole",
  "pea",
  "idioventricular",
] as const;

const catalogue = createPatientCatalogue();

function rhythmById(id: string): CatalogueRhythm {
  const rhythm = catalogue.rhythms.find((entry) => entry.id === id);
  if (rhythm === undefined) {
    throw new Error(`rhythm ${id} is not in the catalogue`);
  }
  return rhythm;
}

function presetById(id: string): CataloguePreset {
  const preset = catalogue.presets.find((entry) => entry.id === id);
  if (preset === undefined) {
    throw new Error(`preset ${id} is not in the catalogue`);
  }
  return preset;
}

/** The decision of L15-AED-040 to L15-AED-044 with the OQ-047 working default (test oracle, not product code). */
function decisionOf(rhythm: CatalogueRhythm): "shock" | "intermediate" | "noShock" {
  const { peakToPeakMv, rateBpm, qrsMs } = rhythm.shockAdvisory;
  if (rhythm.generator.id === "fibrillation") {
    return peakToPeakMv >= 0.2 ? "shock" : "intermediate";
  }
  if (rateBpm >= 120 && qrsMs >= 160) {
    return "shock";
  }
  return "noShock";
}

describe("the rhythm catalogue", () => {
  it("has every base rhythm of docs/architecture/physiology.md", () => {
    const ids = catalogue.rhythms.map((rhythm) => String(rhythm.id));

    for (const base of BASE_RHYTHMS) {
      expect(ids).toContain(base);
    }
  });

  it("has exactly the 23 rhythms of the catalogue, in kebab-case, and nothing else", () => {
    expect(catalogue.rhythms.map((rhythm) => String(rhythm.id)).sort()).toEqual(
      [
        ...BASE_RHYTHMS,
        "sinus-bradycardia",
        "sinus-tachycardia",
        "paced",
        "right-bundle-branch-block",
      ].sort(),
    );
    expect(catalogue.rhythms).toHaveLength(23);
  });

  it("makes every rhythm selectable except paced", () => {
    const unselectable = catalogue.rhythms.filter((rhythm) => !rhythm.selectable);

    expect(unselectable.map((rhythm) => rhythm.id)).toEqual(["paced"]);
  });

  it("uses every generator of the table and no other", () => {
    const used = new Set(catalogue.rhythms.map((rhythm) => String(rhythm.generator.id)));

    expect([...used].sort()).toEqual([...GENERATOR_IDS].sort());
  });

  it("gives each rhythm a label key in the rhythm group and a default rate inside its range", () => {
    for (const rhythm of catalogue.rhythms) {
      expect(rhythm.labelKey.startsWith("physiology.rhythm.")).toBe(true);
      if (rhythm.defaultRateBpm !== null && rhythm.rateRange !== null) {
        expect(rhythm.defaultRateBpm).toBeGreaterThanOrEqual(rhythm.rateRange.minBpm);
        expect(rhythm.defaultRateBpm).toBeLessThanOrEqual(rhythm.rateRange.maxBpm);
      }
    }
  });

  it("has no rate for asystole only", () => {
    const withoutRate = catalogue.rhythms.filter((rhythm) => rhythm.defaultRateBpm === null);

    expect(withoutRate.map((rhythm) => rhythm.id)).toEqual(["asystole"]);
  });

  it("keeps the sinus rhythms in their textbook rate bands", () => {
    expect(rhythmById("sinus").rateRange).toEqual({ minBpm: 60, maxBpm: 100 });
    expect(rhythmById("sinus-bradycardia").rateRange).toEqual({ minBpm: 30, maxBpm: 59 });
    expect(rhythmById("sinus-tachycardia").rateRange).toEqual({ minBpm: 101, maxBpm: 180 });
  });

  it("keeps narrow-complex rhythms under 120 ms and wide-complex rhythms at 120 ms or more", () => {
    const narrow = [
      "sinus",
      "sinus-bradycardia",
      "sinus-tachycardia",
      "atrial-fibrillation",
      "atrial-flutter",
      "svt",
      "junctional",
      "av-block-1",
      "av-block-2-mobitz-1",
      "pea",
    ];
    const wide = [
      "vt-pulse",
      "vt-pulseless",
      "polymorphic-vt",
      "bundle-branch-block",
      "right-bundle-branch-block",
      "av-block-2-mobitz-2",
      "av-block-3",
      "idioventricular",
      "paced",
    ];

    for (const id of narrow) {
      expect(rhythmById(id).shockAdvisory.qrsMs).toBeLessThan(120);
    }
    for (const id of wide) {
      expect(rhythmById(id).shockAdvisory.qrsMs).toBeGreaterThanOrEqual(120);
    }
  });

  it("defines the right bundle-branch block after the left one with its own morphology and the data of the left block", () => {
    const ids = catalogue.rhythms.map((rhythm) => String(rhythm.id));
    const right = rhythmById("right-bundle-branch-block");
    const left = rhythmById("bundle-branch-block");

    expect(ids.indexOf("right-bundle-branch-block")).toBe(ids.indexOf("bundle-branch-block") + 1);
    expect(right.labelKey).toBe("physiology.rhythm.rightBundleBranchBlock");
    expect(right.category).toBe("perfusing");
    expect(right.defaultRateBpm).toBe(80);
    expect(right.rateRange).toEqual({ minBpm: 60, maxBpm: 100 });
    expect(right.defaultAmplitudeMv).toBe(1);
    expect(right.generator.id).toBe("sinus");
    expect(right.generator.params).toEqual({
      prMs: 160,
      qrsMs: 130,
      rateVariability: 0.02,
      morphology: "right-bundle-branch-block",
    });
    expect(right.shockAdvisory).toEqual({
      peakToPeakMv: 1,
      rateBpm: 80,
      qrsMs: 130,
      pulseless: false,
    });
    expect(right.defaultVitals).toEqual(left.defaultVitals);
    expect(right.selectable).toBe(true);
    expect(left.generator.params["morphology"]).toBe("bundle-branch-block");
    expect(decisionOf(right)).toBe("noShock");
  });

  it("has a descriptor whose rate is the default rate and whose QRS is the generator's QRS", () => {
    for (const rhythm of catalogue.rhythms) {
      expect(rhythm.shockAdvisory.rateBpm).toBe(rhythm.defaultRateBpm ?? 0);
      const qrsMs = rhythm.generator.params["qrsMs"];
      if (qrsMs !== undefined) {
        expect(rhythm.shockAdvisory.qrsMs).toBe(qrsMs);
      }
    }
  });

  it("puts the first-degree block above 200 ms PR and keeps the other PR intervals typical", () => {
    expect(rhythmById("av-block-1").generator.params["prMs"]).toBeGreaterThan(200);
    expect(rhythmById("sinus").generator.params["prMs"]).toBeGreaterThanOrEqual(120);
    expect(rhythmById("sinus").generator.params["prMs"]).toBeLessThanOrEqual(200);
  });

  it("marks the pulseless rhythms as pulseless in the descriptor", () => {
    const pulseless = catalogue.rhythms
      .filter((rhythm) => rhythm.shockAdvisory.pulseless)
      .map((rhythm) => String(rhythm.id))
      .sort();

    expect(pulseless).toEqual(
      ["asystole", "pea", "polymorphic-vt", "vf", "vf-coarse", "vf-fine", "vt-pulseless"].sort(),
    );
    for (const rhythm of catalogue.rhythms) {
      expect(rhythm.category === "nonPerfusing").toBe(rhythm.shockAdvisory.pulseless);
    }
  });

  it("makes exactly VT with and without a pulse and polymorphic VT shockable by rate and QRS (OQ-047)", () => {
    const shockable = catalogue.rhythms
      .filter((rhythm) => decisionOf(rhythm) === "shock" && rhythm.generator.id !== "fibrillation")
      .map((rhythm) => String(rhythm.id))
      .sort();

    expect(shockable).toEqual(["polymorphic-vt", "vt-pulse", "vt-pulseless"]);
  });

  it("makes VT with a pulse shockable by its rate and QRS: the decision looks at the ECG only", () => {
    const vt = rhythmById("vt-pulse").shockAdvisory;

    expect(vt.rateBpm).toBeGreaterThanOrEqual(120);
    expect(vt.qrsMs).toBeGreaterThanOrEqual(160);
    expect(decisionOf(rhythmById("vt-pulse"))).toBe("shock");
  });

  it("puts the VF amplitudes on the sides of the 0.20 mV and 0.08 mV thresholds", () => {
    expect(rhythmById("vf").shockAdvisory.peakToPeakMv).toBeGreaterThanOrEqual(0.2);
    expect(rhythmById("vf-coarse").shockAdvisory.peakToPeakMv).toBeGreaterThanOrEqual(0.2);
    const fine = rhythmById("vf-fine").shockAdvisory.peakToPeakMv;
    expect(fine).toBeGreaterThanOrEqual(0.08);
    expect(fine).toBeLessThan(0.2);
    expect(decisionOf(rhythmById("vf"))).toBe("shock");
    expect(decisionOf(rhythmById("vf-coarse"))).toBe("shock");
    expect(decisionOf(rhythmById("vf-fine"))).toBe("intermediate");
  });

  it("gives asystole a flat descriptor under 0.08 mV", () => {
    expect(rhythmById("asystole").shockAdvisory).toEqual({
      peakToPeakMv: 0,
      rateBpm: 0,
      qrsMs: 0,
      pulseless: true,
    });
  });

  it("keeps the fibrillation generator amplitude equal to the default amplitude and the descriptor", () => {
    for (const id of ["vf", "vf-coarse", "vf-fine"]) {
      const rhythm = rhythmById(id);
      expect(rhythm.generator.params["amplitudeMv"]).toBe(rhythm.defaultAmplitudeMv);
      expect(rhythm.shockAdvisory.peakToPeakMv).toBe(rhythm.defaultAmplitudeMv);
    }
  });

  it("takes the pacing rate range and default of the device specification for paced (L15-PAC-001)", () => {
    const paced = rhythmById("paced");

    expect(paced.rateRange).toEqual({ minBpm: 40, maxBpm: 170 });
    expect(paced.defaultRateBpm).toBe(60);
  });

  it("gives perfusing rhythms the Normal vitals and non-perfusing rhythms zeros", () => {
    for (const rhythm of catalogue.rhythms) {
      if (rhythm.category === "perfusing") {
        expect(rhythm.defaultVitals).toEqual({
          spo2: 98,
          systolic: 120,
          diastolic: 80,
          etco2: 38,
          rr: 16,
        });
      } else {
        const { hr, ...others } = rhythm.defaultVitals;
        expect(Object.values(others).every((value) => value === 0)).toBe(true);
        expect(hr).toBe(rhythm.id === "pea" ? 80 : 0);
      }
    }
  });
});

describe("the preset catalogue", () => {
  const ZEROS = { hr: 0, spo2: 0, etco2: 0, rr: 0, systolic: 0, diastolic: 0 };

  it("has the six quick presets and the two trend presets of the parity document", () => {
    expect(catalogue.presets.map((preset) => String(preset.id))).toEqual([
      "normal",
      "pea",
      "pvt",
      "vf",
      "asystole",
      "rosc",
      "worsening",
      "improving",
    ]);
  });

  it("gives Normal sinus 80, SpO2 98, EtCO2 38, RR 16, 120/80", () => {
    const preset = presetById("normal");

    expect(preset.rhythmId).toBe("sinus");
    expect(preset.rateBpm).toBe(80);
    expect(preset.vitals).toEqual({
      hr: 80,
      spo2: 98,
      etco2: 38,
      rr: 16,
      systolic: 120,
      diastolic: 80,
    });
  });

  it("gives PEA an organised rhythm at 80 and everything else 0", () => {
    const preset = presetById("pea");

    expect(preset.rhythmId).toBe("pea");
    expect(preset.rateBpm).toBe(80);
    expect(preset.vitals).toEqual({ ...ZEROS, hr: 80 });
  });

  it("gives pVT, VF and asystole their rhythm and all vitals 0", () => {
    expect(presetById("pvt")).toMatchObject({ rhythmId: "vt-pulseless", vitals: ZEROS });
    expect(presetById("vf")).toMatchObject({ rhythmId: "vf", vitals: ZEROS });
    expect(presetById("asystole")).toMatchObject({ rhythmId: "asystole", vitals: ZEROS });
  });

  it("gives ROSC sinus 100, SpO2 92, EtCO2 35, RR 20, 90/60", () => {
    const preset = presetById("rosc");

    expect(preset.rhythmId).toBe("sinus");
    expect(preset.rateBpm).toBe(100);
    expect(preset.vitals).toEqual({
      hr: 100,
      spo2: 92,
      etco2: 35,
      rr: 20,
      systolic: 90,
      diastolic: 60,
    });
  });

  it("gives Worsening and Improving the steps HR 5, RR 2, BP 5 and no rhythm", () => {
    const worsening = presetById("worsening");
    const improving = presetById("improving");

    expect(worsening.rhythmId).toBeUndefined();
    expect(worsening.vitalSteps).toEqual({ hr: 5, rr: 2, systolic: -5, diastolic: -5 });
    expect(improving.rhythmId).toBeUndefined();
    expect(improving.vitalSteps).toEqual({ hr: -5, rr: -2, systolic: 5, diastolic: 5 });
  });

  it("keeps the trend steps opposite and equal in size", () => {
    const worsening = presetById("worsening").vitalSteps ?? {};
    const improving = presetById("improving").vitalSteps ?? {};

    expect(Object.keys(improving).sort()).toEqual(Object.keys(worsening).sort());
    expect(improving.hr).toBe(-(worsening.hr ?? Number.NaN));
    expect(improving.rr).toBe(-(worsening.rr ?? Number.NaN));
    expect(improving.systolic).toBe(-(worsening.systolic ?? Number.NaN));
    expect(improving.diastolic).toBe(-(worsening.diastolic ?? Number.NaN));
  });
});
