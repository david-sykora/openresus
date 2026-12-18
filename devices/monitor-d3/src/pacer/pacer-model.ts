import type { MonitorD3SetupProfile } from "@openresus/protocol";
import type { PacingOverlay } from "@openresus/waveforms";

import type { PacerStop } from "./pacer-stop.js";

/** The pacer mode (D3-PAC-009): `Demand Mode` or `Fixed Mode`. */
export type PacerMode = "demand" | "fixed";

/** The two pacer modes in the order a detent switches them (D3-PAC-023). */
export const PACER_MODES: readonly PacerMode[] = ["demand", "fixed"];

/** The setup group `pacer` of the profile (D3-SET-500 to D3-SET-504). */
export type PacerSettings = MonitorD3SetupProfile["pacer"];

/** The lowest rate in ppm (D3-PAC-021, D3-SET-500). */
export const MIN_RATE_PPM = 30;

/** The highest rate in ppm (D3-PAC-021, D3-SET-500). */
export const MAX_RATE_PPM = 210;

/** The rate steps by this many ppm per detent (D3-PAC-021). */
export const RATE_STEP_PPM = 5;

/** The highest output in mA (D3-PAC-022, D3-SET-501). */
export const MAX_OUTPUT_MA = 200;

/** The pulses and the R-wave peaks are kept this long: a little more than the longest sweep (`TRACE_KEPT_MS`). */
export const PACER_KEPT_MS = 30_000;

/**
 * What the start of pacing and the interruptions read of the world (D3-PAC-010 to D3-PAC-012): the
 * pads cable plugged in, the pads on the patient and, for `Demand Mode`, a valid cable ECG.
 */
export interface PacerConditions {
  readonly cable: boolean;
  readonly pads: boolean;
  /** The lead shown in `wave1` gives an ECG: the cable is connected and none of its electrodes is off. */
  readonly ecgValid: boolean;
}

/** A delivered pulse with the capture the snapshot had when it was delivered (D3-PAC-037). */
export interface PacerPulse {
  readonly atMs: number;
  readonly captured: boolean;
}

/** Everything the Pacer mode remembers from its entry to its exit (09, "States"). */
export interface PacerState {
  readonly mode: PacerMode;
  readonly rate: number;
  readonly output: number;
  /** `pacer.outputStep` of the profile in force at the entry (D3-SET-502). */
  readonly outputStep: number;
  /** Pacing runs: the device delivers pulses or is ready to (Demand Mode may inhibit them). */
  readonly running: boolean;
  /** `4:1` is held while pacing (D3-PAC-033). */
  readonly held: boolean;
  /** The clock time of the start of the running pacing; `undefined` while stopped. */
  readonly startedAtMs: number | undefined;
  /** The clock time of the last pulse since the start; `undefined` before the first (D3-PAC-032). */
  readonly lastPulseAtMs: number | undefined;
  /** The clock time of the onset of the last sensed intrinsic QRS (D3-PAC-035). */
  readonly lastSensedAtMs: number | undefined;
  /** The pulses the sweeps can still draw, oldest first (D3-PAC-037). */
  readonly pulses: readonly PacerPulse[];
  /** The clock times of the peaks of the sensed intrinsic QRS complexes, oldest first (D3-PAC-040). */
  readonly rwavePeaks: readonly number[];
  /** The conditions at the last look (a pure function of the world, kept for the facts and the sensing). */
  readonly conditions: PacerConditions;
  /** The last stop of running pacing of this entry; `undefined` until the first. */
  readonly lastStop: PacerStop | undefined;
  /** The overlay for the waveform engine and the sensing; `undefined` before the first pulse (D3-PAC-037). */
  readonly overlay: PacingOverlay | undefined;
}

/**
 * The pacer of a new entry into Pacer mode (D3-PAC-002): stopped, the mode, rate and output of the
 * setup profile in force; nothing of an earlier visit is kept.
 *
 * @param settings - The setup group `pacer` of the profile in force.
 * @param conditions - The conditions at the entry.
 * @returns The state.
 */
export function freshPacer(settings: PacerSettings, conditions: PacerConditions): PacerState {
  return {
    mode: settings.defaultMode,
    rate: settings.rate,
    output: settings.output,
    outputStep: settings.outputStep,
    running: false,
    held: false,
    startedAtMs: undefined,
    lastPulseAtMs: undefined,
    lastSensedAtMs: undefined,
    pulses: [],
    rwavePeaks: [],
    conditions,
    lastStop: undefined,
    overlay: undefined,
  };
}
