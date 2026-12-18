import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { PACER_MODES } from "../pacer/pacer-model.js";
import { BLANK_LABEL } from "./softkey-label.js";

import type { PacerMenuView, PacerMode } from "../pacer/pacer-model.js";
import type { InstructionText } from "./area-hooks.js";
import type { SoftkeyLabel } from "./softkey-label.js";

/** The texts of the instruction line and of the prompts of the pacer panel (09 "Texts", C3-MSG-019). */
type PacerInstruction =
  | "recommendedPlacement"
  | "selectIntensityFrequency"
  | "connectPacerCable"
  | "selectIntensity"
  | "selectFrequency"
  | "selectMode"
  | "pacing"
  | "pause"
  | "circuitOpen"
  | "noEcgCableDemand"
  | "pausePacing"
  | "continuePacing"
  | "switchOffPacer"
  | "switchPacerFix"
  | "pacerOff";

const INSTRUCTION_KEYS: Readonly<Record<PacerInstruction, TranslationKey>> = {
  recommendedPlacement: "device.monitorC3.msg.recommendedPlacement",
  selectIntensityFrequency: "device.monitorC3.msg.selectIntensityFrequency",
  connectPacerCable: "device.monitorC3.msg.connectPacerCable",
  selectIntensity: "device.monitorC3.msg.selectIntensity",
  selectFrequency: "device.monitorC3.msg.selectFrequency",
  selectMode: "device.monitorC3.msg.selectMode",
  pacing: "device.monitorC3.msg.pacing",
  pause: "device.monitorC3.msg.pause",
  circuitOpen: "device.monitorC3.msg.circuitOpen",
  noEcgCableDemand: "device.monitorC3.msg.noEcgCableDemand",
  pausePacing: "device.monitorC3.msg.pausePacing",
  continuePacing: "device.monitorC3.msg.continuePacing",
  switchOffPacer: "device.monitorC3.msg.switchOffPacer",
  switchPacerFix: "device.monitorC3.msg.switchPacerFix",
  pacerOff: "device.monitorC3.msg.pacerOff",
};

/** The instruction of a prompt that is open (C3-PAC-082, C3-MSG-004). */
function promptInstruction(view: PacerMenuView): PacerInstruction | undefined {
  if (view.therapy === "ecgPrompt") {
    return "switchPacerFix";
  }
  switch (view.prompt) {
    case "pause":
      return "pausePacing";
    case "continue":
      return "continuePacing";
    case "off":
    case "defib":
      return "switchOffPacer";
    case "fixInfo":
      return "switchPacerFix";
    case undefined:
      return undefined;
  }
}

/** The instruction of the basic panel of the therapy state (C3-PAC-016, C3-PAC-017, C3-PAC-050, C3-PAC-058, C3-PAC-064, C3-PAC-066). */
function basicInstruction(view: PacerMenuView): PacerInstruction {
  switch (view.therapy) {
    case "inactive":
      return view.cableConnected ? "selectIntensityFrequency" : "connectPacerCable";
    case "running":
      return "pacing";
    case "circuitOpen":
      return "circuitOpen";
    case "paused":
      return "pause";
    case "ecgPrompt":
      return "switchPacerFix";
    case "ecgPaused":
      return "noEcgCableDemand";
  }
}

/** The instruction of the panel in the order of 13-statechart "Instruction line resolution": a prompt, the note, the state. */
function instructionOf(view: PacerMenuView): PacerInstruction {
  const prompt = promptInstruction(view);
  if (prompt !== undefined) {
    return prompt;
  }
  if (view.note) {
    return "pacerOff";
  }
  switch (view.panel) {
    case "placement":
      return "recommendedPlacement";
    case "editIntensity":
      return "selectIntensity";
    case "editFrequency":
      return "selectFrequency";
    case "modeSelect":
      return "selectMode";
    case "basic":
    case "hidden":
      return basicInstruction(view);
  }
}

/**
 * The instruction line of the pacer panel (C3-MSG-019, C3-PAC-013, C3-PAC-082): one text; the
 * jog-dial symbol stands before it while a field is selected, never before a prompt or the note.
 *
 * @param view - The pacer part of the menu view.
 * @returns The text and whether the jog symbol stands before it.
 */
export function pacerInstruction(view: PacerMenuView): InstructionText {
  const instruction = instructionOf(view);
  const selecting = view.panel === "editIntensity" || view.panel === "editFrequency";
  const jogSymbol =
    selecting && instruction !== "pacerOff" && promptInstruction(view) === undefined;
  return { textKey: entryOf(INSTRUCTION_KEYS, instruction), jogSymbol };
}

interface LabelOptions {
  readonly tab?: boolean;
  readonly greyed?: boolean;
}

function label(textKey: TranslationKey, options: LabelOptions = {}): SoftkeyLabel {
  return {
    kind: "text",
    textKey,
    ...(options.tab === true ? { tab: true } : {}),
    ...(options.greyed === true ? { greyed: true } : {}),
  };
}

const INTENS = "device.monitorC3.softkey.intens";
const MODE = "device.monitorC3.softkey.mode";
const FREQ = "device.monitorC3.softkey.freq";
const PAUSE = "device.monitorC3.softkey.pause";
const OFF = "device.monitorC3.softkey.off";
const OK = "device.monitorC3.softkey.ok";

/** Softkeys 1 and 2 are empty in every pacer state (C3-PAC-014). */
function line(
  third: SoftkeyLabel,
  fourth: SoftkeyLabel,
  fifth: SoftkeyLabel,
  sixth: SoftkeyLabel,
  seventh: SoftkeyLabel,
): readonly SoftkeyLabel[] {
  return [BLANK_LABEL, BLANK_LABEL, third, fourth, fifth, sixth, seventh];
}

const TAB_INTENS = label(INTENS, { tab: true });
const TAB_FREQ = label(FREQ, { tab: true });
const MODE_LABEL = label(MODE);

/** The labels with the pacer inactive: `Intens.`, `Mode`, `Freq.` (C3-PAC-016). */
const INACTIVE_LINE = line(TAB_INTENS, MODE_LABEL, TAB_FREQ, BLANK_LABEL, BLANK_LABEL);
/** The labels with the pacer running or the circuit open: `Pause` and `Off` join (C3-PAC-017, C3-PAC-066). */
const RUNNING_LINE = line(TAB_INTENS, MODE_LABEL, TAB_FREQ, label(PAUSE), label(OFF));
/** The labels of the paused states: `Continue pacing` and `Off` (C3-PAC-050, C3-PAC-058). */
const PAUSED_LINE = line(
  BLANK_LABEL,
  label("device.monitorC3.softkey.continuePacing", { tab: true }),
  BLANK_LABEL,
  BLANK_LABEL,
  label(OFF),
);
const PLACEMENT_LINE = line(BLANK_LABEL, label(OK), BLANK_LABEL, BLANK_LABEL, BLANK_LABEL);
const INTENSITY_LINE = line(
  label(INTENS, { greyed: true }),
  MODE_LABEL,
  label(FREQ),
  BLANK_LABEL,
  label(OK),
);
const FREQUENCY_LINE = line(
  label(INTENS),
  MODE_LABEL,
  label(FREQ, { greyed: true }),
  BLANK_LABEL,
  label(OK),
);
const YES_NO_LINE = line(
  label("device.monitorC3.softkey.yes"),
  BLANK_LABEL,
  label("device.monitorC3.softkey.no"),
  BLANK_LABEL,
  BLANK_LABEL,
);
const OK_CANCEL_LINE = line(
  BLANK_LABEL,
  label(OK),
  BLANK_LABEL,
  BLANK_LABEL,
  label("device.monitorC3.softkey.cancel"),
);

/** The mode selection: the label of the current mode is greyed, `OVR` also unless OVERDRIVE can be chosen (C3-PAC-029). */
function modeSelectLine(mode: PacerMode, overdriveAllowed: boolean): readonly SoftkeyLabel[] {
  return line(
    label("device.monitorC3.softkey.fix", { greyed: mode === "fix" }),
    label("device.monitorC3.softkey.demand", { greyed: mode === "demand" }),
    label("device.monitorC3.softkey.ovr", { greyed: mode !== "demand" || !overdriveAllowed }),
    BLANK_LABEL,
    BLANK_LABEL,
  );
}

/** The six mode selections: the same list is returned for the same view, so that the screen does not redraw labels that did not change. */
const MODE_SELECT_LINES: ReadonlyMap<string, readonly SoftkeyLabel[]> = new Map(
  PACER_MODES.flatMap((mode) =>
    [true, false].map((allowed): readonly [string, readonly SoftkeyLabel[]] => [
      `${mode}:${String(allowed)}`,
      modeSelectLine(mode, allowed),
    ]),
  ),
);

/** The labels of the basic panel of the therapy state. */
function basicLine(view: PacerMenuView): readonly SoftkeyLabel[] {
  switch (view.therapy) {
    case "inactive":
      return INACTIVE_LINE;
    case "running":
    case "circuitOpen":
      return RUNNING_LINE;
    case "paused":
    case "ecgPaused":
      return PAUSED_LINE;
    case "ecgPrompt":
      return YES_NO_LINE;
  }
}

/**
 * The seven labels of the pacer panel (09 "Softkeys per state", C3-PAC-014 to C3-PAC-017,
 * C3-PAC-019, C3-PAC-025, C3-PAC-029): an open prompt shows its answers (C3-MSG-006), the picture
 * of the placement `OK`, a selection the three fields with the selected one greyed, the mode
 * selection `FIX`, `DEMAND` and `OVR`, otherwise the basic panel of the therapy state.
 *
 * @param view - The pacer part of the menu view.
 * @returns The labels; the same list for the same view.
 */
export function pacerSoftkeys(view: PacerMenuView): readonly SoftkeyLabel[] {
  if (view.promptForm !== undefined) {
    return view.promptForm === "okCancel" ? OK_CANCEL_LINE : YES_NO_LINE;
  }
  switch (view.panel) {
    case "placement":
      return PLACEMENT_LINE;
    case "editIntensity":
      return INTENSITY_LINE;
    case "editFrequency":
      return FREQUENCY_LINE;
    case "modeSelect":
      return (
        MODE_SELECT_LINES.get(`${view.mode}:${String(view.overdriveAllowed)}`) ??
        modeSelectLine(view.mode, view.overdriveAllowed)
      );
    case "basic":
    case "hidden":
      return basicLine(view);
  }
}

/**
 * Whether a softkey of the pacer changes the softkey labels: every softkey with a function does,
 * because it opens a selection, a prompt or the next panel state (UI35).
 *
 * @param view - The pacer part of the menu view.
 * @param slot - The softkey 1 to 7.
 * @returns `true` when the softkey has a function and changes the labels.
 */
export function pacerChangesLabels(view: PacerMenuView, slot: number): boolean {
  const entry = pacerSoftkeys(view).at(slot - 1);
  return (
    entry !== undefined &&
    entry.kind !== "blank" &&
    !(entry.kind === "text" && entry.greyed === true)
  );
}
