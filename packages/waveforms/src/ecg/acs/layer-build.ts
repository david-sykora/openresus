import { EcgPathologyStageSchema } from "@openresus/protocol";
import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { CHEST_LEADS } from "../ecg-lead.js";
import { tPulseOf } from "./model-data.js";

import type { ChestLead } from "../ecg-lead.js";
import type { HeartVector } from "../heart-vector.js";
import type { LayerSet, LayerTable, PresetLayerData, StLayer } from "./layer-data.js";
import type { LayerModel, PulsePeaksMm, TPulseSpec } from "./model-data.js";
import type { PresetTarget, PresetTargets } from "./preset-targets.js";

/**
 * Builds the layer table of the engine from the preset data (the ST vectors,
 * the chest corrections, the shapes and the stage factors) and the model data of the
 * engine (the T pulses and the Q/R layers). Nothing of the preset data is copied into
 * the model data, so a change of the file reaches the engine.
 */

/** The model data of the layers: per preset either its natural state or its stages. */
export interface PresetModel {
  /** The layers of a preset without stages. */
  readonly natural?: LayerModel;
  /** The layers of each stage of a STEMI preset. */
  readonly stages?: Readonly<Partial<Record<EcgPathologyStage, LayerModel>>>;
}

/** The model data of the fifteen presets. */
export type ModelData = Readonly<Record<EcgPathologyPresetId, PresetModel>>;

function vectorOf(components: readonly [number, number, number]): HeartVector {
  const [x, y, z] = components;
  return { x, y, z };
}

/** Whether the vector and the chest corrections of a preset change anything. */
function hasSt(target: PresetTarget): boolean {
  const { x, y, z } = vectorOf(target.stVectorMm);
  return (
    x !== 0 || y !== 0 || z !== 0 || Object.values(target.chestCorrectionMm).some((mm) => mm !== 0)
  );
}

function stLayerOf(target: PresetTarget, shape: StLayer["shape"]): StLayer | undefined {
  return hasSt(target)
    ? {
        vectorMm: vectorOf(target.stVectorMm),
        chestCorrectionMm: target.chestCorrectionMm,
        ...(target.normalJOffsetMm === undefined
          ? {}
          : { normalJOffsetMm: target.normalJOffsetMm }),
        shape,
      }
    : undefined;
}

/** The share of the ST change at J of a chest lead that is the normal J offset (0 without one). */
function offsetShareOf(target: PresetTarget, lead: ChestLead): number {
  if (target.normalJOffsetMm === undefined) {
    return 0;
  }
  const { [lead]: offsetMm } = target.normalJOffsetMm;
  const { [lead]: changeMm } = target.stAtJMm;
  return changeMm === 0 ? 0 : offsetMm / changeMm;
}

/** The heights of a pulse with each chest lead multiplied by its own factor; the limb leads by `limb`. */
function peaksTimes(
  peaks: PulsePeaksMm,
  limb: number,
  chest: (lead: ChestLead) => number,
): PulsePeaksMm {
  return {
    I: peaks.I * limb,
    II: peaks.II * limb,
    V1: peaks.V1 * chest("V1"),
    V2: peaks.V2 * chest("V2"),
    V3: peaks.V3 * chest("V3"),
    V4: peaks.V4 * chest("V4"),
    V5: peaks.V5 * chest("V5"),
    V6: peaks.V6 * chest("V6"),
  };
}

/**
 * A coupled T pulse compensates the terminal part of the ST change, so it follows the ST change of
 * each lead: in a lead with a normal J offset it is split into a coupled part (the share of the
 * change that scales with the ST value) and an uncoupled part (the share of the offset). Every
 * other pulse stays as it is.
 */
function splitByOffset(spec: TPulseSpec, target: PresetTarget): readonly TPulseSpec[] {
  if (spec.coupledToSt !== true || CHEST_LEADS.every((lead) => offsetShareOf(target, lead) === 0)) {
    return [spec];
  }
  const share = (lead: ChestLead): number => offsetShareOf(target, lead);
  return [
    { ...spec, peaksMm: peaksTimes(spec.peaksMm, 1, (lead) => 1 - share(lead)) },
    {
      offsetMs: spec.offsetMs,
      widthFactor: spec.widthFactor,
      peaksMm: peaksTimes(spec.peaksMm, 0, share),
    },
  ];
}

function layerSetFor(
  target: PresetTarget,
  model: LayerModel | undefined,
  stFactor: number,
  shape: StLayer["shape"],
  holdsTPeak: boolean,
): LayerSet {
  const st = stLayerOf(target, shape);
  return {
    stFactor,
    ...(holdsTPeak ? { holdsTPeak } : {}),
    ...(st === undefined ? {} : { st }),
    ...(model?.t === undefined
      ? {}
      : { t: { pulses: model.t.flatMap((spec) => splitByOffset(spec, target)).map(tPulseOf) } }),
    ...(model?.qr === undefined
      ? {}
      : {
          qr: {
            vectorMm: model.qr.vectorMm,
            rLoss: {
              fraction: model.qr.lossFraction,
              directionMm: model.qr.lossDirectionMm ?? vectorOf(target.stVectorMm),
              ...(model.qr.chestShare === undefined ? {} : { chestShare: model.qr.chestShare }),
            },
            ...(model.qr.gain === undefined ? {} : { gain: model.qr.gain }),
          },
        }),
  };
}

function presetData(
  targets: PresetTargets,
  id: EcgPathologyPresetId,
  model: PresetModel,
): PresetLayerData {
  const { [id]: target } = targets.presets;
  if (target.group !== "stemi") {
    return { natural: layerSetFor(target, model.natural, 1, target.stShape, false) };
  }
  const stages = Object.fromEntries(
    EcgPathologyStageSchema.options.map((stage) => {
      // A destructured computed key is a typed lookup of the five stages.
      const { [stage]: stageTarget } = targets.stages;
      const { [stage]: stageModel } = model.stages ?? {};
      // The T wave of the stages other than acute is the T of the stage (twelve-lead.md section 6):
      // it keeps its height at the T peak, so a high ST value does not cover an inversion.
      const holdsTPeak = stage !== "acute";
      return [
        stage,
        layerSetFor(target, stageModel, stageTarget.stFactor, stageTarget.stShape, holdsTPeak),
      ];
    }),
  );
  return { stages };
}

/**
 * The layer table for preset data and model data.
 *
 * @param targets - The preset data (`preset-targets.json`).
 * @param model - The model data.
 * @returns The layer data of every preset and stage.
 */
export function buildLayerTable(targets: PresetTargets, model: ModelData): LayerTable {
  return {
    stemiProximalLad: presetData(targets, "stemiProximalLad", model.stemiProximalLad),
    stemiAnteroseptal: presetData(targets, "stemiAnteroseptal", model.stemiAnteroseptal),
    stemiAnterolateral: presetData(targets, "stemiAnterolateral", model.stemiAnterolateral),
    stemiHighLateral: presetData(targets, "stemiHighLateral", model.stemiHighLateral),
    stemiInferiorRca: presetData(targets, "stemiInferiorRca", model.stemiInferiorRca),
    stemiInferiorRcaRv: presetData(targets, "stemiInferiorRcaRv", model.stemiInferiorRcaRv),
    stemiInferolateralLcx: presetData(
      targets,
      "stemiInferolateralLcx",
      model.stemiInferolateralLcx,
    ),
    stemiPosterior: presetData(targets, "stemiPosterior", model.stemiPosterior),
    deWinter: presetData(targets, "deWinter", model.deWinter),
    hyperacuteT: presetData(targets, "hyperacuteT", model.hyperacuteT),
    wellensA: presetData(targets, "wellensA", model.wellensA),
    wellensB: presetData(targets, "wellensB", model.wellensB),
    nsteLateral: presetData(targets, "nsteLateral", model.nsteLateral),
    nsteInferior: presetData(targets, "nsteInferior", model.nsteInferior),
    diffuseSubendocardial: presetData(
      targets,
      "diffuseSubendocardial",
      model.diffuseSubendocardial,
    ),
  };
}
