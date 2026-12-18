import { aedDuesOf, handleAedCharge, handleAedDue } from "../aed/aed-advance.js";
import { deliverArmed } from "../sync/sync-shock.js";
import { advanceCharge, chargeDeadline } from "./charge-model.js";
import { REPEAT_NEXT_MS, removeWithMessage, stepEnergyBy } from "./manual-step.js";
import { unchanged, withManual } from "./therapy-model.js";

import type { AedDueKind } from "../aed/aed-advance.js";
import type { TherapyInput, TherapyState, TherapyStep } from "./therapy-model.js";

/** The events of the therapy that are due at a time, in the order they win a tie: the charge, the synchronised delivery, a repeat, the end of a message, the timers of the AED state. */
type DueKind = "charge" | "deliver" | "repeat" | "message" | AedDueKind;

/** One event that is due at a clock time. */
interface Due {
  readonly kind: DueKind;
  readonly atMs: number;
}

/**
 * The most events one call handles. Every handled event moves its due time forward or ends it, so
 * the loop ends by itself; the bound guards the progress when a clock jumps far ahead.
 */
export const MAX_DUE_EVENTS = 100;

/** The events that are pending in a state. */
function pendingOf(state: TherapyState): readonly Due[] {
  const { manual, charge } = state;
  const dues: Due[] = [];
  if (charge !== undefined) {
    dues.push({ kind: "charge", atMs: chargeDeadline(charge) });
  }
  const deliverAtMs = manual?.sync.armed?.deliverAtMs;
  if (deliverAtMs !== undefined) {
    dues.push({ kind: "deliver", atMs: deliverAtMs });
  }
  if (manual?.repeat !== undefined) {
    dues.push({ kind: "repeat", atMs: manual.repeat.nextAtMs });
  }
  if (manual?.message !== undefined) {
    dues.push({ kind: "message", atMs: manual.message.untilMs });
  }
  dues.push(...aedDuesOf(state.aed));
  return dues;
}

/** The earliest pending event; the first of the list wins a tie. */
function earliestOf(state: TherapyState): Due | undefined {
  return pendingOf(state).reduce<Due | undefined>(
    (best, due) => (best === undefined || due.atMs < best.atMs ? due : best),
    undefined,
  );
}

/**
 * The time of the next event of the therapy: charge done, the auto disarm, the delivery of a
 * synchronised shock, the next repeat of a held energy key, the end of a timed message, a timer of
 * the AED state.
 *
 * @param state - The therapy.
 * @returns A clock time, or `undefined` when nothing is pending.
 */
export function therapyDeadline(state: TherapyState): number | undefined {
  return earliestOf(state)?.atMs;
}

/** The charge reaches charge done or its auto disarm. */
function handleCharge(state: TherapyState, due: Due): TherapyStep {
  const { charge } = state;
  if (charge === undefined) {
    return unchanged(state);
  }
  if (charge.owner === "aed") {
    return handleAedCharge(state, due.atMs);
  }
  const advanced = advanceCharge(charge, due.atMs);
  if (advanced.autoDisarmedAtMs !== undefined) {
    return removeWithMessage(state, advanced.autoDisarmedAtMs);
  }
  return { state: { ...state, charge: advanced.charge }, effects: advanced.effects };
}

/** A held energy key steps again, or ends at the end of the list without a tone (D3-MAN-018, D3-MAN-019). */
function handleRepeat(state: TherapyState, due: Due): TherapyStep {
  const { manual } = state;
  if (manual?.repeat === undefined) {
    return unchanged(state);
  }
  const { delta } = manual.repeat;
  const step = stepEnergyBy(state, delta);
  const next = step.state.manual;
  if (next === undefined) {
    return step;
  }
  const repeat = step.state === state ? undefined : { delta, nextAtMs: due.atMs + REPEAT_NEXT_MS };
  return {
    state: withManual(step.state, { ...next, repeat }),
    effects: step.state === state ? [] : [...step.effects, { kind: "keyTone" }],
  };
}

/** The 5 s of a timed message are over. */
function handleMessage(state: TherapyState): TherapyStep {
  const { manual } = state;
  return manual === undefined
    ? unchanged(state)
    : { state: withManual(state, { ...manual, message: undefined }), effects: [] };
}

/** Handles one due event. */
function handle(state: TherapyState, input: TherapyInput, due: Due): TherapyStep {
  switch (due.kind) {
    case "charge":
      return handleCharge(state, due);
    case "deliver":
      return deliverArmed(state, input, due.atMs);
    case "repeat":
      return handleRepeat(state, due);
    case "message":
      return handleMessage(state);
    case "aedEnd":
    case "aedVoice":
    case "aedMetronome":
      return handleAedDue(state, input, { kind: due.kind, atMs: due.atMs });
  }
}

/**
 * Brings the therapy up to date with the clock: every event that is due at or before `nowMs`
 * happens in time order, each at its own time (charge done starts the auto-disarm time from charge
 * done, a message lasts 5 s from its start). Commands call it first, so a setting or a key at the
 * exact moment of a due event sees the event done.
 *
 * @param state - The therapy.
 * @param input - The pads, the impedance and the setup.
 * @param nowMs - The clock time.
 * @returns The step with the effects of the events.
 */
export function advanceTherapy(
  state: TherapyState,
  input: TherapyInput,
  nowMs: number,
): TherapyStep {
  let step: TherapyStep = unchanged(state);
  for (let count = 0; count < MAX_DUE_EVENTS; count += 1) {
    const due = earliestOf(step.state);
    if (due === undefined || due.atMs > nowMs) {
      break;
    }
    const next = handle(step.state, input, due);
    step = { state: next.state, effects: [...step.effects, ...next.effects] };
  }
  return step;
}
