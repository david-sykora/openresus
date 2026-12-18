import { describe, expect, it } from "vitest";

import {
  DEFAULT_DECISION_SETTINGS,
  classifyRhythm,
  decideShock,
  isShockable,
} from "./shock-decision.js";
import {
  CATALOGUE_FIXTURES,
  fixtureOf,
  patientInRhythm,
  patientWith,
  rhythmOfFixture,
} from "./shock-fixtures.test-support.js";

import type { RhythmClass } from "./shock-decision.js";

/** The class of every rhythm of the catalogue (L15-AED-040 to L15-AED-044, OQ-047). */
const EXPECTED_CLASS: Readonly<Record<string, RhythmClass>> = {
  sinus: "nonShockable",
  "sinus-bradycardia": "nonShockable",
  "sinus-tachycardia": "nonShockable",
  "atrial-fibrillation": "nonShockable",
  "atrial-flutter": "nonShockable",
  svt: "nonShockable",
  junctional: "nonShockable",
  "vt-pulse": "shockable",
  "vt-pulseless": "shockable",
  "polymorphic-vt": "shockable",
  vf: "shockable",
  "vf-coarse": "shockable",
  "vf-fine": "intermediate",
  idioventricular: "nonShockable",
  "bundle-branch-block": "nonShockable",
  "right-bundle-branch-block": "nonShockable",
  "av-block-1": "nonShockable",
  "av-block-2-mobitz-1": "nonShockable",
  "av-block-2-mobitz-2": "nonShockable",
  "av-block-3": "nonShockable",
  asystole: "nonShockable",
  pea: "nonShockable",
  paced: "nonShockable",
};

const INTERMEDIATE_SHOCK = { intermediate: "shock" } as const;

describe("decision table", () => {
  it("L15-AED-040 L15-AED-042 L15-AED-043 L15-AED-044 the table covers every rhythm of the catalogue", () => {
    expect(CATALOGUE_FIXTURES.map((fixture) => fixture.id).sort()).toEqual(
      Object.keys(EXPECTED_CLASS).sort(),
    );
  });

  for (const fixture of CATALOGUE_FIXTURES) {
    const expected = EXPECTED_CLASS[fixture.id];

    it(`L15-AED-040 L15-AED-044 classifies ${fixture.id} as ${String(expected)}`, () => {
      const patient = patientInRhythm(fixture.id);
      expect(classifyRhythm(patient.rhythm)).toBe(expected);
    });

    it(`L15-AED-043 decides ${fixture.id} with the default scenario setting`, () => {
      const patient = patientInRhythm(fixture.id);
      const decision = decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, "auto");
      expect(decision.shock).toBe(expected === "shockable");
      expect(decision.basis).toBe(expected);
      expect(decision.overrideConsumed).toBe(false);
    });

    it(`L15-AED-043 decides ${fixture.id} when the scenario shocks intermediate rhythms`, () => {
      const patient = patientInRhythm(fixture.id);
      const decision = decideShock(patient.rhythm, patient, INTERMEDIATE_SHOCK, "auto");
      expect(decision.shock).toBe(expected !== "nonShockable");
    });
  }
});

describe("rows of the decision", () => {
  it("L15-AED-040 coarse VF of 0.20 mV is shockable and 0.19 mV is not", () => {
    const base = fixtureOf("vf");
    const coarse = patientWith({ rhythm: rhythmOfFixture({ ...base, peakToPeakMv: 0.2 }) });
    const lower = patientWith({ rhythm: rhythmOfFixture({ ...base, peakToPeakMv: 0.19 }) });
    expect(classifyRhythm(coarse.rhythm)).toBe("shockable");
    expect(classifyRhythm(lower.rhythm)).toBe("intermediate");
  });

  it("L15-AED-042 a fibrillation below 0.08 mV is asystole and not shockable", () => {
    const base = fixtureOf("vf");
    const flat = patientWith({ rhythm: rhythmOfFixture({ ...base, peakToPeakMv: 0.07 }) });
    expect(classifyRhythm(flat.rhythm)).toBe("nonShockable");
    const fine = patientWith({ rhythm: rhythmOfFixture({ ...base, peakToPeakMv: 0.08 }) });
    expect(classifyRhythm(fine.rhythm)).toBe("intermediate");
  });

  it("L15-AED-041 VT is shockable from 120 bpm and a QRS of 160 ms", () => {
    const base = fixtureOf("vt-pulseless");
    const edge = { ...base, rateBpm: 120, qrsMs: 160 };
    const shockable = patientWith({
      rhythm: rhythmOfFixture(edge),
      flags: { pulsePresent: false },
    });
    expect(classifyRhythm(shockable.rhythm)).toBe("shockable");
    for (const slower of [{ rateBpm: 119 }, { qrsMs: 159 }]) {
      const patient = patientWith({
        rhythm: rhythmOfFixture({ ...edge, ...slower }),
        flags: { pulsePresent: false },
      });
      expect(classifyRhythm(patient.rhythm)).toBe("intermediate");
    }
  });

  it("L15-AED-041 a VT with a pulse is shockable from 120 bpm: the pulse is not looked at", () => {
    const base = fixtureOf("vt-pulse");
    const decide = (rateBpm: number, pulsePresent: boolean): boolean => {
      const patient = patientWith({
        rhythm: rhythmOfFixture({ ...base, rateBpm }),
        flags: { pulsePresent },
      });
      return decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, "auto").shock;
    };

    expect(decide(150, true)).toBe(true);
    expect(decide(120, true)).toBe(true);
    expect(decide(119, true)).toBe(false);
    expect(decide(150, false)).toBe(true);
    expect(decide(119, false)).toBe(false);
  });

  it("L15-AED-044 OQ-047 polymorphic VT follows its descriptor: rate and QRS width", () => {
    const base = fixtureOf("polymorphic-vt");
    const slow = patientWith({
      rhythm: rhythmOfFixture({ ...base, rateBpm: 100 }),
      flags: { pulsePresent: false },
    });
    expect(classifyRhythm(slow.rhythm)).toBe("intermediate");
    const narrow = patientWith({
      rhythm: rhythmOfFixture({ ...base, qrsMs: 120 }),
      flags: { pulsePresent: false },
    });
    expect(classifyRhythm(narrow.rhythm)).toBe("intermediate");
  });

  it("L15-AED-046 pacemaker spikes in the rhythm do not change the decision", () => {
    const spiked = patientWith({
      rhythm: rhythmOfFixture(fixtureOf("vf"), { pacemakerSpikes: true }),
    });
    const plain = patientInRhythm("vf");
    expect(decideShock(spiked.rhythm, spiked, DEFAULT_DECISION_SETTINGS, "auto").shock).toBe(
      decideShock(plain.rhythm, plain, DEFAULT_DECISION_SETTINGS, "auto").shock,
    );
    const pacedSinus = patientWith({
      rhythm: rhythmOfFixture(fixtureOf("sinus"), { pacemakerSpikes: true }),
    });
    expect(classifyRhythm(pacedSinus.rhythm)).toBe("nonShockable");
  });
});

describe("override", () => {
  it("L15-AED-045 forceShock turns a non-shockable rhythm into a shock and is consumed", () => {
    const patient = patientInRhythm("asystole");
    expect(decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, "shock")).toEqual({
      shock: true,
      basis: "override",
      overrideConsumed: true,
    });
  });

  it("L15-AED-045 forceNoShock turns VF into no shock and is consumed", () => {
    const patient = patientInRhythm("vf");
    expect(decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, "noShock")).toEqual({
      shock: false,
      basis: "override",
      overrideConsumed: true,
    });
  });

  it("L15-AED-045 auto leaves the decision to the rhythm and consumes nothing", () => {
    const patient = patientInRhythm("vf");
    expect(decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, "auto")).toEqual({
      shock: true,
      basis: "shockable",
      overrideConsumed: false,
    });
  });
});

describe("surveillance", () => {
  it("L15-AED-072 sees VF and a fast wide VT and no other rhythm", () => {
    expect(isShockable(patientInRhythm("vf"), DEFAULT_DECISION_SETTINGS)).toBe(true);
    expect(isShockable(patientInRhythm("vt-pulseless"), DEFAULT_DECISION_SETTINGS)).toBe(true);
    expect(isShockable(patientInRhythm("vt-pulse"), DEFAULT_DECISION_SETTINGS)).toBe(true);
    expect(isShockable(patientInRhythm("sinus"), DEFAULT_DECISION_SETTINGS)).toBe(false);
    expect(isShockable(patientInRhythm("vf-fine"), DEFAULT_DECISION_SETTINGS)).toBe(false);
  });
});
