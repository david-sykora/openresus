import { closeAndReraise, closeEcg12, closeForPacer } from "./ecg12-close.js";
import {
  cancelDestination,
  confirmDestination,
  pressSend,
  rotateDestination,
} from "./ecg12-destination.js";
import { backInEdit, confirmDialog, pressDialog, rotateDialog } from "./ecg12-dialog.js";
import { finishAnalysis, printRecord, showNotice } from "./ecg12-measured.js";
import { isDestinationDialog, isDialog, isPreview } from "./ecg12-model.js";
import {
  continuePreview,
  previewReady,
  pressEcg12,
  startMeasurement,
  stepGain,
  toggleFilter,
  unchanged,
} from "./ecg12-preview.js";

import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { Ecg12State } from "./ecg12-model.js";
import type { Ecg12Event, Ecg12Input, Ecg12SoftkeyEvent, Ecg12Step } from "./ecg12-step-types.js";

/** What a softkey does in a state. */
type Softkey = (state: Ecg12State, input: Ecg12Input) => Ecg12Step;

/** DG03: `Ampl+`. */
function gainUp(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  return stepGain(state, 1, input);
}

/** DG04: `Ampl-`. */
function gainDown(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  return stepGain(state, -1, input);
}

/** DG08, DG09: `Start` is greyed and has no effect while `Preview...` shows (C3-L12-016). */
function start(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  return state.phase === "preview.ready" ? startMeasurement(state, input) : unchanged(state);
}

/** DG03..DG10: the softkeys of the preview, `Ampl+` 1, `Ampl-` 2, `Filter` 5, `Start` 6, `Cancel` 7; the others are empty (C3-L12-016). */
const PREVIEW_SOFTKEYS: ReadonlyMap<SoftkeySlot, Softkey> = new Map<SoftkeySlot, Softkey>([
  [1, gainUp],
  [2, gainDown],
  [5, toggleFilter],
  [6, start],
  [7, closeEcg12],
]);

/** DG18..DG21: the softkeys of the measured state, `Config.` 1, `Cont.` 3, `Send` 4, `Print` 5, `22-lead` 6, `Cancel` 7 (C3-L12-035). */
const MEASURED_SOFTKEYS: ReadonlyMap<SoftkeySlot, Softkey> = new Map<SoftkeySlot, Softkey>([
  [1, showNotice],
  [3, continuePreview],
  [4, pressSend],
  [5, printRecord],
  [6, showNotice],
  [7, closeEcg12],
]);

/** DG31, DG32: `OK` (softkey 6) confirms, `Cancel` (softkey 5) closes the destination dialog. */
function onDestinationSoftkey(
  state: Ecg12State,
  event: Ecg12SoftkeyEvent,
  input: Ecg12Input,
): Ecg12Step {
  if (event.slot === 6) {
    return confirmDestination(state, input);
  }
  return event.slot === 5 ? cancelDestination(state) : unchanged(state);
}

/** The softkeys by the state; the dialog has `OK` 6 only and the analysis none (C3-L12-016, C3-L12-027, C3-L12-031, C3-L12-035). */
function onSoftkey(state: Ecg12State, event: Ecg12SoftkeyEvent, input: Ecg12Input): Ecg12Step {
  if (state.phase === "closed") {
    return event.slot === 5 ? pressEcg12(state, input) : unchanged(state);
  }
  if (isPreview(state.phase)) {
    return (PREVIEW_SOFTKEYS.get(event.slot) ?? unchanged)(state, input);
  }
  if (isDialog(state.phase)) {
    return event.slot === 6 ? confirmDialog(state) : unchanged(state);
  }
  if (isDestinationDialog(state.phase)) {
    return onDestinationSoftkey(state, event, input);
  }
  return state.phase === "measured"
    ? (MEASURED_SOFTKEYS.get(event.slot) ?? unchanged)(state, input)
    : unchanged(state);
}

/** DG30, DG31: in the destination dialog a rotation moves the highlight and a press confirms. */
function onDestinationJog(state: Ecg12State, event: Ecg12Event, input: Ecg12Input): Ecg12Step {
  if (event.kind === "jogRotate") {
    return rotateDestination(state, event.delta, input);
  }
  return event.kind === "jogPress" ? confirmDestination(state, input) : unchanged(state);
}

/** DG24: the jog dial has no effect outside the dialogs; in them it operates the dialog (DG11..DG14, DG30, DG31). */
function onJog(state: Ecg12State, event: Ecg12Event, input: Ecg12Input): Ecg12Step {
  if (isDestinationDialog(state.phase)) {
    return onDestinationJog(state, event, input);
  }
  if (!isDialog(state.phase)) {
    return unchanged(state);
  }
  if (event.kind === "jogRotate") {
    return rotateDialog(state, event.delta);
  }
  return pressDialog(state);
}

/** DG15, DG22: Back ends an edit, everywhere else it closes the 12-lead ECG. */
function onBack(state: Ecg12State): Ecg12Step {
  if (isDestinationDialog(state.phase)) {
    return cancelDestination(state);
  }
  return state.phase === "patientData.edit" ? backInEdit(state) : closeEcg12(state);
}

/** DG07, DG17: the timers. */
function onTimer(
  state: Ecg12State,
  name: "ecg12Ready" | "ecg12Analysis",
  input: Ecg12Input,
): Ecg12Step {
  return name === "ecg12Ready" ? previewReady(state) : finishAnalysis(state, input);
}

/**
 * One step of the region `ecg12` (10 "Transitions", 13-statechart DG01..DG27): a pure function of
 * the state, the event and what the step looks at. The pacer refusal, the notice, the window that
 * `Start` saves, the record and the request to open the view are effects the machine carries out.
 *
 * @param state - The state before the event.
 * @param event - The event.
 * @param input - The clock time, `pacerActive` and the source of the record id.
 * @returns The new state and the effects, in order.
 */
export function stepEcg12(state: Ecg12State, event: Ecg12Event, input: Ecg12Input): Ecg12Step {
  switch (event.kind) {
    case "softkey":
      return onSoftkey(state, event, input);
    case "jogRotate":
    case "jogPress":
      return onJog(state, event, input);
    case "back":
      return onBack(state);
    case "close":
      return closeEcg12(state);
    case "modeKey":
      return closeAndReraise(state);
    case "pacerStart":
      return closeForPacer(state);
    case "timer":
      return onTimer(state, event.name, input);
  }
}
