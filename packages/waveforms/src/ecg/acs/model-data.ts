import { CHEST_LEADS } from "../ecg-lead.js";
import { LEAD_VECTORS, projectOnLead } from "../heart-vector.js";

import type { ChestLead } from "../ecg-lead.js";
import type { HeartVector } from "../heart-vector.js";
import type { ChestCorrectionsMm, ChestShares, RGainLayer, TPulseLayer } from "./layer-data.js";

/**
 * How the model data of the ACS presets is written: a T pulse is described by the
 * height it gives the leads that are independent in the model (lead I, lead II and the six chest
 * leads), which is how the clinical targets are stated, and converted to the heart vector and the
 * chest corrections of {@link TPulseLayer} here. Heights are in millimetres at 10 mm/mV.
 */

/** The height of a pulse at its peak in the eight independent leads, in millimetres. */
export interface PulsePeaksMm {
  readonly I: number;
  readonly II: number;
  readonly V1: number;
  readonly V2: number;
  readonly V3: number;
  readonly V4: number;
  readonly V5: number;
  readonly V6: number;
}

/** The heights of a pulse as a list in the order I, II, V1, V2, V3, V4, V5, V6 (millimetres). */
export type PeakList = readonly [number, number, number, number, number, number, number, number];

/** A T pulse of the model data: where it lies and how high it is in each lead. */
export interface TPulseSpec {
  /** Shift of the peak from the template's T peak in milliseconds at a beat interval of one second. */
  readonly offsetMs: number;
  /** Factor of the widths of the template's main T pulse. */
  readonly widthFactor: number;
  /** The height of the pulse in the independent leads. */
  readonly peaksMm: PulsePeaksMm;
  /** Whether the pulse is coupled to the ST layer: it scales with `stMm / defaultStMm`; off when omitted. */
  readonly coupledToSt?: boolean;
}

/** The Q/R data of a stage: the early pulse, the share of R amplitude lost towards the infarct and the R gain pulse. */
export interface QrSpec {
  /** Height of the early pulse of the QRS as a heart vector in millimetres. */
  readonly vectorMm: HeartVector;
  /** The share of the QRS forces towards the infarct that is lost (0 to 1). */
  readonly lossFraction: number;
  /** The direction of the lost forces; the direction of the ST vector when omitted. */
  readonly lossDirectionMm?: HeartVector;
  /**
   * The share of the removed force that each chest lead gets back (a negative share removes
   * more); none when omitted (AM-02).
   */
  readonly chestShare?: ChestShares;
  /** The R gain pulse; none when omitted (AM-03). */
  readonly gain?: RGainLayer;
}

/** The model data of one preset in one stage (or in its natural state): what the JSON does not hold. */
export interface LayerModel {
  /** The T pulses, one or two. */
  readonly t?: readonly TPulseSpec[];
  /** The Q/R layer. */
  readonly qr?: QrSpec;
}

/**
 * A T pulse of the model data from a list of heights.
 *
 * @param offsetMs - Shift of the peak from the template's T peak in milliseconds.
 * @param widthFactor - Factor of the widths of the template's main T pulse.
 * @param peaks - Heights in millimetres in the order I, II, V1, V2, V3, V4, V5, V6.
 * @returns The pulse specification.
 */
export function pulse(offsetMs: number, widthFactor: number, peaks: PeakList): TPulseSpec {
  const [I, II, V1, V2, V3, V4, V5, V6] = peaks;
  return { offsetMs, widthFactor, peaksMm: { I, II, V1, V2, V3, V4, V5, V6 } };
}

/**
 * A T pulse of the model data that is coupled to the ST layer: it compensates the terminal
 * part of the ST change, so it scales with `stMm / defaultStMm` like the ST layer.
 *
 * @param offsetMs - Shift of the peak from the template's T peak in milliseconds.
 * @param widthFactor - Factor of the widths of the template's main T pulse.
 * @param peaks - Heights in millimetres in the order I, II, V1, V2, V3, V4, V5, V6.
 * @returns The pulse specification with the coupling flag.
 */
export function coupledPulse(offsetMs: number, widthFactor: number, peaks: PeakList): TPulseSpec {
  return { ...pulse(offsetMs, widthFactor, peaks), coupledToSt: true };
}

/** The height of a pulse in a chest lead. */
function chestHeight(peaks: PulsePeaksMm, lead: ChestLead): number {
  switch (lead) {
    case "V1":
      return peaks.V1;
    case "V2":
      return peaks.V2;
    case "V3":
      return peaks.V3;
    case "V4":
      return peaks.V4;
    case "V5":
      return peaks.V5;
    case "V6":
      return peaks.V6;
  }
}

/**
 * The heart vector and the chest corrections that give a pulse the heights of a specification.
 * Lead I and lead II fix x and y exactly (and so every limb lead); z is the least-squares fit
 * of the chest leads, and the chest corrections make up the rest.
 *
 * @param spec - The pulse.
 * @returns The pulse layer.
 */
export function tPulseOf(spec: TPulseSpec): TPulseLayer {
  const { peaksMm } = spec;
  const x = peaksMm.I;
  const y = (peaksMm.II - LEAD_VECTORS.II.x * x) / LEAD_VECTORS.II.y;
  const fit = CHEST_LEADS.reduce(
    (sums, lead) => {
      // A destructured computed key is a typed lookup of the twelve lead vectors.
      const { [lead]: leadVector } = LEAD_VECTORS;
      const gain = leadVector.z;
      const rest = chestHeight(peaksMm, lead) - projectOnLead({ x, y, z: 0 }, lead);
      return { top: sums.top + gain * rest, bottom: sums.bottom + gain * gain };
    },
    { top: 0, bottom: 0 },
  );
  const vectorMm: HeartVector = { x, y, z: fit.top / fit.bottom };
  const correction = (lead: ChestLead): number =>
    chestHeight(peaksMm, lead) - projectOnLead(vectorMm, lead);
  const chestCorrectionMm: ChestCorrectionsMm = {
    V1: correction("V1"),
    V2: correction("V2"),
    V3: correction("V3"),
    V4: correction("V4"),
    V5: correction("V5"),
    V6: correction("V6"),
  };
  return {
    vectorMm,
    offsetMs: spec.offsetMs,
    widthFactor: spec.widthFactor,
    chestCorrectionMm,
    ...(spec.coupledToSt === true ? { coupledToSt: true } : {}),
  };
}
