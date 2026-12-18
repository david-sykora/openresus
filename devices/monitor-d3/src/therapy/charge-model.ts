import { chargeTimeMs } from "./charge-time.js";

import type { VolumeLevel } from "../sound/gain.js";
import type { ManualEnergyJ } from "./energy-list.js";
import type { ChargeToneId, TherapyEffect } from "./therapy-effects.js";

/**
 * The shared charge model (D3-MAN-048): the charge of the defibrillator in Manual Defib mode and in
 * AED mode, as state plus pure steps that return effects. It knows no text. The owner of a charge
 * is part of its state; leaving the mode that owns a charge removes it silently, whatever the owner
 * (D3-MAN-007, D3-MAN-008).
 */

/** Who asked for the charge. */
export type ChargeOwner = "manual" | "aed";

/** The stages of a charge: filling, then stored with the Shock key armed. */
export type ChargePhase = "charging" | "charged";

/** A running or stored charge. */
export interface ChargeState {
  readonly owner: ChargeOwner;
  readonly energyJ: ManualEnergyJ;
  readonly phase: ChargePhase;
  /** The clock time of the press that started the charge. */
  readonly startedAtMs: number;
  /** The clock time at which the charge is done; the bar is full then. */
  readonly doneAtMs: number;
  /** The auto-disarm time of the owner in ms, counted from charge done (D3-MAN-036). */
  readonly autoDisarmMs: number;
  readonly volume: VolumeLevel;
}

/** What a request for a charge carries (D3-MAN-029, D3-MAN-036): the energy, the auto-disarm time of the owner and the tone volume. */
export interface ChargeRequest {
  readonly owner: ChargeOwner;
  readonly energyJ: ManualEnergyJ;
  /** `manual.autoDisarmS` for `manual`, `aed.autoDisarmS` for `aed`. */
  readonly autoDisarmS: number;
  readonly volume: VolumeLevel;
}

/** The charge after a step and the effects of the step. */
export interface ChargeStep {
  readonly charge: ChargeState | undefined;
  readonly effects: readonly TherapyEffect[];
}

/** A charge that ended because its auto-disarm time ran out, with the time it ran out at. */
export interface ChargeAdvance extends ChargeStep {
  readonly autoDisarmedAtMs: number | undefined;
}

/**
 * Starts a charge: `tone-charging` starts with the charge time of the energy as the length of its
 * sweep (D3-MAN-029, D3-MAN-030).
 *
 * @param request - The owner, the energy, the auto-disarm time and the volume.
 * @param nowMs - The clock time of the press.
 * @returns The charging state and the tone.
 */
export function startCharge(request: ChargeRequest, nowMs: number): ChargeStep {
  const timeMs = chargeTimeMs(request.energyJ);
  return {
    charge: {
      owner: request.owner,
      energyJ: request.energyJ,
      phase: "charging",
      startedAtMs: nowMs,
      doneAtMs: nowMs + timeMs,
      autoDisarmMs: request.autoDisarmS * 1000,
      volume: request.volume,
    },
    effects: [{ kind: "chargingTone", chargeTimeS: timeMs / 1000, volume: request.volume }],
  };
}

/** The tone that plays in a phase. */
function toneOf(phase: ChargePhase): ChargeToneId {
  return phase === "charging" ? "tone-charging" : "tone-charge-done";
}

/**
 * Removes a charge without a shock: the tone of its phase stops (D3-MAN-040). The light, `Disarm`,
 * the auto-disarm time and the text follow from the charge being gone; no device action is sent.
 *
 * @param charge - The charge.
 * @returns No charge and the stop of its tone.
 */
export function removeCharge(charge: ChargeState): ChargeStep {
  return { charge: undefined, effects: [{ kind: "stopTone", tone: toneOf(charge.phase) }] };
}

/**
 * The time of the next event of a charge: charge done while charging, the auto disarm while
 * charged (D3-MAN-033, D3-MAN-036).
 *
 * @param charge - The charge.
 * @returns A clock time.
 */
export function chargeDeadline(charge: ChargeState): number {
  return charge.phase === "charging" ? charge.doneAtMs : charge.doneAtMs + charge.autoDisarmMs;
}

/**
 * Handles the one next event of a charge if it is due: charge done (`tone-charging` stops and
 * `tone-charge-done` starts at once, D3-MAN-033) or the auto disarm (the charge is removed,
 * D3-MAN-037). Each call moves the charge forward or ends it, so a loop over due events always
 * makes progress.
 *
 * @param charge - The charge.
 * @param nowMs - The clock time.
 * @returns The charge after the event and its effects; unchanged when nothing is due.
 */
export function advanceCharge(charge: ChargeState, nowMs: number): ChargeAdvance {
  if (chargeDeadline(charge) > nowMs) {
    return { charge, effects: [], autoDisarmedAtMs: undefined };
  }
  if (charge.phase === "charging") {
    return {
      charge: { ...charge, phase: "charged" },
      effects: [
        { kind: "stopTone", tone: "tone-charging" },
        { kind: "chargeDoneTone", volume: charge.volume },
      ],
      autoDisarmedAtMs: undefined,
    };
  }
  return { ...removeCharge(charge), autoDisarmedAtMs: chargeDeadline(charge) };
}

/** What the impedance allows at the moment of a shock. */
export interface ShockRequest {
  /** Whether the pads and the impedance refuse the shock (D3-MAN-045). */
  readonly refused: boolean;
  readonly synchronized: boolean;
  /** The delivery time; for a refusal the time of the attempt. */
  readonly atMs: number;
}

/** The outcome of a press of Shock on a stored charge. */
export interface ShockStep {
  /** Always `undefined`: the charge is gone after a delivery and after a refusal. */
  readonly charge: undefined;
  readonly shocks: number;
  readonly delivered: boolean;
  readonly effects: readonly TherapyEffect[];
}

/** The highest shock number the protocol carries (`MAX_SHOCK_NUMBER`). */
const MAX_SHOCKS = 999;

/**
 * The shock of a stored charge (D3-MAN-042 to D3-MAN-045, D3-MAN-048): when the impedance allows
 * it, `tone-charge-done` stops, the counter rises by one and `defibrillate` is sent with the energy
 * of the charge and the new counter, and the ECG relearns; no tone plays. When the impedance refuses
 * it, the charge is removed internally (D3-MAN-040), nothing is sent and the counter stays.
 *
 * @param charge - The stored charge.
 * @param shocks - The shock counter of the mission.
 * @param request - The refusal, whether it is synchronised and the time.
 * @returns The new counter, whether a shock was delivered and the effects.
 */
export function releaseCharge(
  charge: ChargeState,
  shocks: number,
  request: ShockRequest,
): ShockStep {
  const stop: TherapyEffect = { kind: "stopTone", tone: toneOf(charge.phase) };
  if (request.refused) {
    return { charge: undefined, shocks, delivered: false, effects: [stop] };
  }
  const shockNumber = Math.min(MAX_SHOCKS, shocks + 1);
  return {
    charge: undefined,
    shocks: shockNumber,
    delivered: true,
    effects: [
      stop,
      {
        kind: "defibrillate",
        energyJ: charge.energyJ,
        synchronized: request.synchronized,
        shockNumber,
        atMs: request.atMs,
      },
      { kind: "shockDelivered" },
    ],
  };
}
