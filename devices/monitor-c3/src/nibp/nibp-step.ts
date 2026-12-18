import type { NibpFailureKind } from "@openresus/protocol";

import { clearTexts, draftOf } from "./nibp-draft.js";
import { beginRunning, onClock, onSecond } from "./nibp-interval.js";
import {
  onCuffOff,
  onDeflated,
  onFailNow,
  onInflated,
  onLockoutEnd,
  onNoCuffDone,
  onResultDue,
  startMeasurement,
} from "./nibp-measure.js";
import { closeInterface, onJogPress, onJogRotate, onSoftkey } from "./nibp-ui.js";

import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { Draft } from "./nibp-draft.js";
import type { NibpInput, NibpStep, NibpTimerName } from "./nibp-effects.js";
import type { NibpState } from "./nibp-model.js";

/** A softkey is pressed. */
export interface NibpSoftkeyEvent {
  readonly kind: "softkey";
  readonly slot: SoftkeySlot;
}

/** The jog dial turns by one detent, `1` clockwise. */
export interface NibpJogRotateEvent {
  readonly kind: "jogRotate";
  readonly delta: 1 | -1;
}

/** The jog dial is pressed. */
export interface NibpJogPressEvent {
  readonly kind: "jogPress";
}

/** Back, Home, Monitor or a key that selects AED, manual or pacer mode (NB03). */
export interface NibpCloseEvent {
  readonly kind: "close";
}

/** The cuff comes off the patient (NB13). */
export interface NibpCuffOffEvent {
  readonly kind: "cuffOff";
}

/** The instructor fails a running measurement at once (NB10). */
export interface NibpFailNowEvent {
  readonly kind: "failNow";
  readonly failure: NibpFailureKind;
}

/** A timer of the region fired. */
export interface NibpTimerEvent {
  readonly kind: "timer";
  readonly name: NibpTimerName;
}

/** What happened to the region `nibp` (13-statechart, region `nibp`). */
export type NibpEvent =
  | NibpSoftkeyEvent
  | NibpJogRotateEvent
  | NibpJogPressEvent
  | NibpCloseEvent
  | NibpCuffOffEvent
  | NibpFailNowEvent
  | NibpTimerEvent;

/** Runs the timer handlers of the region by the name of the timer. */
function onTimer(draft: Draft, input: NibpInput, name: NibpTimerName): Draft {
  switch (name) {
    case "nibpInflate":
      return onInflated(draft, input);
    case "nibpDeflate":
      return onDeflated(draft);
    case "nibpResult":
      return onResultDue(draft, input);
    case "nibpNoCuff":
      return onNoCuffDone(draft, input);
    case "nibpLockout":
      return onLockoutEnd(draft);
    case "nibpText":
      return clearTexts(draft);
    case "nibpSecond":
      return onSecond(draft);
    case "nibpClock":
      return onClock(draft);
  }
}

/** The handler of an event. */
function handle(draft: Draft, event: NibpEvent, input: NibpInput): Draft {
  switch (event.kind) {
    case "softkey":
      return onSoftkey(draft, event.slot, input);
    case "jogRotate":
      return onJogRotate(draft, event.delta);
    case "jogPress":
      return onJogPress(draft);
    case "close":
      return closeInterface(draft);
    case "cuffOff":
      return onCuffOff(draft, input);
    case "failNow":
      return onFailNow(draft, input, event.failure);
    case "timer":
      return onTimer(draft, input, event.name);
  }
}

/**
 * The next automatic measurement starts when the countdown is at 00:00 and no measurement, no
 * lockout and no edit holds it back (NB23, NB24): it starts by itself the moment the measurement
 * is idle.
 */
function startIfDue(draft: Draft, input: NibpInput): Draft {
  const { interval, countdownSec, meas } = draft.state;
  if (interval !== "counting" || countdownSec !== 0 || meas !== "idle") {
    return draft;
  }
  return startMeasurement(beginRunning(draft, input.nowMs), input, "auto");
}

/**
 * One step of the region `nibp` (13-statechart, NB01 to NB32): a pure function of the state, the
 * event and what the machine knows (the clock, the mode, the setup, the cuff, the patient and the
 * armed failure). The machine applies the new state and the effects.
 *
 * @param state - The state before the event.
 * @param event - The event.
 * @param input - What the step looks at.
 * @returns The new state, the failure that stays armed and the effects, in order.
 */
export function stepNibp(state: NibpState, event: NibpEvent, input: NibpInput): NibpStep {
  const handled = handle(draftOf(state, input.armed), event, input);
  return startIfDue(handled, input);
}
