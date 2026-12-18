import type { ChargeRun } from "./charge-time.js";

/**
 * The states of AED mode (06-aed, `therapy.aed`): the electrodes are not usable, the idle states
 * (`pressAnalyse`, `cpr` and the three notes), the Autostart warning, the analysis, and the charge
 * states (`charging`, `preShock`, `deliverShock`).
 */
export type AedPhase =
  | "connect"
  | "pressAnalyse"
  | "autoWarning"
  | "analysing"
  | "charging"
  | "preShock"
  | "deliverShock"
  | "shockPerformed"
  | "noShock"
  | "shockAborted"
  | "cpr";

/** How the analysis started: with the Analyse key, or by itself after the warning of Autostart (C3-AED-034). */
export type AedStart = "key" | "autostart";

/**
 * The charge of the AED: not started, scheduled 0.6 s after the first shockable block (`pending`),
 * running, or complete (C3-AED-043, OQ-671).
 */
export type AedCharge = "none" | "pending" | "charging" | "charged";

/**
 * Where the preShock CPR stands: the compressions (`cpr`, the metronome line reads `Metronome:
 * preShock CPR`), the 0.3 s before `Deliver shock` (`prompt`), or the wait for the end of the
 * charge (`waiting`; C3-AED-047, AE21, AE22).
 */
export type PreShockStage = "cpr" | "prompt" | "waiting";

/**
 * How much of the AED screen is drawn: from monitoring mode the screen of monitoring mode stays
 * until 0.7 s after the key (`previous`), then curve fields 1 and 2 of AED mode are drawn with the
 * panel area empty (`curves`), and from 1.8 s the panel is complete (`panel`; C3-AED-004, OQ-674,
 * OQ-803). The AED state itself acts from the key press in every stage.
 */
export type AedReveal = "previous" | "curves" | "panel";

/** Everything AED mode remembers (06-aed, "States", context of `therapy.aed`). */
export interface AedState {
  readonly phase: AedPhase;
  /** The jog dial is assigned to the energy: box highlighted, `◉` before the text (C3-AED-065). */
  readonly energySelecting: boolean;
  readonly startedBy: AedStart;
  /** The clock time of the start of the analysis (`t0`); `undefined` outside an analysis. */
  readonly t0Ms: number | undefined;
  /** The results of the blocks so far, `true` for shockable (C3-AED-035). */
  readonly blocks: readonly boolean[];
  readonly charge: AedCharge;
  /** The running charge; present while `charge` is `charging`. */
  readonly chargeRun: ChargeRun | undefined;
  /** Readiness has begun: the result is shockable and the charge is complete (C3-AED-045). */
  readonly ready: boolean;
  /** The Shock key is held in `aed.deliverShock` and the 0.2 s run (C3-AED-049). */
  readonly holding: boolean;
  readonly preShock: PreShockStage;
  /** The compression tones of the preShock CPR given so far (C3-AED-062). */
  readonly preShockTones: number;
  /** How much of the AED screen is drawn (C3-AED-004). */
  readonly reveal: AedReveal;
}

/** The idle states: the analysis starts with the Analyse key, `Cancel` resets the CPR timer, the energy can be selected (06-aed, "States"). */
const IDLE_PHASES: readonly AedPhase[] = [
  "pressAnalyse",
  "cpr",
  "shockPerformed",
  "noShock",
  "shockAborted",
];

/** The charge states: a charge is held and `Cancel` discharges it (06-aed, "States"). */
const CHARGE_PHASES: readonly AedPhase[] = ["charging", "preShock", "deliverShock"];

/**
 * The state of AED mode when the device enters it or the electrodes become usable.
 *
 * @param phase - The state to start in.
 * @param energySelecting - The jog dial is assigned to the energy.
 * @returns The state with nothing running.
 */
export function freshAed(phase: AedPhase, energySelecting: boolean): AedState {
  return {
    phase,
    energySelecting,
    startedBy: "key",
    t0Ms: undefined,
    blocks: [],
    charge: "none",
    chargeRun: undefined,
    ready: false,
    holding: false,
    preShock: "cpr",
    preShockTones: 0,
    reveal: "panel",
  };
}

/** Whether the state is one of the idle states (06-aed, "States"). */
export function isIdlePhase(phase: AedPhase): boolean {
  return IDLE_PHASES.includes(phase);
}

/** Whether the state is one of the charge states: `aed.charging`, `aed.preShock`, `aed.deliverShock`. */
export function isChargePhase(phase: AedPhase): boolean {
  return CHARGE_PHASES.includes(phase);
}

/** Whether an analysis runs or is about to: the warning of Autostart and the analysis, in which `Cancel` stops it (C3-AED-078). */
export function isAnalysisPhase(phase: AedPhase): boolean {
  return phase === "autoWarning" || phase === "analysing";
}

/** Whether the metronome is paused by this state: from the warning on until the shock or the resume after readiness (C3-AED-061). */
export function pausesMetronome(phase: AedPhase): boolean {
  return isAnalysisPhase(phase) || isChargePhase(phase);
}
