import type { MonitorD3SetupProfile } from "@openresus/protocol";

import type { PatientCategory } from "../machine/trainee-settings.js";
import type { ManualEnergyJ } from "../therapy/energy-list.js";

/**
 * The state of the AED mode (06): the states of the transition table AE01..AE34 as data. The pure
 * steps in `aed-*.ts` change it; the machine carries out their effects. The charge of the AED lives
 * in the shared charge model (`therapy.charge`, owner `aed`), not here.
 */

/** The states of the AED mode (06, "Transitions"). */
export type AedPhase =
  | "connectCable"
  | "applyPads"
  | "analyzing"
  | "shockAdvised"
  | "charging"
  | "charged"
  | "shockDelivered"
  | "impedanceHigh"
  | "noShock"
  | "nsaMonitor"
  | "cpr";

/** The setup group `aed` of the profile (D3-SET-400 to D3-SET-413). */
export type AedSettings = MonitorD3SetupProfile["aed"];

/** `timer.analysis`: the decision follows 6.0 s after the start of the analysis (D3-AED-033). */
export const ANALYSIS_MS = 6000;

/** `timer.chargeStart`: charging starts 2.6 s after the decision (D3-AED-041). */
export const CHARGE_START_MS = 2600;

/** `timer.shockDelivered`: `Shock Delivered` ends 1.2 s after the shock (D3-AED-050). */
export const SHOCK_DELIVERED_MS = 1200;

/** `voice-shock-delivered` follows the shock after 0.3 s (D3-AED-049). */
export const SHOCK_VOICE_DELAY_MS = 300;

/** `timer.noShock`: the CPR status follows 2.0 s after `No Shock Advised!` (D3-AED-066). */
export const NO_SHOCK_MS = 2000;

/** `timer.impedance`: `Impedance Too High, Shock Not Delivered` shows for 3 s (D3-AED-053). */
export const IMPEDANCE_HIGH_MS = 3000;

/** `timer.metronome`: the metronome starts 3.0 s after the CPR status (D3-AED-081). */
export const METRONOME_START_MS = 3000;

/** `timer.nsaText`: `No Shock Advised!` and `Monitoring` alternate every 2 s (D3-AED-068). */
export const NSA_TEXT_MS = 2000;

/** The countdown of the CPR status steps once per second (D3-AED-078). */
export const COUNTDOWN_STEP_MS = 1000;

/** The most energies of a series: the third applies from the third shock on (D3-AED-060). */
const MOST_ENERGIES = 3;

/** The state of the AED mode and what its timers wait for. */
export interface AedState {
  readonly phase: AedPhase;
  /** The clock time the state began. */
  readonly sinceMs: number;
  /** The shocks of the series since the AED entry or the start of the last CPR status (D3-AED-052). */
  readonly series: number;
  /** The end of the state's own timer: the decision, the charge start, the end of a timed state or of the CPR status; `undefined` when the state has none. */
  readonly endsAtMs: number | undefined;
  /** The next voice prompt: a repeat (D3-AED-023, D3-AED-069) or `voice-shock-delivered` (D3-AED-049); `undefined` when none is due. */
  readonly voiceAtMs: number | undefined;
  /** The start of the metronome in the CPR status; `undefined` once it started or outside it (D3-AED-081). */
  readonly metronomeAtMs: number | undefined;
  /** The energy of the shock just delivered, for `<E> J Delivered` in `shockDelivered`; `undefined` elsewhere (D3-AED-049). */
  readonly deliveredJ: ManualEnergyJ | undefined;
  /** The charge follows a forced decision (`basis` `override`): the continued analysis does not remove it (D3-AED-044). */
  readonly forced: boolean;
}

/**
 * The AED energy of the next shock (D3-AED-060): energy k of the category with k = shock counter of
 * the mission + 1, at most 3 (so energy 3 from the third shock on, also after a CPR status).
 *
 * @param settings - The setup group `aed`.
 * @param category - The patient category in force.
 * @param shocks - The shock counter of the mission (D3-AED-005).
 * @returns The energy in joules.
 */
export function aedEnergyOf(
  settings: AedSettings,
  category: PatientCategory,
  shocks: number,
): ManualEnergyJ {
  const step = Math.min(shocks + 1, MOST_ENERGIES);
  if (category === "adult") {
    return step === 1
      ? settings.energyAdu1
      : step === 2
        ? settings.energyAdu2
        : settings.energyAdu3;
  }
  return step === 1 ? settings.energyPed1 : step === 2 ? settings.energyPed2 : settings.energyPed3;
}

/**
 * Whether the shock series is complete: the shocks since the last CPR status have reached
 * `aed.shockSeries` (D3-AED-050).
 *
 * @param state - The AED state.
 * @param settings - The setup group `aed`.
 * @returns `true` when a CPR status follows the next end of `shockDelivered`.
 */
export function isSeriesDone(state: AedState, settings: AedSettings): boolean {
  return state.series >= settings.shockSeries;
}

/**
 * The seconds the countdown of the CPR status shows (D3-AED-078): the remaining time rounded up to
 * whole seconds, less one, at least 0 (`1:59` for the first second of a 120 s status).
 *
 * @param remainingMs - The time left until the end of the CPR status.
 * @returns The seconds to show.
 */
export function countdownSecondsOf(remainingMs: number): number {
  return Math.max(0, Math.ceil(remainingMs / COUNTDOWN_STEP_MS) - 1);
}

/**
 * Whether the prompt line of `aed.nsaMonitor` shows `Monitoring` at a time: the line starts with
 * `No Shock Advised!` and swaps every 2 s (D3-AED-068).
 *
 * @param state - The AED state in `nsaMonitor`.
 * @param nowMs - The clock time.
 * @returns `true` in the second, fourth, ... 2 s.
 */
export function showsMonitoring(state: AedState, nowMs: number): boolean {
  return Math.floor(Math.max(0, nowMs - state.sinceMs) / NSA_TEXT_MS) % 2 === 1;
}

/** The phases in which a charge of the AED is filling or stored, or about to be: the category cannot change (D3-AED-063). */
export const CHARGE_PHASES: readonly AedPhase[] = ["shockAdvised", "charging", "charged"];

/**
 * Whether the patient category is locked: the AED charges or is about to charge to the energy of
 * the category (D3-AED-063).
 *
 * @param phase - The AED state, or `undefined` outside AED mode.
 * @returns `true` in `shockAdvised`, `charging` and `charged`.
 */
export function isCategoryLocked(phase: AedPhase | undefined): boolean {
  return phase !== undefined && CHARGE_PHASES.includes(phase);
}

/** The phases in which `Pause for CPR` acts (D3-AED-037, -046, -051, -067, -071, D3-AED-090). */
const PAUSABLE_PHASES: readonly AedPhase[] = [
  "analyzing",
  "shockAdvised",
  "charging",
  "charged",
  "shockDelivered",
  "noShock",
  "nsaMonitor",
];

/**
 * Whether `soft1` reads `Pause for CPR` in an AED state: the analysis, charge, shock and no-shock
 * states (D3-AED-090); it is blank in `connectCable`, `applyPads` and `impedanceHigh` and reads
 * `Resume Analyzing` in `cpr`.
 *
 * @param phase - The AED state.
 * @returns `true` when the key pauses for CPR.
 */
export function isPausable(phase: AedPhase): boolean {
  return PAUSABLE_PHASES.includes(phase);
}
