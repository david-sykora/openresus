import { MAX_SHOCK_NUMBER, MONITOR_G1_ENERGIES_J } from "@openresus/protocol";
import type { MonitorG1Status } from "@openresus/protocol";

import { withShockTime } from "./shock-times.js";

import type { ShockDefibrillationStatus } from "./status-kinds.js";

/** The time between two steps of the charge in milliseconds (G1-DEF-005). */
export const CHARGE_STEP_MS = 100;

/** How much the charge grows in one step, in percent (G1-DEF-005). */
export const CHARGE_STEP_PERCENT = 4;

/** The charge in percent at which the phase becomes `charged` (G1-DEF-005). */
export const CHARGE_FULL_PERCENT = 100;

/** How long a synchronised shock waits for a QRS after the press of `SHOCK`, in milliseconds (G1-SYN-006). */
export const SYNC_WINDOW_MS = 2000;

/**
 * How often a waiting synchronised shock looks for the next QRS, in milliseconds: the scan period
 * of the QRS detection of the other monitors (OQ-2611).
 */
export const SYNC_SCAN_MS = 50;

/** The phase of the defibrillation block (G1-DEF-004 to G1-DEF-009). */
export type DefibrillationPhase = "idle" | "charging" | "charged";

/** The selected energy in joules: one of the eight energies of the list (G1-DEF-001). */
export type EnergyJ = MonitorG1Status["selectedEnergyJ"];

/** The message after `Disarm`: `Disarmed, no shock` (G1-DEF-009). */
export interface DisarmedMessage {
  readonly kind: "disarmed";
}

/** The last message of the status line, shown until the next charge starts (G1-DEF-011 (4)). */
export type LastMessage = DisarmedMessage | ShockDefibrillationStatus;

/** A synchronised shock that waits for a QRS (G1-SYN-005, G1-SYN-006). */
export interface SyncWait {
  /** The session time of the press of `SHOCK` in milliseconds. */
  readonly pressedAtMs: number;
  /** The session time up to which the QRS of the ECG source have been looked at (exclusive). */
  readonly scannedUntilMs: number;
}

/** The therapy state of the defibrillation block. */
export interface DefibrillationState {
  readonly phase: DefibrillationPhase;
  /** The charge in percent: 0 while `idle`, 100 while `charged` (G1-DEF-006). */
  readonly chargePercent: number;
  /** The selected energy in joules. */
  readonly energyJ: EnergyJ;
  /** SYNC is on. */
  readonly sync: boolean;
  /** The shocks delivered since the start, at most 999 (G1-DEF-014, OQ-2567). */
  readonly shockCount: number;
  /** The session times of the shocks delivered since the start, oldest first; the ECG trace draws their artefact (G1-ECG-011). */
  readonly shockTimesMs: readonly number[];
  /** The last message of the status line: after `Disarm` or a shock, cleared by the next charge (G1-DEF-011). */
  readonly message: LastMessage | undefined;
  /** The notice `No QRS – shock not delivered` is active (G1-SYN-006). */
  readonly noQrs: boolean;
  /** The synchronised shock that waits for a QRS; `undefined` when none waits (G1-SYN-005). */
  readonly wait: SyncWait | undefined;
  /** The session time at which SYNC was switched on; `undefined` while it is off (G1-SYN-003). */
  readonly syncSinceMs: number | undefined;
}

/** The selectable energies in ascending order (G1-DEF-001). */
const ENERGY_LIST: readonly EnergyJ[] = MONITOR_G1_ENERGIES_J;

/**
 * One press of `−` or `+` (G1-DEF-001): the next lower or higher energy of the list; a press at an
 * end of the list changes nothing (OQ-2566).
 *
 * @param energyJ - The selected energy.
 * @param direction - `down` for `−`, `up` for `+`.
 * @returns The new selected energy.
 */
export function steppedEnergy(energyJ: EnergyJ, direction: "down" | "up"): EnergyJ {
  const at = ENERGY_LIST.indexOf(energyJ);
  return ENERGY_LIST[at + (direction === "up" ? 1 : -1)] ?? energyJ;
}

/**
 * A press of `−` or `+` in the phase `idle` (G1-DEF-001).
 *
 * @param state - The state before the press.
 * @param direction - `down` for `−`, `up` for `+`.
 * @returns The state with the new selected energy.
 */
export function energyStepped(
  state: DefibrillationState,
  direction: "down" | "up",
): DefibrillationState {
  return { ...state, energyJ: steppedEnergy(state.energyJ, direction) };
}

/**
 * A press of `Charge` (G1-DEF-004): the phase `charging` with the charge 0 and the last message
 * cleared.
 *
 * @param state - The state in the phase `idle`.
 * @returns The state of the first moment of the charge.
 */
export function startedCharge(state: DefibrillationState): DefibrillationState {
  return { ...state, phase: "charging", chargePercent: 0, message: undefined, noQrs: false };
}

/**
 * One step of the charge, 100 ms after the previous one (G1-DEF-005): the charge grows by 4 % and
 * at 100 % the phase becomes `charged`.
 *
 * @param state - The state in the phase `charging`.
 * @returns The state after the step.
 */
export function steppedCharge(state: DefibrillationState): DefibrillationState {
  const chargePercent = Math.min(state.chargePercent + CHARGE_STEP_PERCENT, CHARGE_FULL_PERCENT);
  return {
    ...state,
    chargePercent,
    phase: chargePercent >= CHARGE_FULL_PERCENT ? "charged" : "charging",
  };
}

/** The state without a charge: the phase `idle`, the charge 0, no notice and no waiting shock. */
function discharged(state: DefibrillationState): DefibrillationState {
  return { ...state, phase: "idle", chargePercent: 0, noQrs: false, wait: undefined };
}

/**
 * `Disarm` (G1-DEF-009): the charge is removed without a shock and the status line reads
 * `Disarmed, no shock`; a waiting synchronised shock is cancelled (G1-SYN-007).
 *
 * @param state - The state in the phase `charged`.
 * @returns The state after the disarm.
 */
export function disarmed(state: DefibrillationState): DefibrillationState {
  return { ...discharged(state), message: { kind: "disarmed" } };
}

/**
 * The removal of the pads while a charge is held or grows (G1-DEF-013): the charge is removed at
 * once and the last message is cleared.
 *
 * @param state - The state in the phase `charging` or `charged`.
 * @returns The state without a charge.
 */
export function chargeRemoved(state: DefibrillationState): DefibrillationState {
  return { ...discharged(state), message: undefined };
}

/**
 * The shock count after the next shock: one more, at most 999 (G1-DEF-014, OQ-2567).
 *
 * @param state - The state before the shock.
 * @returns The `shockNumber` of the shock.
 */
export function shockNumberAfter(state: DefibrillationState): number {
  return Math.min(state.shockCount + 1, MAX_SHOCK_NUMBER);
}

/**
 * A delivered shock (G1-DEF-010, G1-SYN-005): the phase `idle`, the charge 0, the count one more
 * and the status line `Shock delivered: N J` or `Sync shock delivered: N J`. SYNC stays as it
 * was (G1-SYN-002).
 *
 * @param state - The state in the phase `charged`.
 * @param synchronized - Whether the shock was delivered at a QRS.
 * @param atMs - The time of the shock, the `at` of its `defibrillate` action.
 * @returns The state after the shock.
 */
export function shockDelivered(
  state: DefibrillationState,
  synchronized: boolean,
  atMs: number,
): DefibrillationState {
  return {
    ...discharged(state),
    shockCount: shockNumberAfter(state),
    shockTimesMs: withShockTime(state.shockTimesMs, atMs),
    message: { kind: synchronized ? "shockSync" : "shock", energyJ: state.energyJ },
  };
}

/**
 * A press of the SYNC toggle (G1-SYN-001, G1-SYN-002): SYNC switches, the notice and a waiting
 * synchronised shock end (G1-SYN-006, G1-SYN-007); the charge and the phase stay.
 *
 * @param state - The state before the press.
 * @param nowMs - The session time of the press.
 * @returns The state after the press.
 */
export function syncToggled(state: DefibrillationState, nowMs: number): DefibrillationState {
  return {
    ...state,
    sync: !state.sync,
    syncSinceMs: state.sync ? undefined : nowMs,
    noQrs: false,
    wait: undefined,
  };
}

/**
 * The press of `SHOCK` with SYNC on (G1-SYN-005): the shock waits for the next QRS; the notice of
 * an earlier attempt ends (G1-SYN-006).
 *
 * @param state - The state in the phase `charged`.
 * @param nowMs - The session time of the press.
 * @returns The state with a waiting shock.
 */
export function waitStarted(state: DefibrillationState, nowMs: number): DefibrillationState {
  return { ...state, noQrs: false, wait: { pressedAtMs: nowMs, scannedUntilMs: nowMs } };
}

/**
 * A scan of a waiting synchronised shock that found no QRS yet: the next scan starts where this
 * one ended.
 *
 * @param state - The state with a waiting shock.
 * @param untilMs - The session time up to which the QRS have been looked at.
 * @returns The state with the moved scan position.
 */
export function waitScanned(state: DefibrillationState, untilMs: number): DefibrillationState {
  return state.wait === undefined
    ? state
    : { ...state, wait: { ...state.wait, scannedUntilMs: untilMs } };
}

/**
 * The end of the window of a waiting synchronised shock without a QRS (G1-SYN-006): the shock is not
 * delivered, the charge is kept and the notice shows.
 *
 * @param state - The state with a waiting shock.
 * @returns The state with the notice.
 */
export function waitExpired(state: DefibrillationState): DefibrillationState {
  return { ...state, noQrs: true, wait: undefined };
}
