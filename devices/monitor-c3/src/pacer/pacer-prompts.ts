import { change, emit } from "./pacer-draft.js";
import { OFF_TEXT, modeText, pauseText } from "./pacer-log.js";
import { beginPulses, openFixPrompt, resetPacer, withExtraFlash } from "./pacer-running.js";
import { endSelection } from "./pacer-selection.js";
import { frequencyAfterOverdrive } from "./pacer-values.js";

import type { KeyName } from "../machine/keys.js";
import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";
import type { DefibTarget, PacerPrompt } from "./pacer-model.js";

/** The keys that ask for a defibrillation mode, with the target they name (PA36, PA39). */
export const DEFIB_TARGETS: ReadonlyMap<KeyName, DefibTarget> = new Map<KeyName, DefibTarget>([
  ["aed", "aed"],
  ["analyse", "analyse"],
  ["manual", "manual"],
  ["charge", "charge"],
]);

/**
 * The keys that close a prompt and then act (PA52), at their press: the Pacer key and the keys of
 * the defibrillation modes. On/Off closes it too, but the power area handles the key itself. Monitor
 * and Home are short presses and close it at their release (C3-CTL-054).
 */
const REACTING_KEYS: ReadonlySet<KeyName> = new Set<KeyName>([
  "pacer",
  "aed",
  "analyse",
  "manual",
  "charge",
]);

/** The keys that close a prompt and do nothing more (PA52). */
const CLOSING_KEYS: ReadonlySet<KeyName> = new Set<KeyName>(["on", "shock", "back"]);

/**
 * A prompt opens over the basic panel (PA21, PA24, PA26, PA19); an open selection ends first.
 *
 * @param draft - The draft.
 * @param prompt - The prompt.
 * @returns The draft.
 */
export function openPrompt(draft: Draft, prompt: PacerPrompt): Draft {
  return change(endSelection(draft), { prompt });
}

/**
 * A defibrillation key with the pacer active: `Switch off pacer?` with `OK` and `Cancel` opens, in
 * the instruction line in pacer mode or the message line in monitoring mode (PA36, C3-PAC-068,
 * C3-PAC-090). Pacing continues.
 *
 * @param draft - The draft.
 * @param target - The key.
 * @returns The draft.
 */
export function openDefibPrompt(draft: Draft, target: DefibTarget): Draft {
  return openPrompt(draft, { kind: "defib", target });
}

/** The prompt closes as `No` or `Cancel`; the FIX prompt after a loss of the ECG leaves the pacer stopped (PA23, PA33, PA38, PA51). */
function closeAsNo(draft: Draft): Draft {
  return draft.state.therapy === "ecgPrompt"
    ? change(draft, { therapy: "ecgPaused" })
    : change(draft, { prompt: undefined });
}

/** PA22: `Pause pacing?` `Yes` stops the pulses completely. */
function pause(draft: Draft, input: PacerInput): Draft {
  return change(draft, {
    prompt: undefined,
    therapy: "paused",
    stoppedAtMs: draft.state.stoppedAtMs ?? input.nowMs,
  });
}

/** PA25, PA35: `Continue pacing?` `Yes` resumes with the kept values, or asks for FIX again without lead II (C3-PAC-051, C3-PAC-060). */
function resume(draft: Draft, input: PacerInput): Draft {
  const { mode, stoppedAtMs } = draft.state;
  const closed = change(draft, { prompt: undefined });
  if (mode !== "fix" && !input.leadIiValid) {
    return openFixPrompt(closed, input);
  }
  const logged = emit(closed, {
    kind: "log",
    text: pauseText(input.nowMs - (stoppedAtMs ?? input.nowMs)),
  });
  return withExtraFlash(beginPulses(logged, input), input);
}

/**
 * `Switch off pacer?` `Yes` and the automatic switch-off with the pads unplugged from the device
 * reset the pacer; `Pacer off` stands for 3 s and is logged (PA27, PA44, C3-PAC-053, C3-PAC-065,
 * C3-PAC-086).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function switchOff(draft: Draft): Draft {
  return emit(change(resetPacer(draft), { note: true }), { kind: "log", text: OFF_TEXT });
}

/** PA37: `Switch off pacer?` `OK` resets the pacer without the note, logs `Pacer off` and the key's mode entry follows (C3-PAC-068, C3-PAC-101). */
function confirmDefib(draft: Draft, target: DefibTarget): Draft {
  return emit(
    resetPacer(draft),
    { kind: "log", text: OFF_TEXT },
    { kind: "defibConfirmed", target },
  );
}

/** PA31: `Yes` to the FIX prompt continues in FIX with the same intensity and frequency (C3-PAC-056). */
function continueInFix(draft: Draft, input: PacerInput): Draft {
  const { frequency, mode } = draft.state;
  const fixed = change(draft, {
    mode: "fix",
    frequency: mode === "overdrive" ? frequencyAfterOverdrive(frequency) : frequency,
  });
  return emit(beginPulses(fixed, input), { kind: "log", text: modeText("fix") });
}

/** The answer of a softkey: `Yes` and `No` at softkeys 3 and 5, `OK` and `Cancel` at softkeys 4 and 7 (C3-PAC-014, OQ-730). */
type Answer = "yes" | "no" | "ok" | "cancel";

function answerOf(key: KeyName, prompt: PacerPrompt | undefined): Answer | undefined {
  if (prompt?.kind === "defib") {
    if (key === "soft4") {
      return "ok";
    }
    return key === "soft7" ? "cancel" : undefined;
  }
  if (key === "soft3") {
    return "yes";
  }
  return key === "soft5" ? "no" : undefined;
}

/** What `Yes` does for the prompt that is open (PA22, PA25, PA27, PA31, PA51). */
function yes(draft: Draft, input: PacerInput): Draft {
  if (draft.state.therapy === "ecgPrompt") {
    return continueInFix(draft, input);
  }
  switch (draft.state.prompt?.kind) {
    case "pause":
      return pause(draft, input);
    case "continue":
      return resume(draft, input);
    case "off":
      return switchOff(draft);
    case "fixInfo":
    case "defib":
    case undefined:
      return closeAsNo(draft);
  }
}

function answer(draft: Draft, value: Answer, input: PacerInput): Draft {
  switch (value) {
    case "yes":
      return yes(draft, input);
    case "ok":
      return draft.state.prompt?.kind === "defib"
        ? confirmDefib(draft, draft.state.prompt.target)
        : draft;
    case "no":
    case "cancel":
      return closeAsNo(draft);
  }
}

/** What reaches an open prompt: a key or softkey down, the jog dial, or the short release of Home or Monitor. */
export type PromptInput = KeyName | "jog" | "homeRelease" | "monitorRelease";

/** The inputs that close a prompt and do nothing more: the jog dial and the short releases of Home and Monitor (the region `mode` acts on the latter itself). */
const CLOSING_INPUTS: ReadonlySet<PromptInput> = new Set<PromptInput>([
  "jog",
  "homeRelease",
  "monitorRelease",
]);

function isKey(input: PromptInput): input is KeyName {
  return !CLOSING_INPUTS.has(input);
}

/**
 * An input reaches an open pacer prompt (13-statechart "Input routing" order 7, PA52,
 * C3-PAC-095): the answer softkeys answer; the Pacer key and the keys of the defibrillation modes
 * close the prompt as `No` or `Cancel` at their press and are handled again; Back, Shock, On/Off,
 * the jog dial and the short release of Home and Monitor close it and do nothing more. A key down of
 * Monitor or Home, a second defibrillation key during `Switch off pacer?` with `OK` and `Cancel`
 * and the empty softkeys have no effect, so holding Monitor or Home leaves the prompt open.
 *
 * @param draft - The draft.
 * @param input - The input.
 * @param pacerInput - What the step looks at.
 * @returns The draft.
 */
export function onPromptInput(draft: Draft, input: PromptInput, pacerInput: PacerInput): Draft {
  if (!isKey(input)) {
    return closeAsNo(draft);
  }
  const value = answerOf(input, draft.state.prompt);
  if (value !== undefined) {
    return answer(draft, value, pacerInput);
  }
  if (draft.state.prompt?.kind === "defib" && DEFIB_TARGETS.has(input)) {
    return draft;
  }
  if (REACTING_KEYS.has(input)) {
    return emit(closeAsNo(draft), { kind: "reraise" });
  }
  return CLOSING_KEYS.has(input) ? closeAsNo(draft) : draft;
}

/**
 * The 10 s of a prompt ran out: `No` or `Cancel` (PA23, PA38, PA51, C3-PAC-054).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function promptTimedOut(draft: Draft): Draft {
  return draft.state.prompt === undefined ? draft : closeAsNo(draft);
}

/**
 * The 10 s of `Switch pacer to FIX mode?` ran out: the pacer stays stopped with the instruction
 * `No ECG cable in DEMAND mode` (PA33, C3-PAC-058).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function fixPromptTimedOut(draft: Draft): Draft {
  return draft.state.therapy === "ecgPrompt" ? closeAsNo(draft) : draft;
}
