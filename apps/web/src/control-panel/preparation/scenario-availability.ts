import type { Translator } from "@openresus/i18n";
import { ALLOWED_DEVICE_ACTIONS } from "@openresus/protocol";
import type { DeviceActionType, DeviceId } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/** What a scenario can need that a monitor model may lack, in the order the texts list it (NT-13). */
export type MissingWord = "shock" | "sync" | "pacing" | "analysis" | "twelveLead";

/** The words in the order of the lists ("defibrillation, synchronised cardioversion, pacing, …"). */
const MISSING_WORDS: readonly MissingWord[] = ["shock", "sync", "pacing", "analysis", "twelveLead"];

/** The word of each device action a scenario can wait for; any other action never lacks a scenario. */
const WORD_OF_ACTION: ReadonlyMap<DeviceActionType, MissingWord> = new Map<
  DeviceActionType,
  MissingWord
>([
  ["defibrillate", "shock"],
  ["syncChanged", "sync"],
  ["pacingChanged", "pacing"],
  ["analysisStarted", "analysis"],
  ["twelveLeadAcquired", "twelveLead"],
]);

/** What the scenario list reports of a scenario for this purpose. */
export interface RequiredActions {
  /** `deviceActions` of the list item (NT-10). */
  readonly deviceActions: readonly DeviceActionType[];
}

/**
 * The actions a scenario needs that no connected monitor can send (NT-13, NT-14, MP-05): an action
 * counts as missing when none of the models can send it. Nothing is missing while no monitor is
 * connected (or the state is not known), so no scenario is disabled before a monitor joins.
 *
 * @param scenario - A list item.
 * @param models - The models of the connected monitors, or of one monitor.
 * @returns The missing actions in the order of the scenario.
 */
export function missingActionsOf(
  scenario: RequiredActions,
  models: readonly DeviceId[],
): readonly DeviceActionType[] {
  if (models.length === 0) {
    return [];
  }
  return scenario.deviceActions.filter((action) =>
    models.every((model) => {
      const { [model]: allowed } = ALLOWED_DEVICE_ACTIONS;
      return !allowed.includes(action);
    }),
  );
}

/**
 * The words for what is missing, without a repeat, in the order shock, sync, pacing, analysis,
 * 12-lead.
 *
 * @param actions - Missing actions, possibly of several scenarios or models.
 */
export function missingWordsOf(actions: readonly DeviceActionType[]): readonly MissingWord[] {
  const found = new Set(actions.map((action) => WORD_OF_ACTION.get(action)));
  return MISSING_WORDS.filter((word) => found.has(word));
}

function wordText(t: Translate, word: MissingWord): string {
  switch (word) {
    case "shock":
      return t("controlPanel.scenario.picker.missing.shock");
    case "sync":
      return t("controlPanel.scenario.picker.missing.sync");
    case "pacing":
      return t("controlPanel.scenario.picker.missing.pacing");
    case "analysis":
      return t("controlPanel.scenario.picker.missing.analysis");
    case "twelveLead":
      return t("controlPanel.scenario.picker.missing.twelveLead");
    default: {
      const unexpected: never = word;
      return unexpected;
    }
  }
}

/**
 * The words of what is missing as one text, joined with ", ".
 *
 * @param t - The page translator.
 * @param actions - Missing actions.
 */
export function missingText(t: Translate, actions: readonly DeviceActionType[]): string {
  return missingWordsOf(actions)
    .map((word) => wordText(t, word))
    .join(", ");
}

/**
 * The words of what is missing as one text with the list format of the language: "a, b, or c" in
 * English (a disjunction, one of them is enough to lock).
 *
 * @param t - The page translator.
 * @param locale - The locale of the page translator.
 * @param actions - Missing actions.
 */
export function missingDisjunction(
  t: Translate,
  locale: string,
  actions: readonly DeviceActionType[],
): string {
  const words = missingWordsOf(actions).map((word) => wordText(t, word));
  return new Intl.ListFormat(locale, { style: "long", type: "disjunction" }).format(words);
}
