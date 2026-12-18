import type {
  DeviceId,
  DeviceInstanceId,
  EcgLeads,
  EcgPathology,
  PatientRhythm,
  ReportId,
} from "@openresus/protocol";
import type { EcgLead } from "@openresus/waveforms";

/** Length of the window a 12-lead record holds, in milliseconds (TL-01). */
export const TWELVE_LEAD_WINDOW_MS = 10_000;

/** The least a signal history keeps, in milliseconds (the MonitorL15 noise pause can last 30 s, twelve-lead.md section 9). */
export const MIN_HISTORY_RETENTION_MS = 60_000;

/** How long before its window a pace pulse still belongs to a frozen signal: its capture can reach into the window. */
export const PULSE_LOOKBACK_MS = 2_000;

/** How long before its window a shock still belongs to a frozen signal: its artefact lasts for seconds. */
export const SHOCK_LOOKBACK_MS = 10_000;

/** Samples per second of a record as the shared view draws it (TL-04). */
export const RECORD_SAMPLE_RATE_HZ = 500;

/** Compressions in progress and their quality (0 poor to 1 ideal), as the patient flags state them. */
export interface TwelveLeadCpr {
  /** Chest compressions are in progress. */
  readonly inProgress: boolean;
  /** Quality of the compressions, 0 to 1. */
  readonly quality: number;
}

/**
 * The inputs that decide a monitor's ECG at a time: what a device applies from each patient
 * snapshot. Consecutive identical inputs are one segment of the history.
 */
export interface TwelveLeadInputs {
  /** The rhythm in force. */
  readonly rhythm: PatientRhythm;
  /** The ECG pathology in force. */
  readonly ecgPathology: EcgPathology;
  /** Chest compressions. */
  readonly cpr: TwelveLeadCpr;
  /** The patient moves (motion artefact). */
  readonly motion: boolean;
  /** Electrical noise is present (mains noise). */
  readonly ecgNoise: boolean;
  /** The cable and the electrodes that are off. */
  readonly ecgLeads: EcgLeads;
}

/** One period of the history with the inputs in force; `toMs` is exclusive. */
export interface TwelveLeadSegment extends TwelveLeadInputs {
  /** Session time the segment starts, in milliseconds. */
  readonly fromMs: number;
  /** Session time the segment ends, in milliseconds. */
  readonly toMs: number;
  /** The refractory period the pacing channel used in this segment; absent when none was set. */
  readonly refractoryMs?: number;
}

/** A pace pulse the device delivered and whether it captured the heart (decided when it was delivered). */
export interface PacePulse {
  /** Session time of the pulse in milliseconds. */
  readonly atMs: number;
  /** The pulse captured. */
  readonly captured: boolean;
}

/** A period in which a lead was unusable (its electrodes off, or no cable), in session time. */
export interface LeadOffInterval {
  /** The standard lead. */
  readonly lead: EcgLead;
  /** Start in milliseconds. */
  readonly fromMs: number;
  /** End in milliseconds, exclusive. */
  readonly toMs: number;
}

/** Mains frequencies a device can have set up. */
export type MainsHz = 50 | 60;

/**
 * A frozen part of the signal history: everything the re-sampler needs to draw the window again.
 * The segments are contiguous and clipped to the window, so the window is the span from the first
 * segment's start to the last segment's end.
 */
export interface TwelveLeadSignal {
  /** The inputs in force in the window, oldest first, contiguous and clipped to the window. */
  readonly segments: readonly TwelveLeadSegment[];
  /** The pace pulses from {@link PULSE_LOOKBACK_MS} before the window to its end, oldest first. */
  readonly pulses: readonly PacePulse[];
  /** The session times of the shocks from {@link SHOCK_LOOKBACK_MS} before the window to its end, oldest first. */
  readonly shockTimesMs: readonly number[];
  /** The lead-off intervals, clipped to the window. */
  readonly leadsOff: readonly LeadOffInterval[];
  /** The mains frequency of the device's setup. */
  readonly mainsHz: MainsHz;
  /** The compression rate the device draws, in compressions per minute. */
  readonly cprRateCpm: number;
  /** The strength of the motion artefact the device draws, 0 to 1. */
  readonly motionIntensity: number;
  /** The amplitude of the mains noise the device draws, in millivolts. */
  readonly mainsAmplitudeMv: number;
}

/** The sex of the patient as entered or defaulted on the device. */
export type TwelveLeadSex = "male" | "female";

/** A 12-lead record (TL-01): the result of one acquisition, kept in the memory of the device page. */
export interface TwelveLeadRecord {
  /** Record id; the device sends it as `reportId` of `twelveLeadAcquired`. */
  readonly id: ReportId;
  /** The device instance that acquired the record. */
  readonly deviceInstanceId: DeviceInstanceId;
  /** The model that acquired the record. */
  readonly deviceId: DeviceId;
  /** Session time of the start of the window, in milliseconds. */
  readonly windowStartMs: number;
  /** Length of the window: always {@link TWELVE_LEAD_WINDOW_MS}. */
  readonly windowMs: typeof TWELVE_LEAD_WINDOW_MS;
  /** Session time the acquisition completed, in milliseconds. */
  readonly acquiredAtMs: number;
  /** The acquisition time as the device clock shows it (HH:MM:SS). */
  readonly acquiredClockText: string;
  /** Age in years as entered on the device or defaulted. */
  readonly ageYears: number;
  /** The device defaulted the age because none was entered. */
  readonly ageDefaulted: boolean;
  /** Sex as entered on the device or defaulted. */
  readonly sex: TwelveLeadSex;
  /** The device defaulted the sex because none was entered. */
  readonly sexDefaulted: boolean;
  /** The frozen signal of the window. */
  readonly signal: TwelveLeadSignal;
}
