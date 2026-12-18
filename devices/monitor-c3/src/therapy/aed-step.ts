import { onBlock, startAnalysis } from "./aed-analysis.js";
import {
  finishAedCharge,
  finishDeliverPrompt,
  finishPreShockCpr,
  onPreShockTone,
  startAedCharge,
} from "./aed-charge.js";
import { finishNote, onAedElectrodes, onAedInterval, revealAed } from "./aed-entry.js";
import { onAedJogPress, onAedJogRotate, onAedKey } from "./aed-keys.js";
import { finishAedHold, finishInternalDischarge, releaseAedShock } from "./aed-shock.js";
import { emit } from "./therapy-draft.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyInput, TherapyTimerName } from "./therapy-effects.js";
import type {
  TherapyEvent,
  TherapyInputEvent,
  TherapyPatientEvent,
  TherapyTimerEvent,
} from "./therapy-event-types.js";

/** AE33: 10 s after readiness without a shock the paused metronome resumes. */
function resumeMetronomeAfterReady(draft: Draft): Draft {
  return draft.state.aed?.ready === true
    ? emit(draft, { kind: "raise", event: "metronome.resume" })
    : draft;
}

/** AE12: the warning of Autostart is over and the analysis starts. */
function finishWarning(draft: Draft, input: TherapyInput): Draft {
  return draft.state.aed?.phase === "autoWarning"
    ? startAnalysis(draft, input, "autostart")
    : draft;
}

/** A handler of one timer of AED mode. */
type TimerHandler = (draft: Draft, input: TherapyInput) => Draft;

function endPreShockCpr(draft: Draft): Draft {
  return finishPreShockCpr(draft);
}

function endDeliverPrompt(draft: Draft): Draft {
  return finishDeliverPrompt(draft);
}

function endMetronomePause(draft: Draft): Draft {
  return resumeMetronomeAfterReady(draft);
}

function endNote(draft: Draft): Draft {
  return finishNote(draft);
}

function drawCurves(draft: Draft): Draft {
  return revealAed(draft, "curves");
}

function drawPanel(draft: Draft): Draft {
  return revealAed(draft, "panel");
}

/** The timers of AED mode by name; the timers the two defibrillation modes share are here too. */
const TIMER_HANDLERS: ReadonlyMap<TherapyTimerName, TimerHandler> = new Map<
  TherapyTimerName,
  TimerHandler
>([
  ["autoWarning", finishWarning],
  ["block", onBlock],
  ["chargeDelay", startAedCharge],
  ["charge", finishAedCharge],
  ["preShock", endPreShockCpr],
  ["preShockTock", onPreShockTone],
  ["deliverPrompt", endDeliverPrompt],
  ["shockHold", finishAedHold],
  ["internalDischarge", finishInternalDischarge],
  ["metResume", endMetronomePause],
  ["note", endNote],
  ["aedCurves", drawCurves],
  ["aedPanel", drawPanel],
]);

/** The keys, the jog dial and the Shock release of AED mode (AE23 to AE41). */
function stepAedInput(draft: Draft, event: TherapyInputEvent, input: TherapyInput): Draft {
  switch (event.kind) {
    case "key":
      return onAedKey(draft, event.key, input);
    case "shockRelease":
      return releaseAedShock(draft);
    case "jogRotate":
      return onAedJogRotate(draft, event.delta, input);
    case "jogPress":
      return onAedJogPress(draft, input);
  }
}

/** The pads and the cable change the state; a QRS does not (AE05 to AE10). */
function stepAedPatient(draft: Draft, event: TherapyPatientEvent, input: TherapyInput): Draft {
  return event.change === "qrs" ? draft : onAedElectrodes(draft, input);
}

/** The timer of the event, if AED mode has a handler for it. */
function stepAedTimer(
  draft: Draft,
  event: TherapyTimerEvent,
  input: TherapyInput,
): Draft | undefined {
  return TIMER_HANDLERS.get(event.name)?.(draft, input);
}

/**
 * The step of AED mode for an event (06-aed, AE05 to AE55): keys, the Shock release, the jog dial,
 * the pads and the cable, the CPR interval and the timers of the mode.
 *
 * @param draft - The draft, in AED mode.
 * @param event - The event.
 * @param input - What the step looks at.
 * @returns The new draft, or `undefined` for an event the general step takes (the mode entries, the
 *   CPR timer and the mode clock).
 */
export function stepAed(draft: Draft, event: TherapyEvent, input: TherapyInput): Draft | undefined {
  switch (event.kind) {
    case "key":
    case "shockRelease":
    case "jogRotate":
    case "jogPress":
      return stepAedInput(draft, event, input);
    case "patient":
      return stepAedPatient(draft, event, input);
    case "interval":
      return onAedInterval(draft, input);
    case "syncMode":
      return draft;
    case "timer":
      return stepAedTimer(draft, event, input);
    case "mode":
      return undefined;
  }
}
