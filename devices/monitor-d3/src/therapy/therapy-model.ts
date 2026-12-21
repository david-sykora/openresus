import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";
import type { PatientSnapshot } from "@openresus/protocol";

import type { AedSettings, AedState } from "../aed/aed-model.js";
import type { PatientCategory } from "../machine/trainee-settings.js";
import type { VolumeLevel } from "../sound/gain.js";
import type { ChargeState } from "./charge-model.js";
import type { ManualEnergyJ } from "./energy-list.js";
import type { TherapyEffect } from "./therapy-effects.js";

/**
 * The state of the therapy (07, 08): the shock counter, the charge of the shared model and the
 * state of Manual Defib mode with its sync flag. It lives in the machine context; the steps in
 * `manual-step.ts`, `shock-step.ts`, `sync/*` and `therapy-advance.ts` are pure.
 */

/** The texts that show for 5 s in `therapyPrompt` (D3-MAN-041, D3-MAN-044, D3-MAN-045). */
export type ManualMessageKind = "chargeRemoved" | "shockDelivered" | "impedanceHigh";

/** How long a timed message shows (D3-MAN-041, D3-MAN-044, D3-MAN-045). */
export const MESSAGE_MS = 5000;

/** A timed message of the therapy window and the clock time it ends at. */
export interface ManualMessage {
  readonly kind: ManualMessageKind;
  readonly untilMs: number;
  /** The energy of a delivered shock, for `<e> J Delivered`. */
  readonly energyJ: ManualEnergyJ | undefined;
}

/** A held energy key: its direction and the time of its next step (D3-MAN-019). */
export interface EnergyRepeat {
  readonly delta: -1 | 1;
  readonly nextAtMs: number;
}

/** A synchronised shock waiting for an R wave while the Shock key is held (D3-SYN-013). */
export interface ArmedShock {
  /** The clock time of the press. */
  readonly pressedAtMs: number;
  /** The delivery time, 30 ms after the peak of the R wave that was accepted; `undefined` until one is. */
  readonly deliverAtMs: number | undefined;
}

/** Synchronised cardioversion (08): whether sync is on and what it remembers. */
export interface SyncState {
  readonly on: boolean;
  /** The clock time sync was switched on; the `SYNC` box starts lit then (D3-SYN-005). */
  readonly onAtMs: number;
  /** The clock time of the peak of the last R wave while sync is on; `undefined` before the first (D3-SYN-011). */
  readonly lastRwaveAtMs: number | undefined;
  /** The peaks of the R waves of the last 30 s, oldest first: the markers of `wave1` are drawn from them (D3-SYN-008). */
  readonly rwavePeaks: readonly number[];
  readonly armed: ArmedShock | undefined;
}

/** Manual Defib mode (07): the selected energy and what the window shows besides the charge. */
export interface ManualState {
  readonly energyJ: ManualEnergyJ;
  /** The notice `Energy Changed. Please Recharge.` is active (D3-MAN-023). */
  readonly recharge: boolean;
  readonly message: ManualMessage | undefined;
  readonly repeat: EnergyRepeat | undefined;
  readonly sync: SyncState;
}

/** Everything the therapy remembers of a mission. */
export interface TherapyState {
  /** The shocks of the mission, Manual Defib and AED together (D3-MAN-047). */
  readonly shocks: number;
  /** The clock times of the shocks delivered in the mission, oldest first; the ECG rows draw their artefact (D3-ECG-249). */
  readonly shockTimesMs: readonly number[];
  /** The charge of either owner (D3-MAN-048). */
  readonly charge: ChargeState | undefined;
  /** The state of Manual Defib mode; `undefined` in the other modes. */
  readonly manual: ManualState | undefined;
  /** The state of the AED mode (06); `undefined` in the other modes. */
  readonly aed: AedState | undefined;
  /** The device's copy of the instructor's forced decision; consumed by a decision only (D3-AED-034). */
  readonly override: DecisionOverride;
}

/** Sync off. */
export const SYNC_OFF: SyncState = {
  on: false,
  onAtMs: 0,
  lastRwaveAtMs: undefined,
  rwavePeaks: [],
  armed: undefined,
};

/** The therapy of a new mission (D3-PWR-090): no shock, no charge, no mode. */
export const FRESH_THERAPY: TherapyState = {
  shocks: 0,
  shockTimesMs: [],
  charge: undefined,
  manual: undefined,
  aed: undefined,
  override: "auto",
};

/** What a step reads outside the therapy state: the profile in force, the category and the patient's facts. */
export interface TherapyInput {
  readonly category: PatientCategory;
  /** `manual.defaultEnergyAdu` and `manual.defaultEnergyPed` (D3-SET-450, D3-SET-451). */
  readonly defaultEnergyAdu: ManualEnergyJ;
  readonly defaultEnergyPed: ManualEnergyJ;
  /** `manual.autoDisarmS` (D3-SET-452). */
  readonly autoDisarmS: number;
  /** `manual.chargeToneVolume` (D3-SET-454). */
  readonly chargeToneVolume: VolumeLevel;
  /** `manual.syncAfterShock` (D3-SET-490). */
  readonly syncAfterShock: boolean;
  /** The pads cable is plugged in. */
  readonly therapyCable: boolean;
  /** The pads are on the patient. */
  readonly padsOn: boolean;
  /** `simulation.padImpedanceOhm`. */
  readonly impedanceOhm: number;
  /** The setup group `aed` in force (D3-SET-400 to D3-SET-413). */
  readonly aed: AedSettings;
  /** The latest patient snapshot: the shared decision reads its rhythm (D3-AED-034); `undefined` before the first. */
  readonly patient: PatientSnapshot | undefined;
}

/** The state after a step and the effects of the step, in order. */
export interface TherapyStep {
  readonly state: TherapyState;
  readonly effects: readonly TherapyEffect[];
}

/**
 * The default energy of the category in force (D3-MAN-003, D3-MAN-020).
 *
 * @param input - The category and the defaults of the profile.
 * @returns The energy.
 */
export function defaultEnergyOf(input: TherapyInput): ManualEnergyJ {
  return input.category === "adult" ? input.defaultEnergyAdu : input.defaultEnergyPed;
}

/**
 * A step that changes nothing.
 *
 * @param state - The therapy.
 * @returns The step.
 */
export function unchanged(state: TherapyState): TherapyStep {
  return { state, effects: [] };
}

/**
 * Replaces the Manual Defib state of the therapy.
 *
 * @param state - The therapy.
 * @param manual - The new Manual Defib state.
 * @returns The therapy with it.
 */
export function withManual(state: TherapyState, manual: ManualState): TherapyState {
  return { ...state, manual };
}
