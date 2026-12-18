import type { EcgPathology, EcgPathologyValue } from "@openresus/protocol";

import { scaleVector } from "../heart-vector.js";
import { MM_PER_MV } from "./layer-data.js";
import { layerSetOf, stScaleOf, stStageFactorOf, stValueFactorOf } from "./layer-table.js";
import { stPeakFactor } from "./st-envelope.js";

import type { ChestLead } from "../ecg-lead.js";
import type { HeartVector } from "../heart-vector.js";
import type {
  ChestCorrectionsMm,
  ChestShares,
  LayerSet,
  LayerTable,
  QrLayer,
  StLayer,
  StShape,
} from "./layer-data.js";

/**
 * The layers of one beat, scaled for the pathology value and converted to millivolts: what the
 * renderer adds. They do not scale with the rhythm's amplitude.
 */

/** A change of each chest lead in millivolts. */
export type ChestOffsetsMv = Readonly<Record<ChestLead, number>>;

/** The ST layer of a beat. */
export interface ScaledStLayer {
  /** The ST vector in millivolts at the J point. */
  readonly vector: HeartVector;
  /** The additional change of each chest lead in millivolts. */
  readonly chest: ChestOffsetsMv;
  /** The shape of the segment. */
  readonly shape: StShape;
}

/** One T pulse of a beat. */
export interface ScaledTPulse {
  /** The peak as a heart vector in millivolts. */
  readonly vector: HeartVector;
  /** Shift of the peak in milliseconds at one second. */
  readonly offsetMs: number;
  /** Factor of the widths of the template's T pulse. */
  readonly widthFactor: number;
  /** The additional change of each chest lead at the peak in millivolts. */
  readonly chest: ChestOffsetsMv;
}

/** The R loss of a beat: the direction of the infarct as a unit vector. */
export interface ScaledRLoss {
  /** The share of the component towards the infarct that is removed. */
  readonly fraction: number;
  /** The unit vector of the infarct direction. */
  readonly direction: HeartVector;
  /** The share of the removed force that each chest lead gets back (0 for a lead without one). */
  readonly chestShare: Readonly<Record<ChestLead, number>>;
}

/** The R gain pulse of a beat. */
export interface ScaledRGain {
  /** The position of the peak as a fraction of the QRS duration after the QRS onset. */
  readonly centre: number;
  /** The standard deviation as a fraction of the QRS duration. */
  readonly sigma: number;
  /** The peak as a heart vector in millivolts. */
  readonly vector: HeartVector;
}

/** The layers a beat gets. */
export interface BeatLayers {
  /** The ST layer. */
  readonly st?: ScaledStLayer;
  /** The T pulses. */
  readonly t?: readonly ScaledTPulse[];
  /** The peak of the early QRS pulse in millivolts. */
  readonly qr?: HeartVector;
  /** The loss of R amplitude towards the infarct. */
  readonly rLoss?: ScaledRLoss;
  /** The R gain pulse. */
  readonly rGain?: ScaledRGain;
}

/**
 * Chooses the layers of a beat by the session time of its start, the earliest part of
 * the beat (its P wave, or its QRS onset when the P wave lies after the QRS or is missing): a beat
 * that starts before the change of the pathology gets the previous value's layers, every later
 * beat the current one's. `undefined` means the beat is drawn without a layer.
 */
export type BeatLayerSource = (beatStartMs: number) => BeatLayers | undefined;

function convertChest(corrections: ChestCorrectionsMm, factor: number): ChestOffsetsMv {
  const convert = (mm: number): number => (factor * mm) / MM_PER_MV;
  return {
    V1: convert(corrections.V1),
    V2: convert(corrections.V2),
    V3: convert(corrections.V3),
    V4: convert(corrections.V4),
    V5: convert(corrections.V5),
    V6: convert(corrections.V6),
  };
}

/** The six chest leads of a function of the lead. */
function chestOffsets(convert: (lead: ChestLead) => number): ChestOffsetsMv {
  return {
    V1: convert("V1"),
    V2: convert("V2"),
    V3: convert("V3"),
    V4: convert("V4"),
    V5: convert("V5"),
    V6: convert("V6"),
  };
}

/** The normal J offset of the ST layer in a chest lead in millimetres, 0 without one. */
function normalJOffsetOf(st: StLayer, lead: ChestLead): number {
  if (st.normalJOffsetMm === undefined) {
    return 0;
  }
  const { [lead]: mm } = st.normalJOffsetMm;
  return mm;
}

/** The chest correction of the ST layer without the normal J offset, in millimetres. */
function scaledCorrectionOf(st: StLayer, lead: ChestLead): number {
  const { [lead]: correctionMm } = st.chestCorrectionMm;
  return correctionMm - normalJOffsetOf(st, lead);
}

/**
 * The chest change of the ST layer in millivolts: the correction without the normal J offset
 * scaled by the ST scale, plus the offset scaled by the stage factor alone.
 */
function stChestOf(st: StLayer, stScale: number, stageFactor: number): ChestOffsetsMv {
  return chestOffsets(
    (lead) =>
      (stScale * scaledCorrectionOf(st, lead) + stageFactor * normalJOffsetOf(st, lead)) /
      MM_PER_MV,
  );
}

/**
 * The T pulse of a set that holds its T peak: it takes back what the ST value adds to the ST
 * layer at the T peak over the default ST value (the ST scale minus the stage factor, times the
 * value of the shape at the T peak), in every lead. None where the value adds nothing.
 */
function heldTPulse(st: StLayer, scales: LayerScales): ScaledTPulse | undefined {
  const excess = (scales.st - scales.stage) * stPeakFactor(st.shape);
  return excess === 0
    ? undefined
    : {
        vector: scaleVector(st.vectorMm, -excess / MM_PER_MV),
        offsetMs: 0,
        widthFactor: 1,
        chest: chestOffsets((lead) => (-excess * scaledCorrectionOf(st, lead)) / MM_PER_MV),
      };
}

function shareOf(shares: ChestShares | undefined, lead: ChestLead): number {
  // A destructured computed key is a typed lookup of the six chest leads.
  const { [lead]: share } = shares ?? {};
  return share ?? 0;
}

/** The chest shares of an R loss with 0 for every lead the data gives none. */
function chestSharesOf(shares: ChestShares | undefined): Readonly<Record<ChestLead, number>> {
  return {
    V1: shareOf(shares, "V1"),
    V2: shareOf(shares, "V2"),
    V3: shareOf(shares, "V3"),
    V4: shareOf(shares, "V4"),
    V5: shareOf(shares, "V5"),
    V6: shareOf(shares, "V6"),
  };
}

/** The R loss of a Q/R layer with its direction normalised; none for a zero direction or fraction. */
function scaledRLoss(qr: QrLayer): ScaledRLoss | undefined {
  const { rLoss } = qr;
  if (rLoss === undefined || rLoss.fraction === 0) {
    return undefined;
  }
  const length = Math.hypot(rLoss.directionMm.x, rLoss.directionMm.y, rLoss.directionMm.z);
  return length === 0
    ? undefined
    : {
        fraction: rLoss.fraction,
        direction: scaleVector(rLoss.directionMm, 1 / length),
        chestShare: chestSharesOf(rLoss.chestShare),
      };
}

function optionalRLoss(qr: QrLayer): Pick<BeatLayers, "rLoss"> {
  const rLoss = scaledRLoss(qr);
  return rLoss === undefined ? {} : { rLoss };
}

function optionalRGain(qr: QrLayer): Pick<BeatLayers, "rGain"> {
  const { gain } = qr;
  return gain === undefined
    ? {}
    : {
        rGain: {
          centre: gain.centre,
          sigma: gain.sigma,
          vector: scaleVector(gain.vectorMm, 1 / MM_PER_MV),
        },
      };
}

/** The factors a pathology value gives the layers of its set. */
interface LayerScales {
  /** The factor of the ST layer: the ST value factor times the stage factor. */
  readonly st: number;
  /** The factor of the normal J offset of the ST layer: the stage factor. */
  readonly stage: number;
  /** The factor of a T pulse coupled to the ST layer: the ST value factor. */
  readonly coupled: number;
}

/**
 * The T pulses of a set, scaled and in millivolts, with the pulse of a set that holds its T peak;
 * `undefined` when the set has none.
 */
function tPulsesOf(set: LayerSet, scales: LayerScales): readonly ScaledTPulse[] | undefined {
  const pulses = (set.t?.pulses ?? []).map((pulse): ScaledTPulse => {
    const scale = pulse.coupledToSt === true ? scales.coupled : 1;
    return {
      vector: scaleVector(pulse.vectorMm, scale / MM_PER_MV),
      offsetMs: pulse.offsetMs,
      widthFactor: pulse.widthFactor,
      chest: convertChest(pulse.chestCorrectionMm, scale),
    };
  });
  const held =
    set.holdsTPeak === true && set.st !== undefined ? heldTPulse(set.st, scales) : undefined;
  const all = held === undefined ? pulses : [...pulses, held];
  return set.t === undefined && held === undefined ? undefined : all;
}

/**
 * The layers of a set, scaled and in millivolts; `undefined` when the set has none.
 *
 * @param set - The layer set.
 * @param scales - The factors of the pathology value.
 */
function scaledLayers(set: LayerSet, scales: LayerScales): BeatLayers | undefined {
  const { st, qr } = set;
  const t = tPulsesOf(set, scales);
  const layers: BeatLayers = {
    ...(st === undefined
      ? {}
      : {
          st: {
            vector: scaleVector(st.vectorMm, scales.st / MM_PER_MV),
            chest: stChestOf(st, scales.st, scales.stage),
            shape: st.shape,
          },
        }),
    ...(t === undefined ? {} : { t }),
    ...(qr === undefined ? {} : { qr: scaleVector(qr.vectorMm, 1 / MM_PER_MV) }),
    ...(qr === undefined ? {} : optionalRLoss(qr)),
    ...(qr === undefined ? {} : optionalRGain(qr)),
  };
  return st === undefined && t === undefined && qr === undefined ? undefined : layers;
}

/**
 * The layers a pathology value gives a beat.
 *
 * @param table - The layer data.
 * @param value - Preset, ST value and stage.
 * @returns The scaled layers, or `undefined` for `none` and for a value without layers.
 */
function layersOfValue(table: LayerTable, value: EcgPathologyValue): BeatLayers | undefined {
  const set = layerSetOf(table, value);
  return set === undefined
    ? undefined
    : scaledLayers(set, {
        st: stScaleOf(value, set),
        stage: stStageFactorOf(value, set),
        coupled: stValueFactorOf(value),
      });
}

/**
 * The layer source of a snapshot's pathology.
 *
 * @param pathology - The pathology of the query, or `undefined` for none.
 * @param table - The layer data.
 * @returns The source, or `undefined` when neither the current nor the previous value has a
 *   layer, so the engine draws the beats without layers.
 */
export function createLayerSource(
  pathology: EcgPathology | undefined,
  table: LayerTable,
): BeatLayerSource | undefined {
  if (pathology === undefined) {
    return undefined;
  }
  const current = layersOfValue(table, pathology);
  const previous = layersOfValue(table, pathology.previous);
  if (current === undefined && previous === undefined) {
    return undefined;
  }
  return (beatStartMs) => (beatStartMs < pathology.sinceMs ? previous : current);
}
