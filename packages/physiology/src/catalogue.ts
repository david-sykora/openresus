import type {
  PartialNumericVitals,
  PresetId,
  RhythmCategory,
  RhythmId,
  ShockAdvisoryDescriptor,
  WaveformGenerator,
} from "@openresus/protocol";

import type { VitalSteps } from "./catalogue/preset-definition.js";
import type { VitalEasing } from "./vital-target.js";

/** Rates in beats per minute (bpm) a rhythm may run at. */
export interface RateRange {
  /** Lowest rate in beats per minute (bpm). */
  readonly minBpm: number;
  /** Highest rate in beats per minute (bpm). */
  readonly maxBpm: number;
}

/**
 * What the patient model needs to know about a rhythm. The rhythm catalogue
 * (authored as data) gives richer entries; they satisfy this interface.
 */
export interface RhythmDefinition {
  /** Catalogue key of the rhythm. */
  readonly id: RhythmId;
  /** Whether the rhythm produces cardiac output. */
  readonly category: RhythmCategory;
  /** Rate in beats per minute (bpm) when the command gives none; `null` for rhythms without a rate. */
  readonly defaultRateBpm: number | null;
  /**
   * Rates the rhythm may run at; `null` for rhythms without a rate. The rate of a perfusing
   * rhythm with a range follows the heart rate (clamped to the range).
   */
  readonly rateRange: RateRange | null;
  /** Amplitude in millivolts (mV) when the command gives none. */
  readonly defaultAmplitudeMv: number;
  /** Waveform generator and its parameters. */
  readonly generator: WaveformGenerator;
  /** Descriptor for the shock advisory analysis of a device. */
  readonly shockAdvisory: ShockAdvisoryDescriptor;
  /**
   * Vitals that apply with the rhythm (at once). For a perfusing rhythm `hr`
   * follows the rate and is ignored here; for a non-perfusing rhythm `hr`
   * defaults to 0 when absent.
   */
  readonly defaultVitals: PartialNumericVitals;
}

/** Patient flags a preset or an instructor can change. */
export interface FlagChanges {
  /** Chest compressions are in progress. */
  readonly cprInProgress?: boolean | undefined;
  /** The patient is moving. */
  readonly motion?: boolean | undefined;
  /** Electrical noise is present on the ECG. */
  readonly ecgNoise?: boolean | undefined;
  /** SpO2 and blood pressure are forced to be measurable (perfusing rhythms only). */
  readonly forceMeasurable?: boolean | undefined;
}

/**
 * What the patient model needs to know about a preset: an optional rhythm, the
 * vitals to move to, relative steps of the vitals and the flags to set.
 */
export interface PresetDefinition {
  /** Key of the preset. */
  readonly id: PresetId;
  /** Rhythm the preset switches to; absent when the preset keeps the current rhythm. */
  readonly rhythmId?: RhythmId | undefined;
  /** Rate of the preset's rhythm in beats per minute (bpm); the rhythm's default when absent. */
  readonly rateBpm?: number | undefined;
  /** Vitals the preset moves to (each over the transition time of the command). */
  readonly vitals: PartialNumericVitals;
  /**
   * Relative changes: each named vital moves by the signed amount from the
   * value it is heading to (after `vitals` applied), within its range.
   */
  readonly vitalSteps?: VitalSteps | undefined;
  /** Flags the preset sets (at once). */
  readonly flags?: FlagChanges | undefined;
  /** Shape of the vitals transition; linear when absent. */
  readonly easing?: VitalEasing | undefined;
}

/** Lookup of the rhythms and presets the model may switch to. */
export interface PatientCatalogue {
  /**
   * Finds a rhythm.
   *
   * @param id - Catalogue key.
   * @returns The rhythm, or `undefined` when the catalogue has none with this key.
   */
  rhythm(id: RhythmId): RhythmDefinition | undefined;

  /**
   * Finds a preset.
   *
   * @param id - Catalogue key.
   * @returns The preset, or `undefined` when the catalogue has none with this key.
   */
  preset(id: PresetId): PresetDefinition | undefined;
}
