import type { EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import type { ChestLead } from "../ecg-lead.js";
import type { HeartVector } from "../heart-vector.js";

/**
 * The data of the ACS layers (twelve-lead.md section 4): what a preset adds to a
 * conducted beat. The types are internal to the waveform engine; the production table of the
 * fifteen presets is {@link ACS_LAYER_TABLE} (built from `preset-targets.json` and the model
 * data). All amplitudes are in millimetres at 10 mm/mV.
 */

/** Millimetres per millivolt of the layer data (the ECG gain of twelve-lead.md). */
export const MM_PER_MV = 10;

/**
 * The shape of the ST segment between the J point and the peak of the T wave, as measured on
 * the ST layer alone: `straight` stays level, `convex` bulges away from the baseline, `concave` dips towards
 * it, `upsloping` returns towards it, `horizontalOrDownsloping` moves further from it, and
 * `straightOrConvex` is the mild convex form that passes as either.
 */
export type StShape =
  "concave" | "straight" | "straightOrConvex" | "convex" | "upsloping" | "horizontalOrDownsloping";

/** A correction in millimetres for each chest lead. */
export type ChestCorrectionsMm = Readonly<Record<ChestLead, number>>;

/**
 * The share of the force the R loss removes that is added back to single chest leads
 * (AM-02): 1 restores the lead fully, 0 (or no entry) leaves the loss as it is, a negative share
 * removes more. Only chest leads can have one, so a limb lead keeps the exact loss.
 */
export type ChestShares = Readonly<Partial<Record<ChestLead, number>>>;

/**
 * The ST layer: a plateau from the J point into the T wave along `vectorMm`, plus a per-lead
 * correction of the chest leads for what one dipole cannot produce. At the J point lead `L`
 * changes by `projection(vectorMm, L) + chestCorrectionMm[L]` (chest leads only). The part
 * `normalJOffsetMm[L]` of a chest correction does not scale with the ST value.
 */
export interface StLayer {
  /** The ST vector (x left, y inferior, z anterior) in millimetres at the full ST value. */
  readonly vectorMm: HeartVector;
  /** The additional ST change of each chest lead in millimetres; limb leads never get one. */
  readonly chestCorrectionMm: ChestCorrectionsMm;
  /**
   * The part of `chestCorrectionMm` that offsets the J level of the normal template, so that the
   * drawn total at J is the depression the preset means at every ST value: it scales with the
   * stage factor but not with the ST value. None (0 in every lead) when omitted.
   */
  readonly normalJOffsetMm?: ChestCorrectionsMm;
  /** The shape of the segment. */
  readonly shape: StShape;
}

/** One pulse of the T layer, shaped like the template's main T pulse. */
export interface TPulseLayer {
  /** Height of the peak as a heart vector in millimetres. */
  readonly vectorMm: HeartVector;
  /** Shift of the peak from the template's T peak in milliseconds at a beat interval of one second (negative: earlier). */
  readonly offsetMs: number;
  /** Factor of the widths of the template's T pulse (greater than 0; 1 is the template's width). */
  readonly widthFactor: number;
  /** The additional change of each chest lead at the peak in millimetres. */
  readonly chestCorrectionMm: ChestCorrectionsMm;
  /**
   * Whether the pulse is coupled to the ST layer: it then scales with `stMm / defaultStMm`
   * (1 for a preset without an ST value), not with the stage factor. Off when omitted: the pulse does
   * not scale.
   */
  readonly coupledToSt?: boolean;
}

/** The T layer: one or two T pulses (a negative pulse after a positive one is a biphasic T). */
export interface TLayer {
  /** The pulses, in any order. */
  readonly pulses: readonly TPulseLayer[];
}

/**
 * The R loss of the Q/R layer: the share of each QRS force of the template that
 * points towards the infarct and is removed, so the leads that face the infarct lose R amplitude
 * and the early pulse of the layer becomes a Q wave of the pathological duration. It changes the
 * QRS vectors of the template (the pulses of the waves q, r and s, up to the J point), so
 * Einthoven's and Goldberger's identities stay exact and the ST level at J is the one of the ST layer.
 */
export interface RLossLayer {
  /** The share of the component towards the infarct that is removed, from 0 to 1. */
  readonly fraction: number;
  /** The direction of the lost forces, towards the infarct; only its direction counts. */
  readonly directionMm: HeartVector;
  /** The share of the removed force that each chest lead gets back; none when omitted (AM-02). */
  readonly chestShare?: ChestShares;
}

/**
 * The R gain pulse of the Q/R layer (AM-03): a pulse of the shape of the early pulse whose
 * position and width are fractions of the QRS duration, for the presets whose R grows (a posterior
 * infarct) instead of shrinking.
 */
export interface RGainLayer {
  /** The position of the peak as a fraction of the QRS duration after the QRS onset. */
  readonly centre: number;
  /** The standard deviation of the pulse as a fraction of the QRS duration (greater than 0). */
  readonly sigma: number;
  /** Height of the peak as a heart vector in millimetres. */
  readonly vectorMm: HeartVector;
}

/** The Q/R layer: one early pulse of the QRS, the R loss and the R gain pulse. */
export interface QrLayer {
  /** Height of the peak of the early pulse as a heart vector in millimetres. */
  readonly vectorMm: HeartVector;
  /** The loss of R amplitude towards the infarct; none when omitted. */
  readonly rLoss?: RLossLayer;
  /** The R gain pulse; none when omitted. */
  readonly gain?: RGainLayer;
}

/** The layers of one preset in one stage. */
export interface LayerSet {
  /** The factor of the ST layer and its chest correction in this stage (twelve-lead.md section 6; 1 for a preset without stages). */
  readonly stFactor: number;
  /** The ST layer, if the pattern has one. */
  readonly st?: StLayer;
  /** The T layer, if the pattern changes the T wave. */
  readonly t?: TLayer;
  /** The Q/R layer, if the pattern has one. */
  readonly qr?: QrLayer;
  /**
   * Whether the T wave of the set keeps its height at the T peak at every ST value: a T pulse
   * along the ST layer (the shape of the template's main T pulse, peak at the T peak) takes back
   * what the ST value adds to the ST layer at the T peak over the default ST value. Off when
   * omitted: the ST layer at the T peak follows the ST value.
   */
  readonly holdsTPeak?: boolean;
}

/** The layer sets of a preset: one for a preset without stages, one per stage for a STEMI preset. */
export interface PresetLayerData {
  /** The layers of a preset without stages. */
  readonly natural?: LayerSet;
  /** The layers of each stage of a STEMI preset. */
  readonly stages?: Readonly<Partial<Record<EcgPathologyStage, LayerSet>>>;
}

/** The layer data of every preset. */
export type LayerTable = Readonly<Record<EcgPathologyPresetId, PresetLayerData>>;
