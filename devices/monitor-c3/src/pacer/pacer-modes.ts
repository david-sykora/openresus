import { change, emit } from "./pacer-draft.js";
import { modeText } from "./pacer-log.js";
import { frequencyAfterOverdrive, overdriveFrequency } from "./pacer-values.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";
import type { PacerMode } from "./pacer-model.js";

/** The mode is set: the selection closes, OVERDRIVE ends with the frequency of FIX and DEMAND (C3-PAC-084), the mode is logged (C3-PAC-035). */
function setMode(draft: Draft, mode: PacerMode, frequency: number): Draft {
  return emit(change(draft, { mode, frequency, panel: "basic", selectStampMs: undefined }), {
    kind: "log",
    text: modeText(mode),
  });
}

/** The frequency kept when a mode other than OVERDRIVE is chosen. */
function frequencyLeaving(draft: Draft): number {
  const { mode, frequency } = draft.state;
  return mode === "overdrive" ? frequencyAfterOverdrive(frequency) : frequency;
}

/**
 * `FIX` in the mode selection (PA17, C3-PAC-030): pulses at the set frequency whatever the
 * patient's rhythm. The mode already set has no effect (its label is greyed).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function chooseFix(draft: Draft): Draft {
  return draft.state.mode === "fix" ? draft : setMode(draft, "fix", frequencyLeaving(draft));
}

/**
 * `DEMAND` in the mode selection (PA18, PA19, C3-PAC-031, C3-PAC-085): from OVERDRIVE it ends the
 * function; from FIX it needs a valid lead II, otherwise `Switch pacer to FIX mode?` opens as
 * information and the mode stays FIX. The mode already set has no effect.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function chooseDemand(draft: Draft, input: PacerInput): Draft {
  const { mode } = draft.state;
  if (mode === "demand") {
    return draft;
  }
  if (mode === "fix" && !input.leadIiValid) {
    return change(draft, {
      panel: "basic",
      selectStampMs: undefined,
      prompt: { kind: "fixInfo" },
    });
  }
  return setMode(draft, "demand", frequencyLeaving(draft));
}

/**
 * `OVR` in the mode selection (PA20, C3-PAC-033): available only in DEMAND with a valid lead II and
 * a numeric HR; the frequency is the HR minus 10 /min, rounded down to a multiple of 5.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function chooseOverdrive(draft: Draft, input: PacerInput): Draft {
  if (draft.state.mode !== "demand" || !input.leadIiValid || input.hr === undefined) {
    return draft;
  }
  return setMode(draft, "overdrive", overdriveFrequency(input.hr));
}
