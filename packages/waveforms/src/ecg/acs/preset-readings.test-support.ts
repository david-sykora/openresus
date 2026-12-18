import type { EcgPathology } from "@openresus/protocol";

import { ECG_LEADS } from "../ecg-lead.js";
import {
  leadRecord,
  leadValue,
  measureBeat,
  sinusRhythm,
} from "../measure/beat-fixtures.test-support.js";
import {
  baselineMv,
  jPointMs,
  measureLead,
  qrsPeakToPeakMv,
  qrsSpanOf,
  valueAtMs,
} from "../measure/beat-measures.test-support.js";
import { isPathologicalQ } from "../measure/criteria.test-support.js";
import { qrsLobesOf } from "../measure/qrs-lobes.test-support.js";
import { rWaveDurationMs, tWaveShapeOf } from "../measure/wave-shapes.test-support.js";
import { MAIN_T_CENTRE_MS } from "../template-data-narrow.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";
import { qrsDipHighMm } from "./qr-readings.test-support.js";
import { tReRiseMmOf, tTailMinMmOf, tTurnsOf } from "./t-readings.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { MeasuredBeat } from "../measure/beat-fixtures.test-support.js";
import type { LeadValues } from "../measure/criteria.test-support.js";
import type { LayerTable } from "./layer-data.js";

/**
 * The readings of the preset tests (not exported from the package): one beat of the rhythm
 * `sinus` at 60 beats per minute with a fixed seed and no overlays, measured in all twelve leads
 * as `docs/architecture/twelve-lead.md` section 1 defines, in millimetres and milliseconds.
 */

/** Millimetres per millivolt. */
const MM = 10;

/** QRS duration of the measured beat in milliseconds. */
export const QRS_MS = 90;

/** The measurements of one lead of one beat. */
export interface LeadReading {
  /** R in millimetres. */
  readonly rMm: number;
  /** S in millimetres (at most 0). */
  readonly sMm: number;
  /** Duration of the R wave in milliseconds. */
  readonly rDurationMs: number;
  /** Whether the QRS has no positive deflection. */
  readonly isQs: boolean;
  /** Duration of the Q wave in milliseconds; 0 when the QRS does not start downwards. */
  readonly qDurationMs: number;
  /** Depth of the Q wave in millimetres; 0 when there is none. */
  readonly qDepthMm: number;
  /** Whether the Q wave is pathological. */
  readonly pathologicalQ: boolean;
  /** Peak to peak size of the QRS in millimetres. */
  readonly qrsMm: number;
  /** The number of lobes of the QRS (`qrsLobesOf`: the phases of at least 0.5 mm). */
  readonly qrsLobes: number;
  /** The highest value of the QRS from the first sample at or below -0.5 mm to its lowest sample in millimetres; `null` when the QRS never reaches -0.5 mm (AM-01). */
  readonly qrsDipHighMm: number | null;
  /** ST at J in millimetres. */
  readonly stJMm: number;
  /** ST 80 ms after J in millimetres. */
  readonly st80Mm: number;
  /** The signed T extreme with the larger magnitude in millimetres. */
  readonly tPeakMm: number;
  /** The highest value of the T window in millimetres (at least 0). */
  readonly tPositiveMm: number;
  /** The lowest value of the T window in millimetres (at most 0). */
  readonly tNegativeMm: number;
  /** Whether the positive part of the T wave comes before the negative part. */
  readonly positiveFirst: boolean;
  /** The signal minus the baseline at the peak time of the normal template's T wave, J + 198 ms at one second, in millimetres. */
  readonly tAtTpMm: number;
  /** The lowest value from the highest value of the T window to the T end (inclusive) in millimetres (at most 0). */
  readonly tTerminalMinMm: number;
  /**
   * The lowest signal minus the baseline from J + 198 ms (the T-peak time of the normal template)
   * to the T end in millimetres.
   */
  readonly tTailMinMm: number;
  /**
   * The number of turns of the signal from J + 80 ms to the T end with a hysteresis of 0.3 mm: at
   * most 1 for a single hump.
   */
  readonly tTurns: number;
  /**
   * How far the signal rises again after the first maximum of the T window, in millimetres: 0 for
   * a single lobe.
   */
  readonly tReRiseMm: number;
}

/** The readings of the twelve leads. */
export type Reading = Readonly<Record<EcgLead, LeadReading>>;

function leadReading(beat: MeasuredBeat, lead: EcgLead): LeadReading {
  const signal = leadValue(beat.leads, lead);
  const measures = measureLead(signal, beat.beat, beat.tEndMs);
  const shape = tWaveShapeOf(signal, beat.beat, beat.tEndMs);
  return {
    rMm: measures.rMv * MM,
    sMm: measures.sMv * MM,
    rDurationMs: rWaveDurationMs(qrsSpanOf(signal, beat.beat)),
    isQs: measures.isQs,
    qDurationMs: measures.q?.durationMs ?? 0,
    qDepthMm: (measures.q?.depthMv ?? 0) * MM,
    pathologicalQ: isPathologicalQ(measures),
    qrsMm: qrsPeakToPeakMv(signal, beat.beat) * MM,
    qrsLobes: qrsLobesOf(qrsSpanOf(signal, beat.beat)).length,
    qrsDipHighMm: qrsDipHighMm(qrsSpanOf(signal, beat.beat)),
    stJMm: measures.stJMv * MM,
    st80Mm: measures.st80Mv * MM,
    tPeakMm: measures.t.peakMv * MM,
    tPositiveMm: measures.t.positiveMv * MM,
    tNegativeMm: measures.t.negativeMv * MM,
    positiveFirst: shape.positiveAtMs < shape.negativeAtMs,
    tTerminalMinMm: shape.afterPeakMv * MM,
    tTailMinMm: tTailMinMmOf(signal, beat.beat, beat.tEndMs),
    tTurns: tTurnsOf(signal, beat.beat, beat.tEndMs),
    tReRiseMm: tReRiseMmOf(signal, beat.beat, beat.tEndMs),
    tAtTpMm:
      (valueAtMs(signal, jPointMs(beat.beat) + MAIN_T_CENTRE_MS) - baselineMv(signal, beat.beat)) *
      MM,
  };
}

/**
 * The readings of the measured beat with a pathology.
 *
 * @param pathology - The pathology; none when omitted.
 * @param table - The layer data; the production table when omitted.
 * @returns The twelve leads.
 */
export function readingOf(pathology?: EcgPathology, table: LayerTable = ACS_LAYER_TABLE): Reading {
  return readingOfBeat(
    measureBeat(sinusRhythm({ morphology: "normal", qrsMs: QRS_MS }), pathology, table),
  );
}

/**
 * The readings of a measured beat, whatever its sample rate and window (the sampling tests of
 * draw the beat at 1 kHz and with shifted windows).
 *
 * @param beat - The beat in the twelve leads.
 * @returns The twelve leads.
 */
export function readingOfBeat(beat: MeasuredBeat): Reading {
  return leadRecord((lead) => leadReading(beat, lead));
}

/** The readings of the same beat without a pathology: the normal template. */
export const NORMAL_READING: Reading = readingOf();

/**
 * A number of every lead of a reading.
 *
 * @param reading - The readings.
 * @param pick - Takes the number from the reading of a lead.
 * @returns The numbers by lead.
 */
export function valuesOf(reading: Reading, pick: (lead: LeadReading) => number): LeadValues {
  return leadRecord((lead) => pick(leadValue(reading, lead)));
}

/**
 * What the pathology adds to the ST level at J of every lead: the beat with it minus the beat
 * without it (twelve-lead.md section 4).
 *
 * @param reading - The readings with the pathology.
 * @returns The change in millimetres by lead.
 */
export function stChangeMm(reading: Reading): LeadValues {
  return leadRecord(
    (lead) => leadValue(reading, lead).stJMm - leadValue(NORMAL_READING, lead).stJMm,
  );
}

/** The leads, for loops over a reading. */
export const READING_LEADS: readonly EcgLead[] = ECG_LEADS;
