import { EcgPathologyStageSchema } from "@openresus/protocol";
import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { ACS_QR } from "./acs-qr-data.js";
import { ACS_T_PULSES } from "./acs-t-data.js";

import type { StemiPresetId } from "./acs-qr-data.js";
import type { ModelData, PresetModel } from "./layer-build.js";
import type { LayerModel } from "./model-data.js";

/**
 * The model data of the ACS presets: what `preset-targets.json` does not hold, the T
 * pulses of the presets and stages (`acs-t-data.ts`) and the Q/R layers of the stages `evolved`
 * and `old` (`acs-qr-data.ts`).
 */

/** The stages that carry the Q/R layer: the infarct has evolved. */
const Q_STAGES: ReadonlySet<EcgPathologyStage> = new Set<EcgPathologyStage>(["evolved", "old"]);

function layerModel(
  id: EcgPathologyPresetId,
  stage: EcgPathologyStage,
  qr: LayerModel["qr"],
): LayerModel {
  const { [id]: pulses } = ACS_T_PULSES;
  const { [stage]: t } = pulses.stages ?? {};
  return {
    ...(t === undefined ? {} : { t }),
    ...(qr === undefined || !Q_STAGES.has(stage) ? {} : { qr }),
  };
}

function stemiModel(id: StemiPresetId): PresetModel {
  const { [id]: qr } = ACS_QR;
  return {
    stages: Object.fromEntries(
      EcgPathologyStageSchema.options.map((stage) => [stage, layerModel(id, stage, qr)]),
    ),
  };
}

function naturalModel(id: EcgPathologyPresetId): PresetModel {
  const { [id]: pulses } = ACS_T_PULSES;
  return { natural: pulses.natural === undefined ? {} : { t: pulses.natural } };
}

export const ACS_MODEL_DATA: ModelData = {
  stemiProximalLad: stemiModel("stemiProximalLad"),
  stemiAnteroseptal: stemiModel("stemiAnteroseptal"),
  stemiAnterolateral: stemiModel("stemiAnterolateral"),
  stemiHighLateral: stemiModel("stemiHighLateral"),
  stemiInferiorRca: stemiModel("stemiInferiorRca"),
  stemiInferiorRcaRv: stemiModel("stemiInferiorRcaRv"),
  stemiInferolateralLcx: stemiModel("stemiInferolateralLcx"),
  stemiPosterior: stemiModel("stemiPosterior"),
  deWinter: naturalModel("deWinter"),
  hyperacuteT: naturalModel("hyperacuteT"),
  wellensA: naturalModel("wellensA"),
  wellensB: naturalModel("wellensB"),
  nsteLateral: naturalModel("nsteLateral"),
  nsteInferior: naturalModel("nsteInferior"),
  diffuseSubendocardial: naturalModel("diffuseSubendocardial"),
};
