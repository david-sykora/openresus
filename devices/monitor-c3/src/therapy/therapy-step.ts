import { stepAed } from "./aed-step.js";
import { onCprSecond, onModeSecond } from "./clocks.js";
import { finishEntry, onModeEntered } from "./manual-entry.js";
import {
  cancelCharge,
  finishAbort,
  finishCharge,
  finishShockHold,
  resumeMetronomeAfterReady,
} from "./manual-flow.js";
import { onJogPress, onJogRotate, onKey } from "./manual-keys.js";
import {
  finishSyncDelay,
  finishSyncWindow,
  followSyncMode,
  onSyncQrs,
  releaseShockKey,
} from "./sync-hold.js";
import { change, draftOf, emit } from "./therapy-draft.js";
import { isChargeHeld } from "./therapy-model.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyInput, TherapyStep, TherapyTimerName } from "./therapy-effects.js";
import type {
  TherapyEvent,
  TherapyInputEvent,
  TherapyPatientEvent,
} from "./therapy-event-types.js";
import type { TherapyState } from "./therapy-model.js";

export type { TherapyEvent } from "./therapy-event-types.js";

/** MA25: the reminder shows when the CPR interval is reached in the idle state, without a text of higher priority. */
function onInterval(draft: Draft, input: TherapyInput): Draft {
  const { phase, note } = draft.state;
  if (
    phase !== "idle" ||
    note !== undefined ||
    !input.cableConnected ||
    !input.setup.defib.reminderAnalyse
  ) {
    return draft;
  }
  return emit(change(draft, { reminder: true }), {
    kind: "voice",
    id: "voice-assess-heart-rhythm",
    delayMs: 0,
  });
}

/** MA23: the temporary text of manual mode goes. */
function clearNote(draft: Draft): Draft {
  return change(draft, { note: undefined });
}

/**
 * The timer handlers of manual mode and of the clocks by the name of the timer; the timers of AED
 * mode are in `aed-step.ts` and have no entry here.
 */
const TIMER_HANDLERS: ReadonlyMap<TherapyTimerName, (draft: Draft, input: TherapyInput) => Draft> =
  new Map<TherapyTimerName, (draft: Draft, input: TherapyInput) => Draft>([
    ["manualEntry", finishEntry],
    ["charge", finishCharge],
    // MA17, OQ-783: the 30 s end the charge in the ready and the hold stage alike.
    ["readyTimeout", cancelCharge],
    ["shockHold", finishShockHold],
    ["syncWindow", finishSyncWindow],
    ["syncDelay", finishSyncDelay],
    ["shockAbort", finishAbort],
    ["instrMsg", clearNote],
    ["metResume", resumeMetronomeAfterReady],
    ["cprSecond", onCprSecond],
    ["modeSecond", onModeSecond],
  ]);

/** MA33, MA34: the cable comes off and a charge ends as a technical abort (C3-MAN-039); SY11, SY12: a QRS ends a sync hold that waits for it. */
function onPatient(
  draft: Draft,
  input: TherapyInput,
  changed: TherapyPatientEvent["change"],
): Draft {
  if (changed === "qrs") {
    return onSyncQrs(draft, input);
  }
  return changed === "cableOff" && isChargeHeld(draft.state.phase)
    ? cancelCharge(draft, input)
    : draft;
}

/** A timer of manual mode or of a clock; a timer without a handler here changes nothing. */
function onTimer(draft: Draft, name: TherapyTimerName, input: TherapyInput): Draft {
  return TIMER_HANDLERS.get(name)?.(draft, input) ?? draft;
}

/** The keys, the jog dial and the Shock release in manual mode (MA06 to MA24, SY10 to SY14). */
function handleManualInput(draft: Draft, event: TherapyInputEvent, input: TherapyInput): Draft {
  switch (event.kind) {
    case "key":
      return onKey(draft, event.key, input);
    case "shockRelease":
      return releaseShockKey(draft);
    case "jogRotate":
      return onJogRotate(draft, event.delta, input);
    case "jogPress":
      return onJogPress(draft, input);
  }
}

/** The handler of an event in manual mode, in the other modes and for the clocks. */
function handleManual(draft: Draft, event: TherapyEvent, input: TherapyInput): Draft {
  switch (event.kind) {
    case "mode":
      return onModeEntered(draft, event.mode, input);
    case "timer":
      return onTimer(draft, event.name, input);
    case "interval":
      return onInterval(draft, input);
    case "syncMode":
      return followSyncMode(draft, event.mode);
    case "patient":
      return onPatient(draft, input, event.change);
    case "key":
    case "shockRelease":
    case "jogRotate":
    case "jogPress":
      return handleManualInput(draft, event, input);
  }
}

/**
 * The handler of an event: AED mode takes the events it knows, the rest goes to the general step.
 * While the manual panel switches in from AED mode the AED panel only stays on the screen and takes
 * nothing (C3-MAN-004).
 */
function handle(draft: Draft, event: TherapyEvent, input: TherapyInput): Draft {
  const inAed = draft.state.aed !== undefined && draft.state.phase !== "entering";
  return (inAed ? stepAed(draft, event, input) : undefined) ?? handleManual(draft, event, input);
}

/**
 * The pads have been on the patient with the cable plugged in: `Therapy electrodes loose` needs
 * that contact (C3-MAN-010, C3-AED-028, OQ-768).
 */
function trackContact(draft: Draft, input: TherapyInput): Draft {
  const { phase, aed, padsContact } = draft.state;
  const panel = phase !== undefined || aed !== undefined;
  return panel && !padsContact && input.cableConnected && input.padsOn
    ? change(draft, { padsContact: true })
    : draft;
}

/**
 * A change of the AED state drops the prompts that still wait for their time, before the prompts of
 * the new state are asked for: a prompt describes the state that was shown (C3-AED-086, OQ-802).
 */
function dropStaleVoices(before: TherapyState, after: Draft): Draft {
  return before.aed?.phase === after.state.aed?.phase
    ? after
    : { ...after, effects: [{ kind: "voiceDrop" }, ...after.effects] };
}

/**
 * One step of the region `therapy` (13-statechart, MA01 to MA41, CT01 to CT07): a pure function of
 * the state, the event and what the machine knows (the clock, the mode, the setup, the cable, the
 * pads, the battery and the open menus). The machine applies the new state and the effects.
 *
 * @param state - The state before the event.
 * @param event - The event.
 * @param input - What the step looks at.
 * @returns The new state and the effects, in order.
 */
export function stepTherapy(
  state: TherapyState,
  event: TherapyEvent,
  input: TherapyInput,
): TherapyStep {
  return dropStaleVoices(state, trackContact(handle(draftOf(state), event, input), input));
}
