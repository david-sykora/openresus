import { change } from "./pacer-draft.js";
import { endSelection } from "./pacer-selection.js";
import { RESET_VALUES } from "./pacer-values.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";

/**
 * The pulses start, or start again after a resume, a FIX answer, a return of lead II or of the
 * pads: the first pulse follows the first-pulse rule from now (PA10, PA25, PA31, PA32, PA43,
 * C3-PAC-037). With the pads off the patient the state is the circuit open (PA10, PA25, PA31,
 * PA32).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function beginPulses(draft: Draft, input: PacerInput): Draft {
  return change(draft, {
    therapy: input.padsOn ? "running" : "circuitOpen",
    startedAtMs: input.nowMs,
    lastSensedAtMs: undefined,
    firstPending: true,
    stoppedAtMs: undefined,
  });
}

/**
 * The pulses stop at once and `Switch pacer to FIX mode?` opens: an open selection or mode
 * selection and any other pacer prompt end (PA11, PA30, PA35, C3-PAC-055).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function openFixPrompt(draft: Draft, input: PacerInput): Draft {
  const ended = endSelection(draft);
  return change(ended, {
    therapy: "ecgPrompt",
    prompt: undefined,
    stoppedAtMs: ended.state.stoppedAtMs ?? input.nowMs,
  });
}

/**
 * The reset of `Off`, of a confirmed defibrillation switch and of the automatic switch-off:
 * DEMAND, 0 mA, 70 /min, the pacer inactive, no prompt and no selection (C3-PAC-002, C3-PAC-053,
 * PA27, PA37, PA44). The panel stays as it is, except that a selection ends. The delivered pulses
 * stay for the drawing.
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function resetPacer(draft: Draft): Draft {
  const { panel } = draft.state;
  const selecting =
    panel === "editIntensity" || panel === "editFrequency" || panel === "modeSelect";
  return change(draft, {
    mode: RESET_VALUES.mode,
    intensityMa: RESET_VALUES.currentMa,
    frequency: RESET_VALUES.rateBpm,
    therapy: "inactive",
    prompt: undefined,
    panel: selecting ? "basic" : panel,
    selectionStart: undefined,
    selectStampMs: undefined,
    startedAtMs: undefined,
    lastSensedAtMs: undefined,
    firstPending: false,
    stoppedAtMs: undefined,
    lozengeUntilMs: undefined,
    extraFlashAtMs: undefined,
  });
}

/**
 * An extra `STIM` flash without a pulse follows an intensity step after which the pacer runs and
 * a resume with `Continue pacing?` `Yes` (C3-PAC-043, OQ-728).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function withExtraFlash(draft: Draft, input: PacerInput): Draft {
  return draft.state.therapy === "running" ? change(draft, { extraFlashAtMs: input.nowMs }) : draft;
}
