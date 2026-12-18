import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ECG_PATHOLOGY_PRESETS, EcgPathologyStageSchema } from "@openresus/protocol";

import { WaveformError } from "../../waveform-error.js";
import { CHEST_LEADS, LIMB_LEADS } from "../ecg-lead.js";
import { LEAD_VECTORS, projectOnLead } from "../heart-vector.js";
import {
  PRESET_TARGETS,
  parsePresetTargets,
  stToleranceMm,
  tToleranceMm,
} from "./preset-targets.js";
import targetsJson from "./preset-targets.json" with { type: "json" };

import type { PresetTargets } from "./preset-targets.js";

/**
 * The typed loader of `preset-targets.json` parses the file with a strict
 * schema (every field of the file), exports the typed value and throws a `WaveformError` for any
 * mismatch. The file itself is never changed.
 */

const RawSchema = z.record(z.string(), z.unknown());

/** Marks a field to be removed by {@link changed}. */
const REMOVE = Symbol("remove");

/**
 * A copy of the file with one field set or removed (the file itself is never touched).
 *
 * @param node - The file or a part of it.
 * @param path - Keys from `node` to the field.
 * @param value - The new value, or {@link REMOVE}.
 * @returns The changed copy.
 */
function changed(node: unknown, path: readonly string[], value: unknown): unknown {
  const [head, ...rest] = path;
  if (head === undefined) {
    return value;
  }
  const copy = { ...RawSchema.parse(node) };
  if (rest.length === 0 && value === REMOVE) {
    Reflect.deleteProperty(copy, head);
  } else {
    Reflect.set(copy, head, changed(Reflect.get(copy, head), rest, value));
  }
  return copy;
}

function errorOf(raw: unknown): WaveformError {
  try {
    parsePresetTargets(raw);
  } catch (error: unknown) {
    // The test wants the refusal: a WaveformError is returned for the assertions, anything else is a bug and is rethrown.
    if (error instanceof WaveformError) {
      return error;
    }
    throw error;
  }
  throw new Error("The loader accepted the data");
}

describe("preset data loader", () => {
  it("parses the file into the fifteen presets and five stages of the protocol, in order", () => {
    expect(Object.keys(PRESET_TARGETS.presets)).toEqual(Object.keys(ECG_PATHOLOGY_PRESETS));
    expect(Object.keys(PRESET_TARGETS.stages)).toEqual([...EcgPathologyStageSchema.options]);
    expect(PRESET_TARGETS.version).toBe(1);
  });

  it("gives every STEMI preset territory leads and every other preset a shape and T peak targets", () => {
    for (const preset of Object.values(PRESET_TARGETS.presets)) {
      if (preset.group === "stemi") {
        expect(preset.territoryLeads.length, preset.label).toBeGreaterThanOrEqual(3);
      } else {
        expect(preset.stShape, preset.label).toBeTypeOf("string");
        expect(Object.keys(preset.tPeakMm).length, preset.label).toBeGreaterThan(0);
      }
    }
    expect(PRESET_TARGETS.presets.stemiPosterior.group).toBe("stemi");
    const posterior = PRESET_TARGETS.presets.stemiPosterior;
    expect(posterior.group === "stemi" ? Object.keys(posterior.stageOverrides ?? {}) : []).toEqual([
      ...EcgPathologyStageSchema.options,
    ]);
  });

  it("reads the two tolerances of the file as numbers", () => {
    expect(PRESET_TARGETS.tolerance.stAtJMm).toEqual({ absMm: 0.25, share: 0.05 });
    expect(PRESET_TARGETS.tolerance.tPeakMm).toEqual({ absMm: 1, share: 0.15 });
    expect(stToleranceMm(PRESET_TARGETS, -4)).toBeCloseTo(0.45, 12);
    expect(tToleranceMm(PRESET_TARGETS, 10)).toBeCloseTo(2.5, 12);
  });

  it("holds the chest lead vectors of the engine's lead system", () => {
    for (const lead of CHEST_LEADS) {
      const {
        [lead]: [x, y, z],
      } = PRESET_TARGETS.leadSystem.chestDower;
      const { [lead]: vector } = LEAD_VECTORS;

      expect({ x, y, z }, lead).toEqual(vector);
    }
  });

  it("states the ST at J of every lead as the projection of the ST vector plus the chest correction", () => {
    for (const [id, preset] of Object.entries(PRESET_TARGETS.presets)) {
      const [x, y, z] = preset.stVectorMm;
      for (const lead of LIMB_LEADS) {
        const { [lead]: targetMm } = preset.stAtJMm;

        expect(
          Math.abs(projectOnLead({ x, y, z }, lead) - targetMm),
          `${id} ${lead}`,
        ).toBeLessThanOrEqual(0.02);
      }
      for (const lead of CHEST_LEADS) {
        const { [lead]: targetMm } = preset.stAtJMm;
        const { [lead]: correctionMm } = preset.chestCorrectionMm;

        expect(
          Math.abs(projectOnLead({ x, y, z }, lead) + correctionMm - targetMm),
          `${id} ${lead}`,
        ).toBeLessThanOrEqual(0.02);
      }
    }
  });

  it("reads the optional ST rule text of a stage: only the stage reperfused has one, with the factor 0.2", () => {
    expect(PRESET_TARGETS.stages.reperfused.st).toBe(
      "no lead pair meets the STEMI criteria of section 1 (total signal)",
    );
    expect(PRESET_TARGETS.stages.reperfused.stFactor).toBe(0.2);
    for (const stage of ["hyperacute", "acute", "evolved", "old"] as const) {
      const { [stage]: target } = PRESET_TARGETS.stages;
      expect(target.st, stage).toBeUndefined();
    }
  });

  it("accepts a stage without the ST rule text and a stage with one", () => {
    expect(
      parsePresetTargets(changed(targetsJson, ["stages", "reperfused", "st"], REMOVE)),
    ).toBeDefined();
    expect(
      parsePresetTargets(changed(targetsJson, ["stages", "old", "st"], "no ST rule")).stages.old.st,
    ).toBe("no ST rule");
  });

  it("holds the posterior stage texts for hyperacute and reperfused", () => {
    const posterior = PRESET_TARGETS.presets.stemiPosterior;
    const overrides = posterior.group === "stemi" ? posterior.stageOverrides : undefined;

    expect(overrides?.hyperacute).toBe(
      "T upright in V1-V3; T peak in V2-V3 <= 0.8 x the normal-template T of that lead; ST change at J in V2 <= -0.5 mm",
    );
    expect(overrides?.reperfused).toBe(
      "T upright in V1-V3; T peak in V1-V2 >= 1.3 x the normal-template T of that lead",
    );
  });

  it("holds the contiguous Q text of the stages evolved and old and the posterior evolved and old rule", () => {
    const posterior = PRESET_TARGETS.presets.stemiPosterior;
    const overrides = posterior.group === "stemi" ? posterior.stageOverrides : undefined;

    expect(PRESET_TARGETS.stages.evolved.q).toBe(
      "pathological Q in at least two contiguous territory leads: duration >= 40 ms and depth >= 25 % of the R amplitude, or QS; anterior presets: QS in V1-V2",
    );
    expect(PRESET_TARGETS.stages.old.q).toBe("as evolved");
    expect(overrides?.evolved).toBe(
      "V1-V2: R duration >= 40 ms and R/S >= 1 with upright T >= 2 mm (posterior Q equivalent); V1 QRS with at most 2 lobes; R in every limb lead within 10 % of the normal template",
    );
    expect(overrides?.old).toBe("as evolved");
  });

  it("holds the deepened depression targets and the identity-consistent NSTE T targets", () => {
    const { presets } = PRESET_TARGETS;
    const nste = (
      id: "nsteLateral" | "nsteInferior" | "diffuseSubendocardial",
    ): Record<string, number | undefined> => {
      const { [id]: preset } = presets;
      return preset.group === "stemi" ? {} : { ...preset.tPeakMm };
    };

    expect(presets.deWinter.stAtJMm).toMatchObject({
      V1: -1.5,
      V2: -3,
      V3: -3,
      V4: -2.75,
      V5: -2,
      V6: -1.25,
    });
    expect(presets.stemiPosterior.chestCorrectionMm).toMatchObject({
      V1: -0.23,
      V2: -1.04,
      V3: -0.84,
      V4: -0.42,
    });
    expect(nste("nsteLateral")).toEqual({
      I: -0.5,
      II: 1.5,
      III: 2,
      aVR: -0.5,
      aVL: -1.25,
      aVF: 1.75,
      V4: -1.5,
      V5: -2,
      V6: -1.5,
    });
    expect(nste("nsteInferior")).toEqual({
      I: 1.5,
      II: -0.5,
      III: -2,
      aVR: -0.5,
      aVL: 1.75,
      aVF: -1.25,
    });
    expect(nste("diffuseSubendocardial")).toEqual({
      I: -0.5,
      II: -0.5,
      III: 0,
      aVR: 0.5,
      aVL: -0.25,
      aVF: -0.25,
      V4: -1,
      V5: -1,
      V6: -1,
    });
  });

  it("is the same value when parsed again", () => {
    expect(parsePresetTargets(targetsJson)).toEqual(PRESET_TARGETS);
  });

  it.each<readonly [string, readonly string[], unknown]>([
    ["a missing preset", ["presets", "deWinter"], REMOVE],
    ["an unknown preset", ["presets", "stemiNowhere"], {}],
    ["a missing stage", ["stages", "old"], REMOVE],
    ["an unknown version", ["version"], 2],
    ["an unknown field of the file", ["extra"], 1],
    ["an ST vector that is not three numbers", ["presets", "wellensA", "stVectorMm"], [0, 0]],
    ["a missing lead in stAtJMm", ["presets", "stemiInferiorRca", "stAtJMm", "aVF"], REMOVE],
    ["an unknown ST shape", ["presets", "deWinter", "stShape"], "wavy"],
    ["a stage factor that is not positive", ["stages", "acute", "stFactor"], 0],
    [
      "a territory lead that does not exist",
      ["presets", "stemiPosterior", "territoryLeads"],
      ["V9"],
    ],
    [
      "a STEMI preset without territory leads",
      ["presets", "stemiPosterior", "territoryLeads"],
      REMOVE,
    ],
    [
      "an ST range for a preset that is not adjustable",
      ["presets", "wellensA", "stRangeMm"],
      [0.5, 5, 0.5],
    ],
    ["an unknown field of a stage", ["stages", "reperfused", "stages"], "x"],
    ["an empty ST rule text of a stage", ["stages", "reperfused", "st"], ""],
    ["an ST rule text of a stage that is not text", ["stages", "reperfused", "st"], 3],
    [
      "a tolerance with an unknown wording",
      ["tolerance", "stAtJMm"],
      "about a quarter of a millimetre",
    ],
    [
      "a tolerance with a number that is not one",
      ["tolerance", "tPeakMm"],
      "abs x mm + 15 % of the target",
    ],
  ])("rejects %s with INVALID_PRESET_DATA", (_name, path, value) => {
    const error = errorOf(changed(targetsJson, path, value));

    expect(error.code).toBe("INVALID_PRESET_DATA");
    expect(error.message.startsWith("preset-targets.json:")).toBe(true);
  });

  it("rejects data that is not an object", () => {
    expect(errorOf(null).code).toBe("INVALID_PRESET_DATA");
    expect(errorOf("preset-targets.json").code).toBe("INVALID_PRESET_DATA");
  });

  it("keeps the parsed value typed as the file (a compile-time check on a field)", () => {
    const targets: PresetTargets = PRESET_TARGETS;

    expect(targets.presets.stemiProximalLad.defaultStMm).toBe(4.5);
  });
});
