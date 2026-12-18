import { change, emit } from "./pacer-draft.js";
import { isPacerActive } from "./pacer-model.js";
import { overlayOf } from "./pacer-overlay.js";
import { deliverDuePulse } from "./pacer-pulses.js";
import { nextReport } from "./pacer-report.js";
import { FIX_PROMPT_MS, PACER_NOTE_MS, PACER_PROMPT_MS, PACER_SELECT_MS } from "./pacer-times.js";
import { pulseDueMs } from "./pacer-timing.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerEffect, PacerInput, PacerTimerName } from "./pacer-effects.js";
import type { PacerState } from "./pacer-model.js";

/** A timer follows a condition of the state: it starts when the condition begins and stops when it ends. */
function timer(name: PacerTimerName, delayMs: number | undefined): PacerEffect {
  return { kind: "timer", name, delayMs };
}

/**
 * The timer of the next pulse follows the due time (PA10, PA13, PA14, PA25, PA31, PA32, PA43): it
 * restarts whenever the due time changes, and again after it fired. It runs whole milliseconds,
 * rounded up, so that it never fires before the pulse is due.
 */
function pulseTimer(
  before: PacerState,
  after: PacerState,
  input: PacerInput,
  fired: PacerTimerName | undefined,
): readonly PacerEffect[] {
  const dueAfter = pulseDueMs(after);
  const dueBefore = fired === "pacerPulse" ? undefined : pulseDueMs(before);
  if (dueAfter === dueBefore) {
    return [];
  }
  return [
    timer(
      "pacerPulse",
      dueAfter === undefined ? undefined : Math.max(0, Math.ceil(dueAfter - input.nowMs)),
    ),
  ];
}

/** The 10 s of a selection start with its first input and again with every input (PA04 to PA09, PA16, PA50). */
function selectTimer(before: PacerState, after: PacerState): readonly PacerEffect[] {
  if (after.selectStampMs === before.selectStampMs) {
    return [];
  }
  return [timer("pacerSelect", after.selectStampMs === undefined ? undefined : PACER_SELECT_MS)];
}

/** The 10 s of a prompt start when it opens and stop when it closes (PA19, PA21, PA24, PA26, PA36, PA23, PA38). */
function promptTimer(before: PacerState, after: PacerState): readonly PacerEffect[] {
  if (after.prompt === before.prompt) {
    return [];
  }
  return [timer("pacerPrompt", after.prompt === undefined ? undefined : PACER_PROMPT_MS)];
}

/** The 10 s of the FIX prompt after a loss of the ECG (PA11, PA30, PA35, PA33). */
function fixPromptTimer(before: PacerState, after: PacerState): readonly PacerEffect[] {
  const opened = before.therapy !== "ecgPrompt" && after.therapy === "ecgPrompt";
  const closed = before.therapy === "ecgPrompt" && after.therapy !== "ecgPrompt";
  if (opened) {
    return [timer("fixPrompt", FIX_PROMPT_MS)];
  }
  return closed ? [timer("fixPrompt", undefined)] : [];
}

/** The 3 s of `Pacer off` (PA27, PA44, PA56). */
function noteTimer(before: PacerState, after: PacerState): readonly PacerEffect[] {
  if (after.note === before.note) {
    return [];
  }
  return [timer("pacerNote", after.note ? PACER_NOTE_MS : undefined)];
}

/** The pacer became active or inactive (PA06, PA15): the ECG region prefers lead II while it is active (EC26). */
function activityEvents(before: PacerState, after: PacerState): readonly PacerEffect[] {
  const wasActive = isPacerActive(before);
  const isActive = isPacerActive(after);
  if (wasActive === isActive) {
    return [];
  }
  return [{ kind: "raise", event: isActive ? "pacer.start" : "pacer.stop" }];
}

/** The overlay of the waveform engine follows the pulses, the intensity and the frequency (C3-PAC-038). */
function withOverlay(before: PacerState, draft: Draft): Draft {
  const { state } = draft;
  const unchanged =
    state.pulses === before.pulses &&
    state.intensityMa === before.intensityMa &&
    state.frequency === before.frequency;
  return unchanged
    ? draft
    : change(draft, { overlay: overlayOf(state.pulses, state.intensityMa, state.frequency) });
}

/** `pacingChanged` follows the reported values (C3-PAC-096). */
function withReport(draft: Draft): Draft {
  const decision = nextReport(draft.state);
  const reported =
    decision.reported === draft.state.reported
      ? draft
      : change(draft, { reported: decision.reported });
  return decision.send === undefined
    ? reported
    : emit(reported, { kind: "send", report: decision.send });
}

/**
 * Settles a step: the pulse that is due is delivered, the timers follow the state, the ECG
 * region hears when the pacer became active or inactive, the overlay of the waveform engine is
 * renewed and `pacingChanged` is reported when a reported value changed (PA06 to PA55). The rows
 * only change the state; this is where their timers and reports come from.
 *
 * @param before - The state before the event.
 * @param draft - The draft the event produced.
 * @param input - What the step looks at.
 * @param fired - The timer that fired, whose own timer is not running any more.
 * @returns The settled draft.
 */
export function settle(
  before: PacerState,
  draft: Draft,
  input: PacerInput,
  fired: PacerTimerName | undefined,
): Draft {
  const delivered = deliverDuePulse(draft, input);
  const { state } = delivered;
  const effects = [
    ...pulseTimer(before, state, input, fired),
    ...selectTimer(before, state),
    ...promptTimer(before, state),
    ...fixPromptTimer(before, state),
    ...noteTimer(before, state),
    ...activityEvents(before, state),
  ];
  return withReport(withOverlay(before, emit(delivered, ...effects)));
}
