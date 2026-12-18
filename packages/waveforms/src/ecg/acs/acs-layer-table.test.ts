import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS, EcgPathologyStageSchema, STEMI_PRESETS } from "@openresus/protocol";

import { isLimbLead } from "../ecg-lead.js";
import { projectOnLead } from "../heart-vector.js";
import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { buildLayerTable } from "./layer-build.js";
import { pathologyOf } from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE, layerSetOf } from "./layer-table.js";
import { tPulseOf } from "./model-data.js";
import { PRESET_TARGETS, parsePresetTargets } from "./preset-targets.js";
import targetsJson from "./preset-targets.json" with { type: "json" };

import type { EcgLead } from "../ecg-lead.js";
import type { LayerSet, LayerTable } from "./layer-data.js";
import type { PulsePeaksMm } from "./model-data.js";

/**
 * The production layer table is filled for every preset and stage from the typed loader
 * (ST vector, chest corrections, shape, stage factor) and the model data (T pulses and Q/R layers);
 * nothing of the preset data is copied into the model data.
 */

const STAGES = EcgPathologyStageSchema.options;
const NON_STEMI = [
  "deWinter",
  "hyperacuteT",
  "wellensA",
  "wellensB",
  "nsteLateral",
  "nsteInferior",
  "diffuseSubendocardial",
] as const;

/** The layer set of the stage acute of a STEMI preset in a table. */
function acuteSetOf(table: LayerTable, id: (typeof STEMI_PRESETS)[number]): LayerSet | undefined {
  const { [id]: data } = table;
  return data.stages?.acute;
}

describe("production layer table", () => {
  it.each(STEMI_PRESETS)(
    "%s has all five stages with the ST vector, chest corrections, factor and shape of the preset data",
    (id) => {
      const { [id]: target } = PRESET_TARGETS.presets;
      const [x, y, z] = target.stVectorMm;
      const { [id]: data } = ACS_LAYER_TABLE;

      expect(data.natural).toBeUndefined();
      for (const stage of STAGES) {
        const { [stage]: set } = data.stages ?? {};
        const { [stage]: stageTarget } = PRESET_TARGETS.stages;

        expect(set?.stFactor, stage).toBe(stageTarget.stFactor);
        expect(set?.st?.shape, stage).toBe(stageTarget.stShape);
        expect(set?.st?.vectorMm, stage).toEqual({ x, y, z });
        expect(set?.st?.chestCorrectionMm, stage).toEqual(target.chestCorrectionMm);
      }
    },
  );

  it("passes the normal J offset of the preset data to the ST layer of the four deepened presets only", () => {
    const withOffset = Object.entries(ACS_LAYER_TABLE)
      .filter(([, data]) =>
        [data.natural, ...Object.values(data.stages ?? {})].some(
          (set) => set?.st?.normalJOffsetMm !== undefined,
        ),
      )
      .map(([id]) => id);

    expect(withOffset.sort()).toEqual([
      "deWinter",
      "stemiInferiorRca",
      "stemiInferolateralLcx",
      "stemiPosterior",
    ]);
    expect(ACS_LAYER_TABLE.deWinter.natural?.st?.normalJOffsetMm).toEqual({
      V1: -0.55,
      V2: -0.86,
      V3: -0.81,
      V4: -0.4,
      V5: -0.08,
      V6: 0.13,
    });
    expect(ACS_LAYER_TABLE.stemiPosterior.stages?.evolved?.st?.normalJOffsetMm).toEqual(
      PRESET_TARGETS.presets.stemiPosterior.normalJOffsetMm,
    );
  });

  it.each(NON_STEMI)(
    "%s has one natural set with the shape and the vector of the preset data and no stages",
    (id) => {
      const { [id]: target } = PRESET_TARGETS.presets;
      const { [id]: data } = ACS_LAYER_TABLE;

      expect(data.stages).toBeUndefined();
      expect(data.natural?.stFactor).toBe(1);
      expect(data.natural?.t?.pulses.length).toBeGreaterThanOrEqual(1);
      expect(data.natural?.t?.pulses.length).toBeLessThanOrEqual(2);
      if (target.group !== "stemi" && data.natural?.st !== undefined) {
        expect(data.natural.st.shape).toBe(target.stShape);
      }
    },
  );

  it("has no ST layer for the Wellens presets (their ST vector and corrections are 0) and one for the others", () => {
    expect(ACS_LAYER_TABLE.wellensA.natural?.st).toBeUndefined();
    expect(ACS_LAYER_TABLE.wellensB.natural?.st).toBeUndefined();
    expect(ACS_LAYER_TABLE.hyperacuteT.natural?.st).toBeDefined();
  });

  it.each(STEMI_PRESETS)(
    "%s has the Q/R layer with an R loss in the stages evolved and old only",
    (id) => {
      const { [id]: data } = ACS_LAYER_TABLE;

      for (const stage of STAGES) {
        const { [stage]: set } = data.stages ?? {};
        const qr = set?.qr;
        if (stage === "evolved" || stage === "old") {
          // The posterior preset loses half of its forces towards the back (AM-03); every other preset all of them.
          expect(qr?.rLoss?.fraction, stage).toBeGreaterThanOrEqual(0.5);
          expect(qr?.rLoss?.fraction, stage).toBeLessThanOrEqual(1);
        } else {
          expect(qr, stage).toBeUndefined();
        }
      }
    },
  );

  it("gives the stages evolved and old of a preset the same Q/R layer", () => {
    for (const id of STEMI_PRESETS) {
      const { [id]: data } = ACS_LAYER_TABLE;

      expect(data.stages?.evolved?.qr, id).toEqual(data.stages?.old?.qr);
    }
  });

  it("follows the preset data: a changed stage factor, shape or vector reaches the table", () => {
    const changed = parsePresetTargets({
      ...targetsJson,
      stages: {
        ...targetsJson.stages,
        acute: { ...targetsJson.stages.acute, stFactor: 0.7, stShape: "straight" },
      },
      presets: {
        ...targetsJson.presets,
        stemiAnteroseptal: { ...targetsJson.presets.stemiAnteroseptal, stVectorMm: [1, 2, 3] },
      },
    });

    const table = buildLayerTable(changed, ACS_MODEL_DATA);

    const acute = acuteSetOf(table, "stemiAnteroseptal");
    expect(acute?.stFactor).toBe(0.7);
    expect(acute?.st?.shape).toBe("straight");
    expect(acute?.st?.vectorMm).toEqual({ x: 1, y: 2, z: 3 });
    expect(acuteSetOf(table, "stemiAnterolateral")?.stFactor).toBe(0.7);
  });

  it("AM-02 AM-03 passes the chest shares and the gain pulse of the model data on to the layer and adds neither when the model gives none", () => {
    const gain = { centre: 0.4, sigma: 0.15, vectorMm: { x: 0, y: 0, z: 3 } };
    const model = {
      ...ACS_MODEL_DATA,
      stemiInferiorRca: {
        stages: {
          evolved: {
            qr: {
              vectorMm: { x: 0, y: 0, z: 0 },
              lossFraction: 1,
              lossDirectionMm: { x: 0, y: 1, z: 0 },
              chestShare: { V3: 0.5, V6: -1 },
              gain,
            },
          },
          old: { qr: { vectorMm: { x: 0, y: 0, z: 0 }, lossFraction: 1 } },
        },
      },
    };

    const table = buildLayerTable(PRESET_TARGETS, model);

    const evolved = table.stemiInferiorRca.stages?.evolved?.qr;
    expect(evolved?.rLoss?.chestShare).toEqual({ V3: 0.5, V6: -1 });
    expect(evolved?.gain).toEqual(gain);
    const old = table.stemiInferiorRca.stages?.old?.qr;
    expect(old?.rLoss).not.toHaveProperty("chestShare");
    expect(old).not.toHaveProperty("gain");
  });

  it("takes the direction of the R loss from the ST vector when the model data gives none", () => {
    const model = {
      ...ACS_MODEL_DATA,
      stemiInferiorRca: {
        stages: {
          evolved: { qr: { vectorMm: { x: 0, y: 0, z: 0 }, lossFraction: 0.6 } },
        },
      },
    };

    const table = buildLayerTable(PRESET_TARGETS, model);

    expect(table.stemiInferiorRca.stages?.evolved?.qr?.rLoss).toEqual({
      fraction: 0.6,
      directionMm: { x: -0.5, y: 2.021, z: -0.88 },
    });
  });

  it("finds the layer set of a pathology value in the production table for every preset and stage", () => {
    for (const id of STEMI_PRESETS) {
      for (const stage of STAGES) {
        expect(
          layerSetOf(ACS_LAYER_TABLE, pathologyOf(id, 2, stage)),
          `${id} ${stage}`,
        ).toBeDefined();
      }
    }
    for (const id of NON_STEMI) {
      const { [id]: info } = ECG_PATHOLOGY_PRESETS;
      const stMm = info.st === null ? null : info.st.defaultMm;

      expect(layerSetOf(ACS_LAYER_TABLE, pathologyOf(id, stMm, null)), id).toBeDefined();
    }
  });
});

describe("T pulses of the model data", () => {
  const peaks: PulsePeaksMm = { I: 1.5, II: -2, V1: 3, V2: -4, V3: 5, V4: 0.5, V5: -1, V6: 2 };

  it("gives a pulse the heights of its specification in the eight independent leads and the limb identities", () => {
    const layer = tPulseOf({ offsetMs: 20, widthFactor: 1.1, peaksMm: peaks });
    const height = (lead: EcgLead): number => {
      const projection = projectOnLead(layer.vectorMm, lead);
      if (isLimbLead(lead)) {
        return projection;
      }
      const { [lead]: correctionMm } = layer.chestCorrectionMm;
      return projection + correctionMm;
    };

    expect(height("I")).toBeCloseTo(1.5, 12);
    expect(height("II")).toBeCloseTo(-2, 12);
    for (const [lead, expected] of [
      ["V1", 3],
      ["V2", -4],
      ["V3", 5],
      ["V4", 0.5],
      ["V5", -1],
      ["V6", 2],
    ] as const) {
      expect(height(lead), lead).toBeCloseTo(expected, 12);
    }
    expect(height("III")).toBeCloseTo(height("II") - height("I"), 12);
    expect(height("aVR")).toBeCloseTo(-(height("I") + height("II")) / 2, 12);
    expect(layer.offsetMs).toBe(20);
    expect(layer.widthFactor).toBe(1.1);
  });

  it("gives a pulse that only a chest lead sees no limb vector, and a pulse of 0 no correction", () => {
    const chestOnly = tPulseOf({ offsetMs: 0, widthFactor: 1, peaksMm: { ...peaks, I: 0, II: 0 } });
    const none = tPulseOf({
      offsetMs: 0,
      widthFactor: 1,
      peaksMm: { I: 0, II: 0, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 },
    });

    expect(chestOnly.vectorMm.x).toBe(0);
    expect(chestOnly.vectorMm.y).toBe(0);
    expect(none.vectorMm).toEqual({ x: 0, y: 0, z: 0 });
    expect(Object.values(none.chestCorrectionMm).every((value) => value === 0)).toBe(true);
  });
});
