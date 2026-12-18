import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ECG_PATHOLOGY_PRESETS,
  EcgPathologyLeadSchema,
  EcgPathologyPresetSchema,
} from "@openresus/protocol";
import type { EcgPathologyPresetId, EcgPathologyPresetInfo } from "@openresus/protocol";

import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { buildLayerTable } from "./layer-build.js";
import { contextOf } from "./preset-context.test-support.js";
import { PRESET_TARGETS, parsePresetTargets, stToleranceMm } from "./preset-targets.js";
import targetsJson from "./preset-targets.json" with { type: "json" };

/**
 * The ST value of an elevation preset is the exact ST change at J of its reference
 * lead; for a depression preset it is the depth of the drawn total at J in the reference lead, which
 * lies below the ST change by the normal J level, within the ST tolerance (0.25 mm + 5 %).
 */

/** The part of a preset of the preset data that the protocol constants repeat. */
const PresetTargetSchema = z.object({
  group: z.enum(["stemi", "equivalent", "nste"]),
  referenceLead: EcgPathologyLeadSchema,
  stAdjustable: z.boolean(),
  defaultStMm: z.number().nullable(),
  stRangeMm: z.tuple([z.number(), z.number(), z.number()]).nullable(),
  stAtJMm: z.record(EcgPathologyLeadSchema, z.number()),
});

type PresetTarget = z.infer<typeof PresetTargetSchema>;

const TARGETS: ReadonlyMap<string, PresetTarget> = new Map(
  Object.entries(
    z.object({ presets: z.record(z.string(), PresetTargetSchema) }).parse(targetsJson).presets,
  ),
);
const CONSTANTS: ReadonlyMap<string, EcgPathologyPresetInfo> = new Map(
  Object.entries(ECG_PATHOLOGY_PRESETS),
);
const IDS: readonly string[] = [...TARGETS.keys()];

function targetOf(id: string): PresetTarget {
  const found = TARGETS.get(id);
  if (found === undefined) {
    throw new Error(`the preset data has no ${id}`);
  }
  return found;
}

/**
 * Whether the drawn total at J in the reference lead of a depression preset equals minus the ST
 * value within the ST tolerance.
 *
 * @param totalMm - The total ST at J in the reference lead in millimetres.
 * @param defaultMm - The default ST value of the preset in millimetres.
 * @returns `within the tolerance`, or what the miss is.
 */
function depressionMiss(totalMm: number, defaultMm: number): string {
  const missMm = Math.abs(totalMm - -defaultMm);
  const toleranceMm = stToleranceMm(PRESET_TARGETS, defaultMm);
  return missMm <= toleranceMm
    ? "within the tolerance"
    : `misses by ${missMm.toFixed(2)} mm, tolerance ${toleranceMm.toFixed(2)} mm`;
}

/** The id of a preset of the file as the engine's preset id. */
function presetIdOf(id: string): EcgPathologyPresetId {
  return EcgPathologyPresetSchema.exclude(["none"]).parse(id);
}

function constantsOf(id: string): EcgPathologyPresetInfo {
  const found = CONSTANTS.get(id);
  if (found === undefined) {
    throw new Error(`the protocol constants have no ${id}`);
  }
  return found;
}

describe("the pathology constants of protocol equal the preset data", () => {
  it("has the same preset ids in the same order", () => {
    expect([...CONSTANTS.keys()]).toEqual(IDS);
    expect(IDS).toHaveLength(15);
  });

  it.each(IDS)("%s has the group and the reference lead of the preset data", (id) => {
    expect(constantsOf(id).group).toBe(targetOf(id).group);
    expect(constantsOf(id).referenceLead).toBe(targetOf(id).referenceLead);
  });

  it.each(IDS)("%s has the default, range and step of the preset data", (id) => {
    const target = targetOf(id);
    const { st } = constantsOf(id);

    if (target.stRangeMm === null || target.defaultStMm === null) {
      expect(st).toBeNull();
      expect(target.stAdjustable).toBe(false);
      return;
    }
    const [minMm, maxMm, stepMm] = target.stRangeMm;
    expect(target.stAdjustable).toBe(true);
    expect(st).toMatchObject({ defaultMm: target.defaultStMm, minMm, maxMm, stepMm });
  });

  it("has exactly the three fixed presets without an ST value", () => {
    const fixed = IDS.filter((id) => targetOf(id).stRangeMm === null);

    expect(fixed).toEqual(["hyperacuteT", "wellensA", "wellensB"]);
    expect(IDS.filter((id) => !targetOf(id).stAdjustable)).toEqual(fixed);
    expect(IDS.filter((id) => constantsOf(id).st === null)).toEqual(fixed);
  });

  it.each(IDS.filter((id) => targetOf(id).stRangeMm !== null))(
    "%s is a depression exactly where the ST at J of the reference lead is negative",
    (id) => {
      const target = targetOf(id);
      const stAtJ = target.stAtJMm[target.referenceLead];

      expect(constantsOf(id).st?.direction === "depression").toBe(stAtJ < 0);
    },
  );

  it.each(IDS.filter((id) => targetOf(id).stRangeMm !== null))(
    "%s: an elevation keeps the exact ST value, a depression draws the ST value as the total at J",
    (id) => {
      const target = targetOf(id);
      const stAtJ = target.stAtJMm[target.referenceLead];
      const defaultMm = target.defaultStMm ?? Number.NaN;

      if (stAtJ > 0) {
        expect(Math.abs(stAtJ)).toBe(defaultMm);
      } else {
        expect(
          depressionMiss(contextOf(presetIdOf(id)).reading[target.referenceLead].stJMm, defaultMm),
        ).toBe("within the tolerance");
      }
    },
  );

  it("lists depression for the posterior, de Winter and the three NSTE presets only", () => {
    const depressions = IDS.filter((id) => constantsOf(id).st?.direction === "depression");

    expect(depressions).toEqual([
      "stemiPosterior",
      "deWinter",
      "nsteLateral",
      "nsteInferior",
      "diffuseSubendocardial",
    ]);
  });
});

describe("the deepened targets of the depression presets", () => {
  /** Wrong preset data: de Winter V3 -2.00 mm with chest correction +0.16 mm. */
  const WITHOUT_DEEPENING = parsePresetTargets({
    ...targetsJson,
    presets: {
      ...targetsJson.presets,
      deWinter: {
        ...targetsJson.presets.deWinter,
        chestCorrectionMm: { ...targetsJson.presets.deWinter.chestCorrectionMm, V3: 0.16 },
        stAtJMm: { ...targetsJson.presets.deWinter.stAtJMm, V3: -2 },
      },
    },
  });

  it("lists the five depression presets and takes the total at J of the reference lead", () => {
    const depressions = IDS.filter((id) => constantsOf(id).st?.direction === "depression");

    expect(depressions).toHaveLength(5);
    for (const id of depressions) {
      const { defaultMm } = constantsOf(id).st ?? { defaultMm: Number.NaN };
      const lead = constantsOf(id).referenceLead;

      const totalMm = leadValue(contextOf(presetIdOf(id)).reading, lead).stJMm;

      expect(totalMm, id).toBeLessThan(0);
      expect(depressionMiss(totalMm, defaultMm), id).toBe("within the tolerance");
    }
  });

  it("rejects a depression preset whose total misses by more than the tolerance (de Winter V3 without the deepened target: 1.19 mm for 2 mm)", () => {
    const table = buildLayerTable(WITHOUT_DEEPENING, ACS_MODEL_DATA);
    const total = contextOf("deWinter", {}, table).reading.V3.stJMm;

    expect(total).toBeGreaterThan(-1.3);
    expect(depressionMiss(total, 2)).toContain("misses by");
    expect(depressionMiss(contextOf("deWinter").reading.V3.stJMm, 2)).toBe("within the tolerance");
  });
});
