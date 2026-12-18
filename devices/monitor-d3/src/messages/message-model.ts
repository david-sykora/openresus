import { batteryDepletedDialog, modeOf, noticeShown } from "../machine/selectors.js";
import { specOf } from "./message-catalogue.js";
import { isSelectable } from "./message-spec.js";
import { selectPromptArea } from "./prompt-area.js";

import type { MachineSnapshot } from "../machine/selectors.js";
import type { MessageKey } from "./message-catalogue.js";
import type { MessagePlace } from "./message-spec.js";
import type { EventMark, PromptAreaContent, PromptEntry } from "./prompt-area.js";

/** A message of a place: its key and the catalogue key of its text. */
export interface MessageItem {
  readonly key: MessageKey;
  readonly textKey: string;
}

/**
 * What the model reads besides the machine state: the entries the alarm system gives,
 * the marked event and the prompts of 04.
 */
export interface MessageInputs {
  /** The physiological alarm messages, the one to show first (turns are 05's). */
  readonly physAlarms: readonly MessageKey[];
  /** The technical alarm messages, the one to show first (turns are 05's). */
  readonly techAlarms: readonly MessageKey[];
  /** The last marked event; it shows for 5 s. */
  readonly mark: EventMark | undefined;
  /** The prompts of 04 that apply now. */
  readonly prompts: readonly PromptEntry[];
  /** The keys of the therapy prompt while the therapy window is shown (D3-MSG-005); empty otherwise. */
  readonly therapy: readonly MessageKey[];
  /** The key of the pacer status while the pacer window is shown (D3-MSG-006); `undefined` for the empty status and otherwise. */
  readonly pacer: MessageKey | undefined;
}

/** No inputs: no alarm, no mark and no prompt. */
export const NO_MESSAGE_INPUTS: MessageInputs = {
  physAlarms: [],
  techAlarms: [],
  mark: undefined,
  prompts: [],
  therapy: [],
  pacer: undefined,
};

/** What each place shows (D3-MSG-001). */
export interface MessagePlaces {
  /** One message at a time (D3-MSG-002). */
  readonly physAlarmArea: MessageItem | undefined;
  /** One message at a time (D3-MSG-003). */
  readonly techAlarmArea: MessageItem | undefined;
  /** One text by the precedence of D3-MSG-004. */
  readonly promptArea: PromptAreaContent | undefined;
  /** One or two lines while the therapy window is shown (D3-MSG-005). */
  readonly therapyPrompt: readonly MessageItem[];
  /** One line while the pacer window is shown; empty while the status is empty (D3-MSG-006). */
  readonly pacerStatus: MessageItem | undefined;
  /** The status lines of the parameter blocks. */
  readonly param: readonly MessageItem[];
  /** The dialog text: the depleted battery dialog (D3-PWR-045). */
  readonly dialog: MessageItem | undefined;
}

/** Nothing is shown in any place: the state of a device that is off, starting or switching off (D3-MSG-016). */
export const NO_MESSAGES: MessagePlaces = {
  physAlarmArea: undefined,
  techAlarmArea: undefined,
  promptArea: undefined,
  therapyPrompt: [],
  pacerStatus: undefined,
  param: [],
  dialog: undefined,
};

/** The item of a key, or `undefined` for a message that is not selectable by its owner (D3-MSG-014). */
function itemOf(
  key: MessageKey,
  place: MessagePlace,
  triggeredByOwner: boolean,
): MessageItem | undefined {
  const spec = specOf(key);
  return spec?.place === place && isSelectable(spec, triggeredByOwner)
    ? { key, textKey: spec.textKey }
    : undefined;
}

/** The items of a list of keys that belong to a place and may be shown. */
function itemsOf(keys: readonly MessageKey[], place: MessagePlace): readonly MessageItem[] {
  return keys.flatMap((key): readonly MessageItem[] => {
    const item = itemOf(key, place, true);
    return item === undefined ? [] : [item];
  });
}

/** The first entry of an alarm area that belongs to it and may be shown; the alarm system is the owner of its entries. */
function firstOfArea(keys: readonly MessageKey[], place: MessagePlace): MessageItem | undefined {
  return keys.map((key) => itemOf(key, place, true)).find((item) => item !== undefined);
}

/** The keys of the texts the pacer status can show: its own and the two of the AED window (D3-PAC-010 to D3-PAC-015). */
const PACER_STATUS_KEYS: readonly MessageKey[] = [
  "connectPadsCable",
  "applyPads",
  "applyEcgElectrodes",
  "pacing",
  "fourToOnePacing",
];

/** The item of the pacer status: the pacer window shows its own texts and the two of the AED window (D3-MSG-006). */
function pacerItemOf(key: MessageKey | undefined): MessageItem | undefined {
  const spec = key === undefined || !PACER_STATUS_KEYS.includes(key) ? undefined : specOf(key);
  return spec === undefined ? undefined : { key: spec.key, textKey: spec.textKey };
}

/**
 * Which texts show in which place (D3-MSG-001 to D3-MSG-004, D3-MSG-012, D3-MSG-014, D3-MSG-016):
 * a pure function of the state of the machine, the inputs and the clock. While the main screen is
 * not shown (`off`, `noPower`, the splash, the switch-off delay) no place has a message: a switch-on
 * starts without messages and the end of the switch-off delay and a loss of power remove them all.
 *
 * @param snapshot - The state of the machine.
 * @param inputs - The alarm entries, the marked event and the prompts of 04.
 * @param nowMs - The clock time.
 * @returns The content of the seven places.
 */
export function selectMessages(
  snapshot: MachineSnapshot,
  inputs: MessageInputs = NO_MESSAGE_INPUTS,
  nowMs = 0,
): MessagePlaces {
  if (!snapshot.matches("on")) {
    return NO_MESSAGES;
  }
  return {
    ...NO_MESSAGES,
    physAlarmArea: firstOfArea(inputs.physAlarms, "physAlarmArea"),
    techAlarmArea: firstOfArea(inputs.techAlarms, "techAlarmArea"),
    promptArea: selectPromptArea({
      noticeShown: noticeShown(snapshot),
      mark: inputs.mark,
      prompts: inputs.prompts,
      nowMs,
    }),
    therapyPrompt: itemsOf(inputs.therapy, "therapyPrompt"),
    // D3-MSG-006, D3-MSG-017: the pacer status exists only while Pacer mode runs; leaving it removes the text at once.
    pacerStatus: modeOf(snapshot) === "pacer" ? pacerItemOf(inputs.pacer) : undefined,
    dialog: batteryDepletedDialog(snapshot) ? itemOf("batteryDepleted", "dialog", true) : undefined,
  };
}
