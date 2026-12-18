import { z } from "zod";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { createBeatSchedule } from "../../schedule/create-beat-schedule.js";
import { ECG_LEADS } from "../ecg-lead.js";
import avBlock3 from "../golden/av-block-3.json" with { type: "json" };
import idioventricular from "../golden/idioventricular.json" with { type: "json" };
import paced from "../golden/paced.json" with { type: "json" };
import polymorphicVt from "../golden/polymorphic-vt.json" with { type: "json" };
import vtPulse from "../golden/vt-pulse.json" with { type: "json" };
import vtPulseless from "../golden/vt-pulseless.json" with { type: "json" };
import { sampleEcgLeads } from "../sample-ecg-leads.js";
import { leadRecord } from "./beat-fixtures.test-support.js";

import type { BeatKind } from "../../schedule/beat-event.js";
import type { EcgLead } from "../ecg-lead.js";
import type { BeatTiming, LeadSignal, SampleList } from "./beat-measures.test-support.js";

/**
 * Test helpers for the wide-complex rhythms (not exported from the package): the
 * catalogue descriptors of the six rhythms, which the lead II golden files carry (the engine
 * does not depend on the physiology package), and a 10 s window of one of them in all twelve
 * leads.
 */

/** The catalogue rhythms that draw ventricular wide complexes. */
export type WideRhythmId =
  "vt-pulse" | "vt-pulseless" | "polymorphic-vt" | "idioventricular" | "av-block-3" | "paced";

const GoldenRhythmSchema = z.looseObject({ rhythm: PatientRhythmSchema });

const RHYTHMS: Readonly<Record<WideRhythmId, PatientRhythm>> = {
  "vt-pulse": GoldenRhythmSchema.parse(vtPulse).rhythm,
  "vt-pulseless": GoldenRhythmSchema.parse(vtPulseless).rhythm,
  "polymorphic-vt": GoldenRhythmSchema.parse(polymorphicVt).rhythm,
  idioventricular: GoldenRhythmSchema.parse(idioventricular).rhythm,
  "av-block-3": GoldenRhythmSchema.parse(avBlock3).rhythm,
  paced: GoldenRhythmSchema.parse(paced).rhythm,
};

/** Start of the measured window in milliseconds (the rhythm has settled). */
export const WINDOW_START_MS = 4000;

/** Length of the measured window in milliseconds. */
export const WINDOW_MS = 10_000;

/** Samples per second of the measured window. */
export const WINDOW_RATE_HZ = 500;

/**
 * The catalogue descriptor of a wide-complex rhythm.
 *
 * @param id - The rhythm id.
 * @returns The rhythm, validated.
 */
export function wideRhythm(id: WideRhythmId): PatientRhythm {
  // A destructured computed key is a typed lookup of the six ids, not an index into unknown data.
  const { [id]: rhythm } = RHYTHMS;
  return rhythm;
}

/** Where and how finely a window is sampled (the defaults are `WINDOW_START_MS` and `WINDOW_RATE_HZ`). */
export interface WindowOptions {
  /** Session time of the first sample in milliseconds. */
  readonly startMs?: number;
  /** Samples per second. */
  readonly rateHz?: number;
}

/** A 10 s window of a rhythm in all twelve leads and the beats that start in it. */
export interface RhythmWindow {
  /** The twelve leads. */
  readonly leads: Readonly<Record<EcgLead, LeadSignal>>;
  /** The beats with a QRS of the asked kinds whose whole QRS and the 20 ms before it lie in the window. */
  readonly beats: readonly BeatTiming[];
}

/**
 * Samples a window of a rhythm in all twelve leads.
 *
 * @param rhythm - The rhythm.
 * @param kinds - Which beat kinds to list as beats (the others, P waves without a QRS, are left out).
 * @param options - Start and sample rate of the window; 4000 ms and 500 Hz when omitted.
 * @returns The window.
 */
export function rhythmWindow(
  rhythm: PatientRhythm,
  kinds: readonly BeatKind[],
  options: WindowOptions = {},
): RhythmWindow {
  const startMs = options.startMs ?? WINDOW_START_MS;
  const rateHz = options.rateHz ?? WINDOW_RATE_HZ;
  const result = sampleEcgLeads({
    rhythm,
    leads: [...ECG_LEADS],
    t0Ms: startMs,
    count: (WINDOW_MS * rateHz) / 1000,
    sampleRateHz: rateHz,
  });
  const signal = (lead: EcgLead): LeadSignal => ({
    samples: result.samples.at(result.leads.indexOf(lead)) ?? new Float32Array(0),
    startMs,
    sampleRateHz: rateHz,
  });
  const beats = createBeatSchedule(rhythm)
    .beatsBetween(startMs + 20, startMs + WINDOW_MS)
    .filter((event) => event.qrsMs > 0 && kinds.includes(event.kind))
    .filter((event) => event.at + event.qrsMs <= startMs + WINDOW_MS - 2)
    .map((event) => ({ onsetMs: event.at, qrsMs: event.qrsMs }));
  return { leads: leadRecord(signal), beats };
}

/**
 * The absolute Pearson correlation of two lists of the same length.
 *
 * @param first - The first list.
 * @param second - The second list.
 * @returns A value from 0 to 1.
 */
export function absPearson(first: SampleList, second: SampleList): number {
  const count = first.length;
  const values = (list: SampleList): readonly number[] =>
    Array.from({ length: count }, (_, index) => list.at(index) ?? 0);
  const a = values(first);
  const b = values(second);
  const meanA = a.reduce((sum, value) => sum + value, 0) / count;
  const meanB = b.reduce((sum, value) => sum + value, 0) / count;
  let cross = 0;
  let squaresA = 0;
  let squaresB = 0;
  for (const [index, value] of a.entries()) {
    const deviationA = value - meanA;
    const deviationB = (b.at(index) ?? 0) - meanB;
    cross += deviationA * deviationB;
    squaresA += deviationA * deviationA;
    squaresB += deviationB * deviationB;
  }
  return Math.abs(cross / Math.sqrt(squaresA * squaresB));
}
