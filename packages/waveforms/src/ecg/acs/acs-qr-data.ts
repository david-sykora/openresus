import type { EcgPathologyPresetId } from "@openresus/protocol";

import type { QrSpec } from "./model-data.js";

/**
 * The Q/R layers of the STEMI presets, as model data, the same in the
 * stages `evolved` and `old`: the early pulse of the QRS in millimetres (a heart vector; 20 ms
 * after the QRS onset, 7.5 ms wide), the share of the QRS forces towards the infarct that is lost (R
 * loss) with its direction, the share of the removed force that single chest leads get back
 * (`chestShare`, AM-02) and the R gain pulse of the presets whose R grows (`gain`, AM-03). The values
 * were fitted so that the territory leads get a pathological Q wave or a QS complex in at least two
 * contiguous leads without a W shape (twelve-lead.md section 6) and are pinned by the stage tests;
 * `stemiPosterior` loses the forces towards the back and gains an anterior R pulse instead, which
 * gives its tall R wave in V1 and V2 and leaves the limb leads as they are.
 */
export type StemiPresetId = Extract<
  EcgPathologyPresetId,
  | "stemiProximalLad"
  | "stemiAnteroseptal"
  | "stemiAnterolateral"
  | "stemiHighLateral"
  | "stemiInferiorRca"
  | "stemiInferiorRcaRv"
  | "stemiInferolateralLcx"
  | "stemiPosterior"
>;

export const ACS_QR: Readonly<Record<StemiPresetId, QrSpec>> = {
  stemiProximalLad: {
    vectorMm: { x: -0.63, y: 0.77, z: -1.89 },
    lossFraction: 1,
    lossDirectionMm: { x: 0.35, y: -0.17, z: 0.92 },
  },
  stemiAnteroseptal: {
    vectorMm: { x: 0, y: -0.28, z: -2.1 },
    lossFraction: 1,
    lossDirectionMm: { x: 0, y: 0.14, z: 0.99 },
  },
  stemiAnterolateral: {
    vectorMm: { x: -0.264, y: -1.034, z: -1.714 },
    lossFraction: 1,
    lossDirectionMm: { x: 0.374, y: -0.1, z: 0.881 },
    chestShare: { V2: -0.388, V3: -1.814 },
  },
  stemiHighLateral: {
    vectorMm: { x: -3.385, y: -1.207, z: -0.623 },
    lossFraction: 1,
    lossDirectionMm: { x: 1.146, y: -0.029, z: 0.078 },
    chestShare: { V1: 1, V2: 0.95, V3: 0.95, V4: 0.95, V5: 0.95, V6: 0.95 },
  },
  stemiInferiorRca: {
    vectorMm: { x: 1.407, y: -0.71, z: 1.098 },
    lossFraction: 1,
    lossDirectionMm: { x: 0.202, y: 2.057, z: -0.061 },
  },
  stemiInferiorRcaRv: {
    vectorMm: { x: 1.407, y: -0.71, z: 1.098 },
    lossFraction: 1,
    lossDirectionMm: { x: 0.202, y: 2.057, z: -0.061 },
  },
  stemiInferolateralLcx: {
    vectorMm: { x: 1.407, y: -0.71, z: 1.098 },
    lossFraction: 1,
    lossDirectionMm: { x: 0.202, y: 2.057, z: -0.061 },
    gain: { centre: 0.4, sigma: 0.15, vectorMm: { x: 0, y: 0, z: 3.5 } },
  },
  stemiPosterior: {
    vectorMm: { x: 0, y: 0, z: 0.4 },
    lossFraction: 0.5,
    lossDirectionMm: { x: 0, y: 0, z: -1 },
    gain: { centre: 0.43, sigma: 0.13, vectorMm: { x: 0, y: 0, z: 7 } },
  },
};
