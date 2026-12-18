import { removeCharge, startCharge } from "./charge-model.js";
import { steppedEnergy } from "./energy-list.js";
import { MESSAGE_MS, SYNC_OFF, defaultEnergyOf, unchanged, withManual } from "./therapy-model.js";

import type { ManualState, TherapyInput, TherapyState, TherapyStep } from "./therapy-model.js";

/** The first repeat of a held energy key comes after this long, in ms (D3-MAN-019). */
export const REPEAT_FIRST_MS = 500;

/** The following repeats come every 250 ms (D3-MAN-019). */
export const REPEAT_NEXT_MS = 250;

/**
 * Removes a charge of either owner without a shock and without a text: the tone stops, the light and
 * `Disarm` follow from the charge being gone (D3-MAN-040).
 *
 * @param state - The therapy.
 * @returns The therapy without a charge.
 */
export function removeChargeSilently(state: TherapyState): TherapyStep {
  if (state.charge === undefined) {
    return unchanged(state);
  }
  return { state: { ...state, charge: undefined }, effects: removeCharge(state.charge).effects };
}

/**
 * Entering Manual Defib mode (MA01, D3-MAN-001 to D3-MAN-004, D3-MAN-008): the default energy of the
 * category, no notice, no message, sync off; a charge of any owner is removed silently, the shock
 * counter keeps its mission value.
 *
 * @param state - The therapy.
 * @param input - The category and the defaults.
 * @returns The therapy in Manual Defib mode.
 */
export function enterManual(state: TherapyState, input: TherapyInput): TherapyStep {
  const removed = removeChargeSilently(state);
  const manual: ManualState = {
    energyJ: defaultEnergyOf(input),
    recharge: false,
    message: undefined,
    repeat: undefined,
    sync: SYNC_OFF,
  };
  return { state: withManual(removed.state, manual), effects: removed.effects };
}

/**
 * Leaving Manual Defib mode (MA16, SY13, D3-MAN-007, D3-SYN-019, D3-SYN-020): the charge is removed
 * silently, no `Charge Removed` shows later, and sync that is on goes off with `syncChanged`. The
 * alarm state is the new mode's (no `sync.exited`).
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns The therapy without Manual Defib state.
 */
export function leaveManual(state: TherapyState, nowMs: number): TherapyStep {
  const removed = removeChargeSilently(state);
  const syncOff = state.manual?.sync.on === true;
  return {
    state: { ...removed.state, manual: undefined },
    effects: [
      ...removed.effects,
      ...(syncOff ? [{ kind: "syncChanged" as const, on: false, atMs: nowMs }] : []),
    ],
  };
}

/**
 * Removes the charge and shows `Charge Removed` for 5 s (D3-MAN-038, D3-MAN-039, D3-MAN-041): the
 * charge model's removal, the held synchronised shock ends with it (D3-SYN-015).
 *
 * @param state - The therapy in Manual Defib mode.
 * @param atMs - The clock time of the removal.
 * @returns The therapy.
 */
export function removeWithMessage(state: TherapyState, atMs: number): TherapyStep {
  const { manual } = state;
  if (manual === undefined) {
    return unchanged(state);
  }
  const removed = removeChargeSilently(state);
  return {
    state: withManual(removed.state, {
      ...manual,
      message: { kind: "chargeRemoved", untilMs: atMs + MESSAGE_MS, energyJ: undefined },
      sync: { ...manual.sync, armed: undefined },
    }),
    effects: removed.effects,
  };
}

/**
 * One step of the energy (MA02, MA03, MA07, D3-MAN-017, D3-MAN-018, D3-MAN-021 to D3-MAN-023): the
 * next energy at once; a timed message ends; a charge that is filling or stored is removed and the
 * notice `Energy Changed. Please Recharge.` stays until `Charge`, a shock or leaving the mode. At
 * the end of the list nothing changes.
 *
 * @param state - The therapy.
 * @param delta - `1` for `energyUp`, `-1` for `energyDown`.
 * @returns The step; the same state at the end of the list.
 */
export function stepEnergyBy(state: TherapyState, delta: -1 | 1): TherapyStep {
  const { manual } = state;
  if (manual === undefined) {
    return unchanged(state);
  }
  const energyJ = steppedEnergy(manual.energyJ, delta);
  if (energyJ === manual.energyJ) {
    return unchanged(state);
  }
  const removed = removeChargeSilently(state);
  return {
    state: withManual(removed.state, {
      ...manual,
      energyJ,
      message: undefined,
      recharge: manual.recharge || state.charge !== undefined,
      sync: { ...manual.sync, armed: undefined },
    }),
    effects: removed.effects,
  };
}

/**
 * A press of an energy key: the first step at once and the repeat of a held key (D3-MAN-019). The
 * key tone of the first step is the input pipeline's; the repeats play it (`therapy-advance.ts`).
 *
 * @param state - The therapy.
 * @param delta - `1` for `energyUp`, `-1` for `energyDown`.
 * @param nowMs - The clock time of the press.
 * @returns The step; a key at the end of its list starts no repeat.
 */
export function pressEnergy(state: TherapyState, delta: -1 | 1, nowMs: number): TherapyStep {
  const step = stepEnergyBy(state, delta);
  const { manual } = step.state;
  if (manual === undefined || step.state === state) {
    return step;
  }
  return {
    ...step,
    state: withManual(step.state, {
      ...manual,
      repeat: { delta, nextAtMs: nowMs + REPEAT_FIRST_MS },
    }),
  };
}

/**
 * The release of an energy key ends its repeat (D3-MAN-019).
 *
 * @param state - The therapy.
 * @param delta - The key that came up.
 * @returns The therapy without that repeat.
 */
export function releaseEnergy(state: TherapyState, delta: -1 | 1): TherapyStep {
  const { manual } = state;
  if (manual?.repeat?.delta !== delta) {
    return unchanged(state);
  }
  return { state: withManual(state, { ...manual, repeat: undefined }), effects: [] };
}

/**
 * Whether `charge` starts a charge: Manual Defib mode, no charge yet and the pads cable plugged in
 * (D3-MAN-025, D3-MAN-026, D3-MAN-032); the pads need not be on the patient.
 *
 * @param state - The therapy.
 * @param input - The cable.
 * @returns `true` when a press of `charge` has an effect.
 */
export function canCharge(state: TherapyState, input: Pick<TherapyInput, "therapyCable">): boolean {
  return state.manual !== undefined && state.charge === undefined && input.therapyCable;
}

/**
 * A press of `charge` (MA04, MA05, MA15, D3-MAN-025 to D3-MAN-032): with the pads cable plugged in
 * and no charge, charging starts to the selected energy with the auto-disarm time and the tone
 * volume of the setup; the notice and a timed message are cleared. Otherwise nothing happens.
 *
 * @param state - The therapy.
 * @param input - The cable and the setup.
 * @param nowMs - The clock time of the press.
 * @returns The step.
 */
export function pressCharge(state: TherapyState, input: TherapyInput, nowMs: number): TherapyStep {
  const { manual } = state;
  if (manual === undefined || !canCharge(state, input)) {
    return unchanged(state);
  }
  const started = startCharge(
    {
      owner: "manual",
      energyJ: manual.energyJ,
      autoDisarmS: input.autoDisarmS,
      volume: input.chargeToneVolume,
    },
    nowMs,
  );
  return {
    state: withManual(
      { ...state, charge: started.charge },
      { ...manual, recharge: false, message: undefined },
    ),
    effects: started.effects,
  };
}

/**
 * A press of `Disarm` (MA09, D3-MAN-038): the charge is removed and `Charge Removed` shows.
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns The step; nothing without a charge.
 */
export function pressDisarm(state: TherapyState, nowMs: number): TherapyStep {
  return state.charge === undefined ? unchanged(state) : removeWithMessage(state, nowMs);
}

/**
 * The pads cable went away (MA11, D3-MAN-039): a charge that is filling or stored is removed and
 * `Charge Removed` shows.
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns The step; nothing without a charge.
 */
export function cableUnplugged(state: TherapyState, nowMs: number): TherapyStep {
  return state.charge === undefined ? unchanged(state) : removeWithMessage(state, nowMs);
}

/**
 * The patient category changed (MA08, D3-MAN-020, D3-MAN-024): the default energy of the new
 * category is selected. A charge stays when the default equals the charged energy, otherwise it is
 * removed and the notice shows.
 *
 * @param state - The therapy.
 * @param input - The new category and the defaults.
 * @returns The step.
 */
export function categoryChanged(state: TherapyState, input: TherapyInput): TherapyStep {
  const { manual } = state;
  if (manual === undefined) {
    return unchanged(state);
  }
  const energyJ = defaultEnergyOf(input);
  const keeps = state.charge === undefined || state.charge.energyJ === energyJ;
  const removed = keeps ? unchanged(state) : removeChargeSilently(state);
  return {
    state: withManual(removed.state, {
      ...manual,
      energyJ,
      recharge: manual.recharge || !keeps,
      sync: keeps ? manual.sync : { ...manual.sync, armed: undefined },
    }),
    effects: removed.effects,
  };
}
