import type { MonitorC3Mode } from "@openresus/protocol";

import { draftOf, change } from "./pacer-draft.js";
import { onModeEntered, onModeLeft } from "./pacer-entry.js";
import { onPanelInput } from "./pacer-keys.js";
import { onPatientChange } from "./pacer-patient.js";
import { fixPromptTimedOut, promptTimedOut } from "./pacer-prompts.js";
import { onQrs } from "./pacer-pulses.js";
import { endSelection } from "./pacer-selection.js";
import { settle } from "./pacer-settle.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput, PacerStep, PacerTimerName } from "./pacer-effects.js";
import type { PacerKeyInput } from "./pacer-keys.js";
import type { PacerState } from "./pacer-model.js";
import type { PatientChange } from "./pacer-patient.js";

/** The region `mode` entered a mode (OM01 to OM13). */
export interface PacerModeEvent {
  readonly kind: "mode";
  readonly mode: MonitorC3Mode;
}

/** The region `mode` left pacer mode (`mode.leftPacer`, raised before the entry event of the next mode). */
export interface PacerModeLeftEvent {
  readonly kind: "modeLeft";
}

/** The pads or the cable came on or went off, or lead II changed (13-statechart `patient.*`). */
export interface PacerPatientEvent {
  readonly kind: "patient";
  readonly change: PatientChange;
}

/** A QRS of the server rhythm at the time of its onset (`patient.qrs`). */
export interface PacerQrsEvent {
  readonly kind: "qrs";
  readonly atMs: number;
}

/** A timer of the region fired. */
export interface PacerTimerEvent {
  readonly kind: "timer";
  readonly name: PacerTimerName;
}

/** Manual mode drew its panel (`manual.entered`): the frozen pacer panel goes (OQ-807). */
export interface PacerManualEnteredEvent {
  readonly kind: "manualEntered";
}

/** What happened to the world around the panel: the modes, the patient, the time. */
export type PacerWorldEvent =
  | PacerModeEvent
  | PacerModeLeftEvent
  | PacerPatientEvent
  | PacerQrsEvent
  | PacerTimerEvent
  | PacerManualEnteredEvent;

/** What happened to the region `pacer` (13-statechart, region `pacer`). */
export type PacerEvent = PacerKeyInput | PacerWorldEvent;

/** The timers whose end closes a selection, a prompt or the note (PA09, PA23, PA33, PA38, PA50, PA51, PA56). */
function onTimer(draft: Draft, name: PacerTimerName): Draft {
  switch (name) {
    case "pacerSelect":
      return endSelection(draft);
    case "pacerPrompt":
      return promptTimedOut(draft);
    case "fixPrompt":
      return fixPromptTimedOut(draft);
    case "pacerNote":
      return change(draft, { note: false });
    case "pacerPulse":
      return draft;
  }
}

/** The events that change the mode, the patient or the time. */
function onWorld(draft: Draft, event: PacerWorldEvent, input: PacerInput): Draft {
  switch (event.kind) {
    case "mode":
      return onModeEntered(draft, event.mode);
    case "modeLeft":
      return onModeLeft(draft, input);
    case "patient":
      return onPatientChange(draft, event.change, input);
    case "qrs":
      return onQrs(draft, event.atMs);
    case "timer":
      return onTimer(draft, event.name);
    case "manualEntered":
      return change(draft, { frozen: undefined });
  }
}

function react(draft: Draft, event: PacerEvent, input: PacerInput): Draft {
  if (
    event.kind === "key" ||
    event.kind === "jogRotate" ||
    event.kind === "jogPress" ||
    event.kind === "homeRelease" ||
    event.kind === "monitorRelease"
  ) {
    return onPanelInput(draft, event, input);
  }
  return onWorld(draft, event, input);
}

/**
 * One step of the region `pacer` (13-statechart, PA01 to PA56): a pure function of the state, the
 * event and what the step looks at. The pacer panel, its prompts and the therapy state are in one
 * state record; the timers, the reports and the events for the other regions come from how the
 * state changed.
 *
 * @param state - The state before the event.
 * @param event - The event.
 * @param input - What the step looks at.
 * @returns The new state and the effects, in order.
 */
export function stepPacer(state: PacerState, event: PacerEvent, input: PacerInput): PacerStep {
  const fired = event.kind === "timer" ? event.name : undefined;
  return settle(state, react(draftOf(state), event, input), input, fired);
}
