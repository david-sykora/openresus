import { currentLevel, menuValue } from "@openresus/device-sdk";
import type {
  MenuChoice,
  MenuItem,
  MenuState,
  NumericRangeMenuItem,
  ValueChoiceMenuItem,
} from "@openresus/device-sdk";
import type { TranslationKey, Translator } from "@openresus/i18n";

import { channelChoiceOf, transmitSendBlocked } from "../menus/index.js";
import { plainText } from "../plain-text.js";
import { DROP_DOWN, MENU_PANEL, PANEL } from "./panel-layout.js";
import { KPA_PER_MMHG, MMHG_PER_VOL_PERCENT } from "./vital-rules.js";

import type { ChannelSource, DefinedMenu } from "../menus/index.js";
import type { LabelValueRow } from "./panels/LabelValueList.js";
import type { Co2Unit } from "./vital-rules.js";

/**
 * What the label / value menus (HR, SpO2, NIBP, CO2 and the channel dialog) show, as pure
 * functions of the menu state (UI-41): the rows, the marker of an edit and the drop-down.
 */

/** What the texts of a menu depend on besides the menu state. */
export interface RowTextInputs {
  readonly i18n: Translator;
  /** The unit of CO2 values: the entries of the CO2 `Scale` row follow it (L15-CO2-003). */
  readonly co2Unit: Co2Unit;
  /** What the channel of the channel dialog shows now; `undefined` for every other menu. */
  readonly channelSource: ChannelSource | undefined;
}

/** The open drop-down of a value-choice row (L15-SCR-123). */
export interface DropDownModel {
  readonly entries: readonly string[];
  /** Index of the highlighted entry within all entries. */
  readonly highlighted: number;
  /** Index of the first visible entry. */
  readonly offset: number;
  /** Panel-local top of the list. */
  readonly top: number;
}

/** Everything the label / value menu draws. */
export interface ValueMenuModel {
  readonly rows: readonly LabelValueRow[];
  readonly selected: number;
  /** A value bar is being edited: the marker stands before it. */
  readonly editing: boolean;
  readonly dropDown: DropDownModel | undefined;
}

/**
 * Whether the current list of a menu has a value row, so it is drawn as a label / value list
 * (L15-SCR-122) and not as a list of commands (L15-SCR-121).
 *
 * @param state - The menu state.
 * @returns `true` when a row holds a drop-down or a value bar.
 */
export function hasValueRows(state: MenuState): boolean {
  return currentLevel(state).menu.items.some(
    (item) => item.kind === "valueChoice" || item.kind === "numericRange",
  );
}

/** The largest value of a CO2 scale entry in the unit of the setup (OQ-239, OQ-354). */
function co2RangeMax(mmHg: number, unit: Co2Unit): string {
  switch (unit) {
    case "mmHg":
      return String(mmHg);
    case "kPa":
      return (mmHg * KPA_PER_MMHG).toFixed(1);
    case "volPercent":
      return (mmHg / MMHG_PER_VOL_PERCENT).toFixed(1);
  }
}

/** The text of an entry whose key has a placeholder: the formatter of each such key. */
type ChoiceFormatter = (inputs: RowTextInputs, choice: MenuChoice) => string;

const secondsText: ChoiceFormatter = ({ i18n }, choice) =>
  i18n.t("device.monitorL15.menu.spo2.value.seconds", { seconds: choice.value });

const minutesText: ChoiceFormatter = ({ i18n }, choice) =>
  i18n.t("device.monitorL15.menu.nibp.value.minutes", { minutes: choice.value });

const pressureText: ChoiceFormatter = ({ i18n }, choice) =>
  i18n.t("device.monitorL15.menu.nibp.value.pressure", { pressure: choice.value });

const siteText: ChoiceFormatter = ({ i18n }, choice) =>
  i18n.t("device.monitorL15.menu.transmit.value.site", { site: choice.value });

const rangeText: ChoiceFormatter = ({ i18n, co2Unit }, choice) =>
  i18n.t("device.monitorL15.menu.co2.value.range", {
    max: co2RangeMax(Number(choice.value), co2Unit),
  });

const CHOICE_FORMATTERS: ReadonlyMap<TranslationKey, ChoiceFormatter> = new Map<
  TranslationKey,
  ChoiceFormatter
>([
  ["device.monitorL15.menu.spo2.value.seconds", secondsText],
  ["device.monitorL15.menu.nibp.value.minutes", minutesText],
  ["device.monitorL15.menu.nibp.value.pressure", pressureText],
  ["device.monitorL15.menu.co2.value.range", rangeText],
  ["device.monitorL15.menu.transmit.value.site", siteText],
]);

/** The text of one entry of a drop-down. */
function choiceText(inputs: RowTextInputs, choice: MenuChoice): string {
  const format = CHOICE_FORMATTERS.get(choice.labelKey);
  return format === undefined ? plainText(inputs.i18n, choice.labelKey) : format(inputs, choice);
}

/** The text of the sources that the drop-down of their channel does not list but the setup can give. */
const SOURCE_NAME_KEYS: ReadonlyMap<ChannelSource, TranslationKey> = new Map<
  ChannelSource,
  TranslationKey
>([
  ["p1", "device.monitorL15.menu.channel.waveform.p1"],
  ["p2", "device.monitorL15.menu.channel.waveform.p2"],
  ["trend", "device.monitorL15.menu.channel.waveform.trend"],
]);

/** The name of a source that the drop-down of its channel does not list: an ECG lead shows its name. */
function sourceName(i18n: Translator, source: ChannelSource): string {
  const key = SOURCE_NAME_KEYS.get(source);
  return key === undefined ? source : plainText(i18n, key);
}

function numericOf(state: MenuState, item: NumericRangeMenuItem): number {
  const { editing } = state;
  if (editing?.kind === "numeric" && editing.item.id === item.id) {
    return editing.value;
  }
  const value = menuValue(state, item);
  return typeof value === "number" ? value : item.initialValue;
}

function choiceRowText(
  menu: DefinedMenu,
  item: ValueChoiceMenuItem,
  inputs: RowTextInputs,
): string {
  const { channel } = menu;
  const { channelSource } = inputs;
  if (channel !== undefined && channelSource !== undefined) {
    if (channelChoiceOf(channel, channelSource) === undefined) {
      return sourceName(inputs.i18n, channelSource);
    }
  }
  const value = menuValue(menu.state, item);
  const choice = item.choices.find((entry) => entry.value === value) ?? item.choices.at(0);
  return choice === undefined ? "" : choiceText(inputs, choice);
}

/** The row is drawn grey: a disabled row, and `Send` of the `Transmit` menu without a 12-lead to send (L15-REP-021, OQ-379). */
function isGreyed(menu: DefinedMenu, item: MenuItem): boolean {
  if (item.disabled === true) {
    return true;
  }
  return (
    menu.id === "transmit" &&
    item.id === "send" &&
    transmitSendBlocked(menu.state, menu.twelveLeadAvailable ?? false)
  );
}

function rowOf(menu: DefinedMenu, item: MenuItem, inputs: RowTextInputs): LabelValueRow {
  const label = plainText(inputs.i18n, item.labelKey);
  const disabled = isGreyed(menu, item);
  if (item.kind === "valueChoice") {
    return { label, value: choiceRowText(menu, item, inputs), bar: undefined, disabled };
  }
  const bar = item.kind === "numericRange" ? numericOf(menu.state, item) : undefined;
  return { label, value: undefined, bar, disabled };
}

/**
 * The drop-down of the row that is being edited.
 *
 * @param menu - The menu.
 * @param inputs - The texts' inputs.
 * @returns The drop-down; `undefined` while no choice row is open. A list that would end below the
 * panel is moved up so that it ends at the bottom frame (OQ-353).
 */
function dropDownOf(menu: DefinedMenu, inputs: RowTextInputs): DropDownModel | undefined {
  const { editing } = menu.state;
  if (editing?.kind !== "choice") {
    return undefined;
  }
  const entries = editing.item.choices.map((choice) => choiceText(inputs, choice));
  const offset = Math.max(0, editing.highlighted - (DROP_DOWN.maxVisible - 1));
  const height = Math.min(entries.length, DROP_DOWN.maxVisible) * DROP_DOWN.entryPitch;
  const rowTop = PANEL.rowTop + currentLevel(menu.state).highlighted * PANEL.rowPitch;
  const lowest = MENU_PANEL.height - PANEL.frame - height - 2 * DROP_DOWN.frame;
  return { entries, highlighted: editing.highlighted, offset, top: Math.min(rowTop, lowest) };
}

/**
 * What a menu with value rows draws.
 *
 * @param menu - The open menu.
 * @param inputs - The translator, the CO2 unit and the source of the channel dialog.
 * @returns The rows, the selected row, whether a bar is being edited and the open drop-down.
 */
export function valueMenuModel(menu: DefinedMenu, inputs: RowTextInputs): ValueMenuModel {
  const level = currentLevel(menu.state);
  return {
    rows: level.menu.items.map((item) => rowOf(menu, item, inputs)),
    selected: level.highlighted,
    editing: menu.state.editing?.kind === "numeric",
    dropDown: dropDownOf(menu, inputs),
  };
}
