import { describe, expect, it } from "vitest";

import type { EcgPathologyPresetId } from "@openresus/protocol";

import { projectOnLead } from "../heart-vector.js";
import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { createLayerSource } from "./beat-layers.js";
import {
  FIXED_PRESET,
  NO_CHEST_MM,
  OTHER_PRESET,
  TEST_PRESET,
  pathologyOf,
  stageTable,
  tableOf,
} from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE, stValueFactorOf } from "./layer-table.js";
import { WINDOW_RATE_HZ, beatDifference } from "./layer-window.test-support.js";
import { coupledPulse, pulse, tPulseOf } from "./model-data.js";
import { PRESET_TARGETS } from "./preset-targets.js";

import type { ChestLead, EcgLead } from "../ecg-lead.js";
import type { LayerSet, TPulseLayer } from "./layer-data.js";

/**
 * A T pulse of the model data can be coupled to the ST layer. A coupled pulse scales
 * with `stMm / defaultStMm` (1 for a preset without an ST value), not with the stage factor; an
 * uncoupled pulse does not scale, and the ST envelope keeps its shape.
 */

const TOLERANCE_MV = 1e-6;

/** The height of a pulse layer in a chest lead in millimetres; NaN without a layer. */
function heightOf(layer: TPulseLayer | undefined, lead: ChestLead): number {
  return layer === undefined
    ? Number.NaN
    : projectOnLead(layer.vectorMm, lead) + leadValueOf(layer.chestCorrectionMm, lead);
}

/** The T pulse layers of the stage acute of a STEMI preset in the production table. */
function acutePulsesOf(id: EcgPathologyPresetId): readonly TPulseLayer[] {
  const { [id]: data } = ACS_LAYER_TABLE;
  return data.stages?.acute?.t?.pulses ?? [];
}

/** The heights of the first T pulse of the model data of the stage acute; empty without one. */
function acuteSpecPeaksOf(id: EcgPathologyPresetId): Readonly<Partial<Record<ChestLead, number>>> {
  const { [id]: model } = ACS_MODEL_DATA;
  return model.stages?.acute?.t?.at(0)?.peaksMm ?? {};
}

/** The value of a chest lead in a partial record, 0 where it has none. */
function leadValueOf(
  record: Readonly<Partial<Record<ChestLead, number>>>,
  lead: ChestLead,
): number {
  const { [lead]: value } = record;
  return value ?? 0;
}

/** The default ST value of the test preset (stemiProximalLad) in millimetres. */
const DEFAULT_ST_MM = 4.5;

/** The default ST value of the second test preset (stemiInferiorRca) in millimetres: twice and half of it are values of its range. */
const OTHER_DEFAULT_ST_MM = 2;

/** A T pulse that only lead I and the chest corrections see: 6 mm along x. */
function pulseOf(coupledToSt: boolean): TPulseLayer {
  return {
    vectorMm: { x: 6, y: 0, z: 0 },
    offsetMs: 0,
    widthFactor: 1,
    chestCorrectionMm: { ...NO_CHEST_MM, V2: 2 },
    ...(coupledToSt ? { coupledToSt } : {}),
  };
}

function setOf(coupledToSt: boolean, stFactor = 1): LayerSet {
  return { stFactor, t: { pulses: [pulseOf(coupledToSt)] } };
}

/** The height of lead I and V2 at the peak of the pulse (J + 198 ms) in millivolts. */
function peaksAt(
  set: LayerSet,
  stMm: number,
  stage: "acute" | "hyperacute" = "acute",
): readonly number[] {
  const beat = beatDifference(stageTable(stage, set), {
    pathology: pathologyOf(TEST_PRESET, stMm, stage),
  });
  return [beat.at("I", beat.jMs + 198), beat.at("V2", beat.jMs + 198)];
}

describe("coupled T pulse", () => {
  it("a coupled pulse doubles at twice the default ST value and halves at half of it", () => {
    const table = tableOf({ [OTHER_PRESET]: { stages: { acute: setOf(true) } } });
    const peaks = (stMm: number): readonly number[] => {
      const beat = beatDifference(table, { pathology: pathologyOf(OTHER_PRESET, stMm, "acute") });
      return [beat.at("I", beat.jMs + 198), beat.at("V2", beat.jMs + 198)];
    };
    const [defaultI = 0, defaultV2 = 0] = peaks(OTHER_DEFAULT_ST_MM);
    const [doubleI = 0, doubleV2 = 0] = peaks(2 * OTHER_DEFAULT_ST_MM);
    const [halfI = 0, halfV2 = 0] = peaks(OTHER_DEFAULT_ST_MM / 2);

    expect(defaultI).toBeCloseTo(0.6, 5);
    expect(defaultV2).toBeGreaterThan(0.2);
    expect(doubleI).toBeCloseTo(2 * defaultI, 5);
    expect(doubleV2).toBeCloseTo(2 * defaultV2, 5);
    expect(halfI).toBeCloseTo(0.5 * defaultI, 5);
    expect(halfV2).toBeCloseTo(0.5 * defaultV2, 5);
  });

  it("an uncoupled pulse does not change with the ST value", () => {
    const set = setOf(false);

    const low = peaksAt(set, 0.5);
    const high = peaksAt(set, 10);

    expect(low.at(0)).toBeCloseTo(0.6, 5);
    expect(high).toEqual(low);
  });

  it("a coupled pulse does not scale with the stage factor", () => {
    const hyperacute = peaksAt(setOf(true, 0.25), DEFAULT_ST_MM, "hyperacute");
    const acute = peaksAt(setOf(true, 1), DEFAULT_ST_MM, "acute");

    expect(hyperacute.at(0)).toBeCloseTo(0.6, 5);
    expect(hyperacute).toEqual(acute);
  });

  it("a coupled pulse of a preset without an ST value has the factor 1", () => {
    const table = tableOf({ [FIXED_PRESET]: { natural: setOf(true, 0.25) } });

    const beat = beatDifference(table, { pathology: pathologyOf(FIXED_PRESET, null, null) });

    expect(beat.at("I", beat.jMs + 198)).toBeCloseTo(0.6, 5);
  });

  it("takes the ST value factor from the value: the ST value over the default, 1 without an ST value", () => {
    expect(stValueFactorOf(pathologyOf(TEST_PRESET, 9, "acute"))).toBeCloseTo(2, 12);
    expect(stValueFactorOf(pathologyOf(TEST_PRESET, 0.5, "hyperacute"))).toBeCloseTo(0.5 / 4.5, 12);
    expect(stValueFactorOf(pathologyOf(FIXED_PRESET, null, null))).toBe(1);
    expect(stValueFactorOf({ preset: "none", stMm: null, stage: null })).toBe(1);
  });

  it("scales the pulse of the previous value with the previous ST value", () => {
    const table = stageTable("acute", setOf(true));
    const previous = { preset: TEST_PRESET, stMm: 9, stage: "acute" } as const;
    const pathology = pathologyOf(TEST_PRESET, 4.5, "acute", 1000, previous);

    const source = createLayerSource(pathology, table);

    expect(source?.(0)?.t?.at(0)?.vector.x).toBeCloseTo(1.2, 9);
    expect(source?.(1000)?.t?.at(0)?.vector.x).toBeCloseTo(0.6, 9);
  });

  it("keeps the identities exact for a coupled pulse at a changed ST value", () => {
    const beat = beatDifference(stageTable("acute", setOf(true)), {
      pathology: pathologyOf(TEST_PRESET, 7, "acute"),
    });

    for (let index = 0; index < beat.d.I.length; index += 100) {
      const at = (lead: EcgLead): number => leadValue(beat.d, lead).at(index) ?? Number.NaN;
      expect(Math.abs(at("I") + at("III") - at("II"))).toBeLessThan(TOLERANCE_MV);
      expect(Math.abs(at("aVR") + at("aVL") + at("aVF"))).toBeLessThan(TOLERANCE_MV);
    }
    expect(WINDOW_RATE_HZ).toBe(1000);
  });
});

describe("the flag in the model data", () => {
  it("coupledPulse sets the flag, pulse leaves it off, and the pulse layer carries it", () => {
    const peaks = [1, 2, 0, 0, 0, 0, 0, 0] as const;

    expect(coupledPulse(10, 1, peaks).coupledToSt).toBe(true);
    expect(pulse(10, 1, peaks).coupledToSt).toBeUndefined();
    expect(tPulseOf(coupledPulse(10, 1, peaks)).coupledToSt).toBe(true);
    expect("coupledToSt" in tPulseOf(pulse(10, 1, peaks))).toBe(false);
  });

  it.each(["stemiPosterior", "stemiInferiorRca", "stemiInferolateralLcx"] as const)(
    "the compensating acute T pulse of %s is coupled to the ST layer except for the share of the normal J offset",
    (id) => {
      const pulses = acutePulsesOf(id);
      const { [id]: target } = PRESET_TARGETS.presets;
      const peaks = acuteSpecPeaksOf(id);

      expect(pulses).toHaveLength(2);
      expect(pulses.at(0)?.coupledToSt).toBe(true);
      expect(pulses.at(1)?.coupledToSt).toBeUndefined();
      for (const lead of ["V1", "V2", "V3"] as const) {
        const whole = leadValueOf(peaks, lead);
        const share =
          leadValueOf(target.normalJOffsetMm ?? {}, lead) / leadValueOf(target.stAtJMm, lead);

        expect(heightOf(pulses.at(0), lead) + heightOf(pulses.at(1), lead), lead).toBeCloseTo(
          whole,
          9,
        );
        expect(heightOf(pulses.at(1), lead), lead).toBeCloseTo(whole * share, 9);
      }
    },
  );

  it.each(["nsteLateral", "diffuseSubendocardial"] as const)(
    "the one T pulse of %s is coupled to the ST layer (needs it for nsteLateral, for diffuseSubendocardial)",
    (id) => {
      const { [id]: data } = ACS_LAYER_TABLE;
      const pulses = data.natural?.t?.pulses ?? [];

      expect(pulses).toHaveLength(1);
      expect(pulses.every((layer) => layer.coupledToSt === true)).toBe(true);
    },
  );

  it("leaves the one T pulse of nsteInferior uncoupled: no rule needs the coupling there", () => {
    const pulses = ACS_LAYER_TABLE.nsteInferior.natural?.t?.pulses ?? [];

    expect(pulses).toHaveLength(1);
    expect(pulses.every((layer) => layer.coupledToSt === undefined)).toBe(true);
  });

  it("leaves every other T pulse of the model data uncoupled", () => {
    const coupled = Object.entries(ACS_MODEL_DATA).flatMap(([id, model]) =>
      [model.natural, ...Object.values(model.stages ?? {})].flatMap((layer) =>
        (layer?.t ?? []).filter((spec) => spec.coupledToSt === true).map(() => id),
      ),
    );

    expect(coupled.sort()).toEqual([
      "diffuseSubendocardial",
      "nsteLateral",
      "stemiInferiorRca",
      "stemiInferolateralLcx",
      "stemiPosterior",
    ]);
  });
});
