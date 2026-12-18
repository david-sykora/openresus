import { change } from "./pacer-draft.js";
import { openFixPrompt, beginPulses, withExtraFlash } from "./pacer-running.js";
import { endSelection } from "./pacer-selection.js";
import { steppedFrequency, steppedIntensity } from "./pacer-values.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";

/**
 * The intensity rises from 0 mA: pacing begins at once with the pads plugged in; in DEMAND and
 * OVERDRIVE without a valid lead II the pacer becomes active without pulses and `Switch pacer to
 * FIX mode?` opens (PA10, PA11, C3-PAC-022, C3-PAC-062). The selection ends with the prompt.
 */
function startPacing(draft: Draft, input: PacerInput): Draft {
  if (draft.state.mode !== "fix" && !input.leadIiValid) {
    return openFixPrompt(draft, input);
  }
  return withExtraFlash(beginPulses(draft, input), input);
}

/**
 * One detent with the intensity field selected (PA06, PA07, PA12, C3-PAC-020, C3-PAC-021,
 * C3-PAC-024): the new value applies at once; from 0 mA the pacer starts, down to 0 mA it becomes
 * inactive; the 10 s start again with every detent. Without the pads plugged in the intensity
 * stays 0 (C3-PAC-064).
 *
 * @param draft - The draft.
 * @param delta - The detent: `1` clockwise.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function intensityDetent(draft: Draft, delta: 1 | -1, input: PacerInput): Draft {
  const touched = change(draft, { selectStampMs: input.nowMs });
  const current = touched.state.intensityMa;
  if (delta === 1 && current === 0 && !input.cableConnected) {
    return touched;
  }
  const next = steppedIntensity(current, delta);
  if (next === current) {
    return touched;
  }
  const moved = change(touched, { intensityMa: next });
  if (current === 0) {
    return startPacing(moved, input);
  }
  if (next === 0) {
    return change(moved, {
      therapy: "inactive",
      stoppedAtMs: undefined,
      extraFlashAtMs: undefined,
    });
  }
  return withExtraFlash(moved, input);
}

/**
 * One detent with the frequency field selected (PA08, C3-PAC-026, C3-PAC-027): the new value
 * applies at once and the next pulse is due one new escape interval after the last pulse or
 * sensed QRS; at the limits nothing changes.
 *
 * @param draft - The draft.
 * @param delta - The detent: `1` clockwise.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function frequencyDetent(draft: Draft, delta: 1 | -1, input: PacerInput): Draft {
  const touched = change(draft, { selectStampMs: input.nowMs });
  const { frequency, mode } = touched.state;
  return change(touched, { frequency: steppedFrequency(frequency, delta, mode) });
}

/**
 * The jog dial rotates with a value selected, or the jog press ends the selection (PA06 to PA09).
 *
 * @param draft - The draft.
 * @param delta - The detent; `undefined` for the press.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function jogOnSelection(draft: Draft, delta: 1 | -1 | undefined, input: PacerInput): Draft {
  if (delta === undefined) {
    return endSelection(draft);
  }
  return draft.state.panel === "editIntensity"
    ? intensityDetent(draft, delta, input)
    : frequencyDetent(draft, delta, input);
}
