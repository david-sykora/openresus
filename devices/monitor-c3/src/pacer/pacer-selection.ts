import { change, emit } from "./pacer-draft.js";
import { frequencyText, intensityText } from "./pacer-log.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";

/** Whether a value selection is open (PA04, PA05). */
export function isValueSelection(draft: Draft): boolean {
  const { panel } = draft.state;
  return panel === "editIntensity" || panel === "editFrequency";
}

/**
 * A value selection ends: the value event is written once, when the value differs from the one at
 * the start of the selection (PA09, C3-PAC-075, OQ-740).
 *
 * @param draft - The draft.
 * @returns The draft with the line written, if any.
 */
export function logSelectionEnd(draft: Draft): Draft {
  const { panel, selectionStart, intensityMa, frequency } = draft.state;
  if (panel === "editIntensity" && selectionStart !== intensityMa) {
    return emit(draft, { kind: "log", text: intensityText(intensityMa) });
  }
  if (panel === "editFrequency" && selectionStart !== frequency) {
    return emit(draft, { kind: "log", text: frequencyText(frequency) });
  }
  return draft;
}

/**
 * Ends an open value selection or the mode selection and shows the basic panel of the state
 * (PA09, PA50). Anything else stays as it is.
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function endSelection(draft: Draft): Draft {
  const { panel } = draft.state;
  if (!isValueSelection(draft) && panel !== "modeSelect") {
    return draft;
  }
  return change(logSelectionEnd(draft), {
    panel: "basic",
    selectionStart: undefined,
    selectStampMs: undefined,
  });
}

/**
 * Opens the selection of a field: the box is filled, the jog dial belongs to the value (PA04,
 * PA05, C3-PAC-019, C3-PAC-025).
 *
 * @param draft - The draft.
 * @param field - The panel state of the field.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function startSelection(
  draft: Draft,
  field: "editIntensity" | "editFrequency",
  input: PacerInput,
): Draft {
  const value = field === "editIntensity" ? draft.state.intensityMa : draft.state.frequency;
  return change(draft, { panel: field, selectionStart: value, selectStampMs: input.nowMs });
}

/**
 * The selection of the other field replaces the open one; the left field is logged as at its end
 * and the 10 s start again (PA53, C3-PAC-028).
 *
 * @param draft - The draft.
 * @param field - The panel state of the field to select.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function switchSelection(
  draft: Draft,
  field: "editIntensity" | "editFrequency",
  input: PacerInput,
): Draft {
  return startSelection(logSelectionEnd(draft), field, input);
}

/**
 * The mode selection opens; a value selection ends first (PA16, C3-PAC-029).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function openModeSelect(draft: Draft, input: PacerInput): Draft {
  return change(endSelection(draft), { panel: "modeSelect", selectStampMs: input.nowMs });
}
