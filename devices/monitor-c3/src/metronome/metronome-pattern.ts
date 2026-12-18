import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";

import type { MetronomeMode } from "./metronome-model.js";

/** The patient size of a mode (C3-CPR-007, C3-CPR-019, C3-CPR-020). */
export type PatientSize = "adult" | "child";

/** The text of a mode in the event log: the menu text without the patient (C3-CPR-019). */
export type ModeText = "30:2" | "15:2" | "cont.";

/** The ratio of a ratio mode as the `cprMetronome` action states it (C3-CPR-020). */
export type CompressionRatio = "30:2" | "15:2";

/** What a mode is made of. */
interface ModePattern {
  readonly patient: PatientSize;
  /** The ratio; `undefined` for the continuous modes (C3-CPR-011). */
  readonly ratio: CompressionRatio | undefined;
  /** The compressions of a cycle; `undefined` for the continuous modes. */
  readonly cycle: number | undefined;
  readonly text: ModeText;
}

/** The compressions of a `30:2` cycle and of a `15:2` cycle (C3-CPR-008). */
const CYCLE_30 = 30;
const CYCLE_15 = 15;

/** The last compressions of a cycle sound high (C3-CPR-008). */
const HIGH_COMPRESSIONS = 5;

const PATTERNS: Readonly<Record<MetronomeMode, ModePattern>> = {
  adult30to2: { patient: "adult", ratio: "30:2", cycle: CYCLE_30, text: "30:2" },
  adultContinuous: { patient: "adult", ratio: undefined, cycle: undefined, text: "cont." },
  child30to2: { patient: "child", ratio: "30:2", cycle: CYCLE_30, text: "30:2" },
  child15to2: { patient: "child", ratio: "15:2", cycle: CYCLE_15, text: "15:2" },
  childContinuous: { patient: "child", ratio: undefined, cycle: undefined, text: "cont." },
};

/** The fields of the `cprMetronome` action of a metronome that runs or stops (C3-CPR-020). */
export type MetronomeActionFields = StopFields | RatioFields | ContinuousFields;

/** A metronome that stops: `{ on: false }`. */
export interface StopFields {
  readonly on: false;
}

/** A ratio mode: `{ on: true, ratio, patient }`. */
export interface RatioFields {
  readonly on: true;
  readonly ratio: CompressionRatio;
  readonly patient: PatientSize;
}

/** A continuous mode: `{ on: true, continuous: true, patient }`. */
export interface ContinuousFields {
  readonly on: true;
  readonly continuous: true;
  readonly patient: PatientSize;
}

/**
 * The patient size of a mode.
 *
 * @param mode - A mode.
 * @returns `adult` or `child`.
 */
export function patientOf(mode: MetronomeMode): PatientSize {
  return entryOf(PATTERNS, mode).patient;
}

/**
 * The text of a mode in the event log: `30:2`, `15:2` or `cont.` (C3-CPR-019).
 *
 * @param mode - A mode.
 * @returns The text.
 */
export function modeTextOf(mode: MetronomeMode): ModeText {
  return entryOf(PATTERNS, mode).text;
}

/**
 * The compressions of a cycle of a mode.
 *
 * @param mode - A mode.
 * @returns 30 or 15, or `undefined` for a continuous mode (no ventilation phase).
 */
export function cycleLengthOf(mode: MetronomeMode): number | undefined {
  return entryOf(PATTERNS, mode).cycle;
}

/**
 * Whether the compression tone is the high one: the last five compressions of a ratio cycle
 * (C3-CPR-008); a continuous mode has none (C3-CPR-011).
 *
 * @param mode - The mode.
 * @param compression - The compression of the cycle, from 1.
 * @returns `true` for `tone-metronome-high`.
 */
export function isHighCompression(mode: MetronomeMode, compression: number): boolean {
  const cycle = cycleLengthOf(mode);
  return cycle !== undefined && compression > cycle - HIGH_COMPRESSIONS;
}

/**
 * The compression rate of a mode from the setup (C3-CPR-007, C3-SET-100, C3-SET-102).
 *
 * @param mode - The mode.
 * @param setup - The setup profile in force.
 * @returns Compressions per minute.
 */
export function compressionRateOf(mode: MetronomeMode, setup: MonitorC3SetupProfile): number {
  return patientOf(mode) === "adult"
    ? setup.metronome.adultCompressionRatePerMin
    : setup.metronome.childCompressionRatePerMin;
}

/** One minute in milliseconds. */
const MINUTE_MS = 60_000;

/**
 * The time between two compression tones: 60 / rate seconds, 0.600 s at 100/min (C3-CPR-007). A
 * rate that does not divide a minute into whole milliseconds is rounded.
 *
 * @param mode - The mode.
 * @param setup - The setup profile in force.
 * @returns The period in milliseconds.
 */
export function compressionPeriodMs(mode: MetronomeMode, setup: MonitorC3SetupProfile): number {
  return Math.round(MINUTE_MS / compressionRateOf(mode, setup));
}

/** One second in milliseconds. */
const SECOND_MS = 1000;

/**
 * The length of the ventilation phase of a ratio mode from the setup (C3-CPR-008, C3-SET-101,
 * C3-SET-103, C3-SET-112).
 *
 * @param mode - A mode with a ventilation phase.
 * @param setup - The setup profile in force.
 * @returns The length in milliseconds; 0 for a continuous mode, which has none.
 */
export function ventilationMsOf(mode: MetronomeMode, setup: MonitorC3SetupProfile): number {
  const { metronome } = setup;
  switch (mode) {
    case "adult30to2":
      return metronome.adultVentilation30to2S * SECOND_MS;
    case "child30to2":
      return metronome.childVentilation30to2S * SECOND_MS;
    case "child15to2":
      return metronome.childVentilation15to2S * SECOND_MS;
    case "adultContinuous":
    case "childContinuous":
      return 0;
  }
}

/**
 * The fields of the `cprMetronome` action of a mode, or of a stop (C3-CPR-020).
 *
 * @param mode - The mode that starts or changes; `undefined` when the metronome stops.
 * @returns The fields without the time.
 */
export function actionFieldsOf(mode: MetronomeMode | undefined): MetronomeActionFields {
  if (mode === undefined) {
    return { on: false };
  }
  const { patient, ratio } = entryOf(PATTERNS, mode);
  return ratio === undefined
    ? { on: true, continuous: true, patient }
    : { on: true, ratio, patient };
}
