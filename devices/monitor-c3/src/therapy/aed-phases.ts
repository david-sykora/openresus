import { changeAed } from "./aed-draft.js";
import { energyUnlocked } from "./aed-electrodes.js";
import { restartCpr } from "./clocks.js";
import { emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import {
  AED_NOTE_MS,
  AUTO_WARNING_MS,
  VOICE_PRESS_ANALYSE_DELAY_MS,
  VOICE_RESULT_DELAY_MS,
} from "./therapy-times.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/** The states that last 4.6 s and lead to `aed.cpr` (AE26). */
export type AedNote = "shockPerformed" | "noShock" | "shockAborted";

/**
 * `aed.connect`: the electrodes are not usable (AE03, AE08 to AE10, C3-AED-026, C3-AED-028). The
 * instruction, the energy box and the impedance class follow the cable and the pads; no voice, no
 * tone.
 *
 * @param draft - The draft in AED mode.
 * @returns The draft in `aed.connect`.
 */
export function toConnect(draft: Draft): Draft {
  return emit(changeAed(draft, { phase: "connect" }), stopTherapyTimer("note"));
}

/**
 * `aed.pressAnalyse`: `Press Analyse`, spoken once 0.5 s after the entry (AE01, AE05, AE31,
 * C3-AED-006, OQ-642).
 *
 * @param draft - The draft in AED mode.
 * @returns The draft in `aed.pressAnalyse`.
 */
function toPressAnalyse(draft: Draft): Draft {
  return emit(changeAed(draft, { phase: "pressAnalyse" }), {
    kind: "voice",
    id: "voice-press-analyse",
    delayMs: VOICE_PRESS_ANALYSE_DELAY_MS,
  });
}

/**
 * `aed.autoWarning` (AE02, AE06, AE32, C3-AED-059): the energy selection ends, the metronome
 * pauses, the prompt is spoken at once and the analysis starts after 3 s.
 *
 * @param draft - The draft in AED mode.
 * @returns The draft in `aed.autoWarning`.
 */
function toAutoWarning(draft: Draft): Draft {
  return emit(
    changeAed(draft, { phase: "autoWarning", energySelecting: false, startedBy: "autostart" }),
    { kind: "raise", event: "metronome.pause" },
    { kind: "voice", id: "voice-do-not-touch-analysing", delayMs: 0 },
    startTherapyTimer("autoWarning", AUTO_WARNING_MS),
  );
}

/**
 * Where AED mode waits for the user once the electrodes are usable: `Press Analyse`, or with
 * Autostart the warning (AE01, AE02, AE05, AE06, C3-AED-059).
 *
 * @param draft - The draft in AED mode.
 * @param input - What the step looks at.
 * @returns The draft in the state.
 */
export function toReady(draft: Draft, input: TherapyInput): Draft {
  return input.setup.defib.aedAnalysisAutostart ? toAutoWarning(draft) : toPressAnalyse(draft);
}

/**
 * `aed.cpr`: `Perform CPR`; the voice follows unless `Cancel` ended an analysis (AE26, AE29,
 * C3-AED-056, C3-AED-078).
 *
 * @param draft - The draft in AED mode.
 * @param spoken - "Perform CPR." is spoken with the text.
 * @returns The draft in `aed.cpr`.
 */
export function toCpr(draft: Draft, spoken: boolean): Draft {
  const entered = changeAed(draft, { phase: "cpr" });
  return spoken ? emit(entered, { kind: "voice", id: "voice-perform-cpr", delayMs: 0 }) : entered;
}

/** The voice of a note, 0.5 s after its event; the aborted shock has none (C3-AED-050, C3-AED-052, C3-AED-055). */
function noteVoice(note: AedNote): readonly TherapyEffect[] {
  switch (note) {
    case "shockPerformed":
      return [{ kind: "voice", id: "voice-shock-performed", delayMs: VOICE_RESULT_DELAY_MS }];
    case "noShock":
      return [{ kind: "voice", id: "voice-shock-not-recommended", delayMs: VOICE_RESULT_DELAY_MS }];
    case "shockAborted":
      return [];
  }
}

/**
 * One of the three notes after a shock, a negative result or an aborted shock (AE25, AE18, AE27,
 * AE28): the CPR timer restarts, the metronome resumes, the energy selection is active again with
 * unlocked energy and `Perform CPR` follows after 4.6 s (C3-AED-050 to C3-AED-055).
 *
 * @param draft - The draft in AED mode.
 * @param input - What the step looks at.
 * @param note - The note.
 * @returns The draft in the note.
 */
export function toNote(draft: Draft, input: TherapyInput, note: AedNote): Draft {
  const entered = changeAed(draft, {
    phase: note,
    energySelecting: energyUnlocked(input),
    t0Ms: undefined,
    blocks: [],
  });
  return emit(
    restartCpr(entered),
    { kind: "raise", event: "metronome.resume" },
    startTherapyTimer("note", AED_NOTE_MS),
    ...noteVoice(note),
  );
}
