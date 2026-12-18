import { PatientRhythmSchema } from "@openresus/protocol";
import type { EcgPathology, PatientRhythm } from "@openresus/protocol";

import { createBeatSchedule } from "../../schedule/create-beat-schedule.js";
import { FIXTURE_SEED } from "../../schedule/fixtures.test-support.js";
import { ACS_LAYER_TABLE } from "../acs/layer-table.js";
import { drawBeat } from "../beat-render.js";
import { ECG_LEADS } from "../ecg-lead.js";
import { parseEcgLeadsInput } from "../ecg-leads-input.js";
import { renderLeads } from "../ecg-render.js";
import { createVectorBuffer, projectBuffer } from "../vector-buffer.js";

import type { LayerTable } from "../acs/layer-data.js";
import type { BeatTemplate } from "../beat-template.js";
import type { EcgLead } from "../ecg-lead.js";
import type { BeatTiming, LeadSignal } from "./beat-measures.test-support.js";

/**
 * Test helpers of the 12-lead tests (not exported from the package): a sinus rhythm at 60 beats
 * per minute of a given morphology, drawn in all twelve leads around one beat.
 */

/** Samples per second of the measured leads. */
export const MEASURE_RATE_HZ = 500;

/** Time before the QRS onset that the measured window contains, in milliseconds. */
const LEAD_IN_MS = 300;

/** Time after the QRS onset that the measured window contains, in milliseconds. */
const LEAD_OUT_MS = 800;

/** QT interval of the reference patient (median of section 3 of `twelve-lead.md`) in milliseconds. */
export const REFERENCE_QT_MS = 396;

/** Index of the beat that is measured (the first beats of a rhythm have no beat before them). */
const MEASURED_BEAT_INDEX = 3;

/** One measured beat in all twelve leads. */
export interface MeasuredBeat {
  /** The rhythm. */
  readonly rhythm: PatientRhythm;
  /** The twelve leads around the beat. */
  readonly leads: Readonly<Record<EcgLead, LeadSignal>>;
  /** Where the beat lies. */
  readonly beat: BeatTiming;
  /** Session time of the P wave onset in milliseconds; absent when the beat has no P wave. */
  readonly pWaveAtMs?: number;
  /** Session time of the T end (QRS onset plus the reference QT). */
  readonly tEndMs: number;
}

/** What differs between the sinus rhythms that the tests measure. */
export interface SinusFixtureOptions {
  /** The morphology of the sinus generator. */
  readonly morphology: string;
  /** The QRS duration in milliseconds. */
  readonly qrsMs: number;
  /** Rate in beats per minute; 60 when omitted. */
  readonly rateBpm?: number;
}

/**
 * A value for each of the twelve leads.
 *
 * @param make - Gives the value of a lead.
 * @returns The record over all leads.
 */
export function leadRecord<TItem>(make: (lead: EcgLead) => TItem): Record<EcgLead, TItem> {
  return {
    I: make("I"),
    II: make("II"),
    III: make("III"),
    aVR: make("aVR"),
    aVL: make("aVL"),
    aVF: make("aVF"),
    V1: make("V1"),
    V2: make("V2"),
    V3: make("V3"),
    V4: make("V4"),
    V5: make("V5"),
    V6: make("V6"),
  };
}

/**
 * The value of one lead in a record over the twelve leads.
 *
 * @param record - The record.
 * @param lead - The lead.
 * @returns The value.
 */
export function leadValue<TItem>(record: Readonly<Record<EcgLead, TItem>>, lead: EcgLead): TItem {
  // A destructured computed key is a typed lookup of the 12 keys, not an index into unknown data.
  const { [lead]: value } = record;
  return value;
}

/**
 * A sinus rhythm without rate variability, so that the beats lie on an exact grid.
 *
 * @param options - Morphology, QRS duration and rate.
 * @returns The rhythm.
 */
export function sinusRhythm(options: SinusFixtureOptions): PatientRhythm {
  const rateBpm = options.rateBpm ?? 60;
  return PatientRhythmSchema.parse({
    id: "sinus",
    category: "perfusing",
    generator: {
      id: "sinus",
      params: {
        prMs: 160,
        qrsMs: options.qrsMs,
        rateVariability: 0,
        morphology: options.morphology,
      },
    },
    rateBpm,
    amplitudeMv: 1,
    seed: FIXTURE_SEED,
    startedAtMs: 0,
    shockAdvisory: { peakToPeakMv: 1, rateBpm, qrsMs: options.qrsMs, pulseless: false },
  });
}

/**
 * Draws one beat of a rhythm in all twelve leads at 500 Hz.
 *
 * @param rhythm - The rhythm.
 * @param pathology - The ACS pathology of the patient; none when omitted.
 * @param table - The layer data; the production table when omitted (a fit passes its own).
 * @returns The beat.
 * @throws {Error} When the schedule has no beat with a QRS where one is expected.
 */
export function measureBeat(
  rhythm: PatientRhythm,
  pathology?: EcgPathology,
  table: LayerTable = ACS_LAYER_TABLE,
): MeasuredBeat {
  const events = createBeatSchedule(rhythm)
    .beatsBetween(0, 6000)
    .filter((event) => event.qrsMs > 0);
  const event = events.at(MEASURED_BEAT_INDEX);
  if (event === undefined) {
    throw new Error("The rhythm has no beat to measure");
  }
  const startMs = event.at - LEAD_IN_MS;
  const window = parseEcgLeadsInput({
    rhythm,
    leads: [...ECG_LEADS],
    t0Ms: startMs,
    count: ((LEAD_IN_MS + LEAD_OUT_MS) * MEASURE_RATE_HZ) / 1000,
    sampleRateHz: MEASURE_RATE_HZ,
    ...(pathology === undefined ? {} : { pathology }),
  });
  // The samples are rounded to single precision as `sampleEcgLeads` does.
  const rendered = renderLeads(window, ECG_LEADS, table).map((samples) =>
    Float32Array.from(samples),
  );
  const signal = (lead: EcgLead): LeadSignal => ({
    samples: rendered.at(ECG_LEADS.indexOf(lead)) ?? new Float32Array(0),
    startMs,
    sampleRateHz: MEASURE_RATE_HZ,
  });
  return {
    rhythm,
    leads: leadRecord(signal),
    beat: { onsetMs: event.at, qrsMs: event.qrsMs },
    ...(event.pWaveAt === undefined ? {} : { pWaveAtMs: event.pWaveAt }),
    tEndMs: event.at + REFERENCE_QT_MS,
  };
}

/** Samples per second of the drawn templates. */
const TEMPLATE_RATE_HZ = 1000;

/** QRS onset of the drawn template in milliseconds. */
const TEMPLATE_ONSET_MS = 700;

/**
 * Draws a beat template in all twelve leads at 1000 Hz, without a rhythm around it: the QRS
 * onset lies at 700 ms, the P wave 160 ms before it, the beat interval is one second.
 *
 * @param template - The template.
 * @param qrsMs - The QRS duration in milliseconds.
 * @returns The beat; its `rhythm` is a sinus rhythm that only carries the amplitude.
 */
export function templateBeat(template: BeatTemplate, qrsMs: number): MeasuredBeat {
  const count = 1800;
  const buffer = createVectorBuffer(count);
  const pWaveAtMs = TEMPLATE_ONSET_MS - 160;
  drawBeat(
    buffer,
    { startMs: 0, stepMs: 1, count },
    {
      atMs: TEMPLATE_ONSET_MS,
      pWaveAtMs,
      qrsMs,
      template,
      intervalMs: 1000,
      scale: 1,
      part: "whole",
    },
  );
  const signal = (lead: EcgLead): LeadSignal => ({
    samples: projectBuffer(buffer, lead),
    startMs: 0,
    sampleRateHz: TEMPLATE_RATE_HZ,
  });
  return {
    rhythm: sinusRhythm({ morphology: "normal", qrsMs }),
    leads: leadRecord(signal),
    beat: { onsetMs: TEMPLATE_ONSET_MS, qrsMs },
    pWaveAtMs,
    tEndMs: TEMPLATE_ONSET_MS + REFERENCE_QT_MS,
  };
}
