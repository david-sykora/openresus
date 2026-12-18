import { jogOnSelection } from "./pacer-detents.js";
import { change } from "./pacer-draft.js";
import { isPacerActive, isPromptOpen } from "./pacer-model.js";
import { chooseDemand, chooseFix, chooseOverdrive } from "./pacer-modes.js";
import { DEFIB_TARGETS, onPromptInput, openDefibPrompt, openPrompt } from "./pacer-prompts.js";
import {
  endSelection,
  openModeSelect,
  startSelection,
  switchSelection,
} from "./pacer-selection.js";

import type { KeyName } from "../machine/keys.js";
import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";
import type { PromptInput } from "./pacer-prompts.js";

/** A key or softkey goes down. */
export interface PacerKeyEvent {
  readonly kind: "key";
  readonly key: KeyName;
}

/** One detent of the jog dial (clockwise is `+1`). */
export interface PacerJogRotateEvent {
  readonly kind: "jogRotate";
  readonly delta: 1 | -1;
}

/** The jog dial is pressed (a selection ends, PA09). */
export interface PacerJogPressEvent {
  readonly kind: "jogPress";
}

/** Home is let go after a short press (a selection ends, PA09, PA50; a prompt closes, PA52). */
export interface PacerHomeReleaseEvent {
  readonly kind: "homeRelease";
}

/** Monitor is let go after a short press (a prompt closes as `No` or `Cancel`, PA52; the region `mode` leaves pacer mode). */
export interface PacerMonitorReleaseEvent {
  readonly kind: "monitorRelease";
}

/** The input of the pacer from the front panel. */
export type PacerKeyInput =
  | PacerKeyEvent
  | PacerJogRotateEvent
  | PacerJogPressEvent
  | PacerHomeReleaseEvent
  | PacerMonitorReleaseEvent;

/** What a softkey does in a panel state. */
type Softkey = (draft: Draft, input: PacerInput) => Draft;

/** The therapy states in which a field can be selected: inactive, running and circuit open (PA04, PA05). */
function canSelect(draft: Draft): boolean {
  const { therapy } = draft.state;
  return therapy === "inactive" || therapy === "running" || therapy === "circuitOpen";
}

/** `Intens.` (PA04, C3-PAC-019). */
const selectIntensity: Softkey = (draft, input) =>
  canSelect(draft) ? startSelection(draft, "editIntensity", input) : draft;

/** `Freq.` (PA05, C3-PAC-025). */
const selectFrequency: Softkey = (draft, input) =>
  canSelect(draft) ? startSelection(draft, "editFrequency", input) : draft;

/** Softkey 4 of the basic panel: `Mode` (PA16), or `Continue pacing` while the pacer is stopped (PA24). */
const modeOrContinue: Softkey = (draft, input) => {
  const { therapy } = draft.state;
  if (therapy === "paused" || therapy === "ecgPaused") {
    return openPrompt(draft, { kind: "continue" });
  }
  return canSelect(draft) ? openModeSelect(draft, input) : draft;
};

/** `Pause` (PA21): only while the pulses run or the circuit is open. */
const pause: Softkey = (draft) => {
  const { therapy } = draft.state;
  return therapy === "running" || therapy === "circuitOpen"
    ? openPrompt(draft, { kind: "pause" })
    : draft;
};

/** `Off` (PA26): while the pacer is active. */
const off: Softkey = (draft) =>
  draft.state.therapy === "inactive" ? draft : openPrompt(draft, { kind: "off" });

/** The basic panel: `Intens.` 3, `Mode` or `Continue pacing` 4, `Freq.` 5, `Pause` 6, `Off` 7 (C3-PAC-016, C3-PAC-017). */
const BASIC_SOFTKEYS: ReadonlyMap<KeyName, Softkey> = new Map<KeyName, Softkey>([
  ["soft3", selectIntensity],
  ["soft4", modeOrContinue],
  ["soft5", selectFrequency],
  ["soft6", pause],
  ["soft7", off],
]);

/** `OK` and Back end a selection or close the mode selection (PA09, PA50, C3-PAC-023, C3-PAC-074). */
const endIt: Softkey = (draft) => endSelection(draft);

/** The intensity selection: the softkey of the other field switches, `Mode` opens the mode selection (PA16, PA53, C3-PAC-028). */
const INTENSITY_SOFTKEYS: ReadonlyMap<KeyName, Softkey> = new Map<KeyName, Softkey>([
  ["soft4", openModeSelect],
  ["soft5", (draft, input): Draft => switchSelection(draft, "editFrequency", input)],
  ["soft7", endIt],
  ["back", endIt],
]);

/** The frequency selection. */
const FREQUENCY_SOFTKEYS: ReadonlyMap<KeyName, Softkey> = new Map<KeyName, Softkey>([
  ["soft3", (draft, input): Draft => switchSelection(draft, "editIntensity", input)],
  ["soft4", openModeSelect],
  ["soft7", endIt],
  ["back", endIt],
]);

/** The mode selection: `FIX` 3, `DEMAND` 4, `OVR` 5 (PA17 to PA20, C3-PAC-029). */
const MODE_SOFTKEYS: ReadonlyMap<KeyName, Softkey> = new Map<KeyName, Softkey>([
  ["soft3", chooseFix],
  ["soft4", chooseDemand],
  ["soft5", chooseOverdrive],
  ["back", endIt],
]);

/** The placement picture: `OK` shows the basic panel (PA03); everything else has no effect (C3-PAC-003). */
const PLACEMENT_SOFTKEYS: ReadonlyMap<KeyName, Softkey> = new Map<KeyName, Softkey>([
  ["soft4", (draft): Draft => change(draft, { panel: "basic" })],
]);

const NO_SOFTKEYS: ReadonlyMap<KeyName, Softkey> = new Map<KeyName, Softkey>();

/** The keys of a panel state that is not a prompt. */
function keysOfPanel(draft: Draft): ReadonlyMap<KeyName, Softkey> {
  switch (draft.state.panel) {
    case "placement":
      return PLACEMENT_SOFTKEYS;
    case "basic":
      return BASIC_SOFTKEYS;
    case "editIntensity":
      return INTENSITY_SOFTKEYS;
    case "editFrequency":
      return FREQUENCY_SOFTKEYS;
    case "modeSelect":
      return MODE_SOFTKEYS;
    case "hidden":
      return NO_SOFTKEYS;
  }
}

/** What an open prompt makes of an input. */
function promptInputOf(event: PacerKeyInput): PromptInput {
  switch (event.kind) {
    case "key":
      return event.key;
    case "homeRelease":
    case "monitorRelease":
      return event.kind;
    case "jogRotate":
    case "jogPress":
      return "jog";
  }
}

/** The jog dial with no prompt: a selected field owns it; the placement picture, the mode selection and the basic panel leave it to the screen (C3-PAC-093). */
function onJog(draft: Draft, delta: 1 | -1 | undefined, input: PacerInput): Draft {
  const { panel } = draft.state;
  return panel === "editIntensity" || panel === "editFrequency"
    ? jogOnSelection(draft, delta, input)
    : draft;
}

/** A key goes down with no prompt open: a defibrillation key with the pacer active asks `Switch off pacer?` first (PA36, C3-PAC-068), the others act by the panel state. */
function onKey(draft: Draft, key: KeyName, input: PacerInput): Draft {
  const target = DEFIB_TARGETS.get(key);
  if (target !== undefined && isPacerActive(draft.state)) {
    return openDefibPrompt(draft, target);
  }
  const action = keysOfPanel(draft).get(key);
  return action === undefined ? draft : action(draft, input);
}

/**
 * A key, softkey or the jog dial goes down, or Home is let go (13-statechart region `pacer`, PA03
 * to PA09, PA16 to PA26, PA36, PA50 to PA53): the prompt that is open takes the input first.
 *
 * @param draft - The draft.
 * @param event - The input.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onPanelInput(draft: Draft, event: PacerKeyInput, input: PacerInput): Draft {
  if (isPromptOpen(draft.state)) {
    return onPromptInput(draft, promptInputOf(event), input);
  }
  switch (event.kind) {
    case "jogRotate":
      return onJog(draft, event.delta, input);
    case "jogPress":
      return onJog(draft, undefined, input);
    case "homeRelease":
      return endSelection(draft);
    case "monitorRelease":
      return draft;
    case "key":
      return onKey(draft, event.key, input);
  }
}
