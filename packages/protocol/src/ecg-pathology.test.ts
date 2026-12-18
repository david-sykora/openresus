import { describe, expect, expectTypeOf, it } from "vitest";

import {
  DEFAULT_ECG_PATHOLOGY_STAGE,
  ECG_PATHOLOGY_PRESETS,
  EcgPathologyPresetSchema,
  EcgPathologySchema,
  EcgPathologyStageSchema,
  EcgPathologyValueSchema,
  NO_ECG_PATHOLOGY,
  STEMI_PRESETS,
  isStemiPreset,
  isValidEcgPathologyValue,
} from "./ecg-pathology.js";

import type {
  EcgPathologyPresetId,
  EcgPathologyPresetInfo,
  EcgPathologyStRange,
  EcgPathologyValue,
} from "./ecg-pathology.js";

const PRESET_IDS = [
  "stemiProximalLad",
  "stemiAnteroseptal",
  "stemiAnterolateral",
  "stemiHighLateral",
  "stemiInferiorRca",
  "stemiInferiorRcaRv",
  "stemiInferolateralLcx",
  "stemiPosterior",
  "deWinter",
  "hyperacuteT",
  "wellensA",
  "wellensB",
  "nsteLateral",
  "nsteInferior",
  "diffuseSubendocardial",
] as const;

const FIXED_PRESETS = ["hyperacuteT", "wellensA", "wellensB"] as const;

function accepts(value: unknown): boolean {
  return EcgPathologyValueSchema.safeParse(value).success;
}

function stemi(stMm: unknown): unknown {
  return { preset: "stemiProximalLad", stMm, stage: "acute" };
}

const INFO: ReadonlyMap<string, EcgPathologyPresetInfo> = new Map(
  Object.entries(ECG_PATHOLOGY_PRESETS),
);

function infoOf(id: EcgPathologyPresetId): EcgPathologyPresetInfo {
  const info = INFO.get(id);
  if (info === undefined) {
    throw new Error(`${id} is not a preset`);
  }
  return info;
}

function rangeOf(id: EcgPathologyPresetId): EcgPathologyStRange {
  const range = infoOf(id).st;
  if (range === null) {
    throw new Error(`${id} has no ST range`);
  }
  return range;
}

function rangedPresets(): readonly EcgPathologyPresetId[] {
  return PRESET_IDS.filter((id) => infoOf(id).st !== null);
}

describe("the preset and stage schemas", () => {
  it("lists none and the fifteen preset ids in the order of the preset data", () => {
    expect(EcgPathologyPresetSchema.options).toEqual(["none", ...PRESET_IDS]);
    expect(Object.keys(ECG_PATHOLOGY_PRESETS)).toEqual([...PRESET_IDS]);
  });

  it("lists the five stages and defaults to acute", () => {
    expect(EcgPathologyStageSchema.options).toEqual([
      "hyperacute",
      "acute",
      "evolved",
      "old",
      "reperfused",
    ]);
    expect(DEFAULT_ECG_PATHOLOGY_STAGE).toBe("acute");
  });

  it.each([
    ["stemiProximalLad", "stemi", "V3", 4.5, 0.5, 10, "elevation"],
    ["stemiAnteroseptal", "stemi", "V2", 3.5, 0.5, 10, "elevation"],
    ["stemiAnterolateral", "stemi", "V3", 3, 0.5, 10, "elevation"],
    ["stemiHighLateral", "stemi", "aVL", 1.5, 0.5, 10, "elevation"],
    ["stemiInferiorRca", "stemi", "III", 2, 0.5, 10, "elevation"],
    ["stemiInferiorRcaRv", "stemi", "III", 2.5, 0.5, 10, "elevation"],
    ["stemiInferolateralLcx", "stemi", "II", 1.5, 0.5, 10, "elevation"],
    ["stemiPosterior", "stemi", "V2", 2, 0.5, 10, "depression"],
    ["deWinter", "equivalent", "V3", 2, 0.5, 5, "depression"],
    ["nsteLateral", "nste", "V5", 1.5, 0.5, 2, "depression"],
    ["nsteInferior", "nste", "aVF", 1, 0.5, 5, "depression"],
    ["diffuseSubendocardial", "nste", "V5", 2.5, 0.5, 5, "depression"],
  ] as const)(
    "%s is group %s, reference lead %s, default %s, step %s, maximum %s, %s",
    (id, group, referenceLead, defaultMm, stepMm, maxMm, direction) => {
      expect(infoOf(id)).toEqual({
        group,
        referenceLead,
        st: { defaultMm, minMm: 0.5, maxMm, stepMm, direction },
      });
    },
  );

  it.each(FIXED_PRESETS)("%s is a fixed preset of group equivalent in V2 without ST", (id) => {
    expect(infoOf(id)).toEqual({
      group: "equivalent",
      referenceLead: "V2",
      st: null,
    });
  });

  it("STEMI_PRESETS are exactly the eight presets of group stemi", () => {
    expect(STEMI_PRESETS).toEqual(PRESET_IDS.filter((id) => infoOf(id).group === "stemi"));
    expect(STEMI_PRESETS).toHaveLength(8);
    expect(PRESET_IDS.filter((id) => isStemiPreset(id))).toEqual([...STEMI_PRESETS]);
    expect(isStemiPreset("none")).toBe(false);
  });

  it("every default is within its range and on its step grid", () => {
    for (const id of rangedPresets()) {
      const range = rangeOf(id);
      expect(range.defaultMm).toBeGreaterThanOrEqual(range.minMm);
      expect(range.defaultMm).toBeLessThanOrEqual(range.maxMm);
      expect(
        isValidEcgPathologyValue({
          preset: id,
          stMm: range.defaultMm,
          stage: isStemiPreset(id) ? DEFAULT_ECG_PATHOLOGY_STAGE : null,
        }),
      ).toBe(true);
    }
  });
});

describe("EcgPathologyValueSchema", () => {
  it("PX-02 accepts none with neither an ST value nor a stage", () => {
    expect(accepts({ preset: "none", stMm: null, stage: null })).toBe(true);
  });

  it.each(STEMI_PRESETS)("PX-02 accepts %s with its default ST value and every stage", (id) => {
    const range = rangeOf(id);
    for (const stage of EcgPathologyStageSchema.options) {
      expect(accepts({ preset: id, stMm: range.defaultMm, stage })).toBe(true);
    }
  });

  it.each(["deWinter", "nsteLateral", "nsteInferior", "diffuseSubendocardial"] as const)(
    "PX-02 accepts %s with its default ST value and no stage",
    (id) => {
      expect(accepts({ preset: id, stMm: rangeOf(id).defaultMm, stage: null })).toBe(true);
    },
  );

  it.each(FIXED_PRESETS)("PX-02 accepts the fixed preset %s without ST and stage", (id) => {
    expect(accepts({ preset: id, stMm: null, stage: null })).toBe(true);
  });

  it.each(rangedPresets())("PX-02 %s: boundaries min, max, min - step and max + step", (id) => {
    const range = rangeOf(id);
    const stage = isStemiPreset(id) ? "acute" : null;
    const value = (stMm: number): unknown => ({ preset: id, stMm, stage });

    expect(accepts(value(range.minMm))).toBe(true);
    expect(accepts(value(range.maxMm))).toBe(true);
    expect(accepts(value(range.minMm - range.stepMm))).toBe(false);
    expect(accepts(value(range.maxMm + range.stepMm))).toBe(false);
  });

  it("PX-02 refuses an ST value off the step grid, such as 0.25 steps", () => {
    for (const stMm of [0.25, 0.75, 4.25, 4.51, 9.99, 5.0000001]) {
      expect(accepts(stemi(stMm))).toBe(false);
    }
  });

  it("PX-02 accepts a step-grid value that carries floating-point noise", () => {
    expect(accepts(stemi(0.5 + 0.5e-12))).toBe(true);
    expect(accepts(stemi(3 + 3 * Number.EPSILON))).toBe(true);
  });

  it("PX-02 refuses a missing ST value for a preset with an ST range", () => {
    expect(accepts(stemi(null))).toBe(false);
    expect(accepts({ preset: "deWinter", stMm: null, stage: null })).toBe(false);
  });

  it("PX-02 refuses an ST value for none and for a fixed preset", () => {
    expect(accepts({ preset: "none", stMm: 0, stage: null })).toBe(false);
    expect(accepts({ preset: "none", stMm: 1, stage: null })).toBe(false);
    for (const preset of FIXED_PRESETS) {
      expect(accepts({ preset, stMm: 0, stage: null })).toBe(false);
      expect(accepts({ preset, stMm: 1, stage: null })).toBe(false);
    }
  });

  it("PX-02 refuses a missing stage for a STEMI preset", () => {
    for (const preset of STEMI_PRESETS) {
      expect(accepts({ preset, stMm: rangeOf(preset).defaultMm, stage: null })).toBe(false);
    }
  });

  it("PX-02 refuses a stage for none and for every preset that is not a STEMI preset", () => {
    expect(accepts({ preset: "none", stMm: null, stage: "acute" })).toBe(false);
    for (const preset of PRESET_IDS.filter((id) => !isStemiPreset(id))) {
      const stMm = infoOf(preset).st?.defaultMm ?? null;
      expect(accepts({ preset, stMm, stage: "acute" })).toBe(false);
    }
  });

  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["a string", "4.5"],
    ["undefined", undefined],
  ])("PX-02 refuses %s as the ST value", (_label, stMm) => {
    expect(accepts(stemi(stMm))).toBe(false);
  });

  it("PX-02 refuses a missing field, an unknown preset or stage and an extra field", () => {
    expect(accepts({ stMm: null, stage: null })).toBe(false);
    expect(accepts({ preset: "none", stage: null })).toBe(false);
    expect(accepts({ preset: "none", stMm: null })).toBe(false);
    expect(accepts({ preset: "stemiLateral", stMm: 2, stage: "acute" })).toBe(false);
    expect(accepts({ preset: "stemiProximalLad", stMm: 2, stage: "late" })).toBe(false);
    expect(accepts({ preset: "none", stMm: null, stage: null, sinceMs: 0 })).toBe(false);
    expect(accepts(null)).toBe(false);
    expect(accepts("none")).toBe(false);
  });

  it("PX-02 infers the value type from the schema", () => {
    expectTypeOf<EcgPathologyValue["stMm"]>().toEqualTypeOf<number | null>();
    expectTypeOf<EcgPathologyValue["preset"]>().toEqualTypeOf<
      (typeof EcgPathologyPresetSchema.options)[number]
    >();
  });
});

describe("EcgPathologySchema", () => {
  it("NO_ECG_PATHOLOGY is the initial value and parses", () => {
    expect(EcgPathologySchema.parse(NO_ECG_PATHOLOGY)).toEqual(NO_ECG_PATHOLOGY);
    expect(NO_ECG_PATHOLOGY.sinceMs).toBe(0);
  });

  it("NO_ECG_PATHOLOGY is frozen, as it is shared by every new patient", () => {
    expect(Object.isFrozen(NO_ECG_PATHOLOGY)).toBe(true);
    expect(Object.isFrozen(NO_ECG_PATHOLOGY.previous)).toBe(true);
  });

  it("applies the rules of PX-02 to the value and to the previous value", () => {
    const broken = { preset: "stemiProximalLad", stMm: 4.25, stage: "acute" };

    expect(
      EcgPathologySchema.safeParse({ ...broken, sinceMs: 0, previous: NO_ECG_PATHOLOGY.previous })
        .success,
    ).toBe(false);
    expect(EcgPathologySchema.safeParse({ ...NO_ECG_PATHOLOGY, previous: broken }).success).toBe(
      false,
    );
  });

  it("previous holds the three fields only, not a nested history", () => {
    expect(
      EcgPathologySchema.safeParse({ ...NO_ECG_PATHOLOGY, previous: NO_ECG_PATHOLOGY }).success,
    ).toBe(false);
  });
});
