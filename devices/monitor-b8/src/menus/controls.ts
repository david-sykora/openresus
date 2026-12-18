import type { TranslationKey } from "@openresus/i18n";

import type {
  ButtonControl,
  ButtonOutcome,
  CheckboxControl,
  ChoiceControl,
  ChoiceText,
  ControlDefinition,
  ControlIcon,
  ControlSymbol,
  MenuDefinition,
  RadioControl,
  SelectionControl,
  SubmenuDefinition,
  TabDefinition,
} from "./menu-definition.js";

/** Where a control stands: the column `x` and the row (B8-SCR-071). */
export interface Place {
  readonly x: number;
  readonly row: number;
}

/** What a button may have besides its label. */
export interface ButtonOptions {
  /** The chevron of a button that opens a menu; on by default (B8-SCR-073). */
  readonly chevron?: boolean;
  readonly enabled?: boolean;
  readonly icon?: ControlIcon;
  /** The function of the button; the Not Implemented notice by default. */
  readonly outcome?: ButtonOutcome;
  /** A right-pointing triangle in place of the label. */
  readonly glyph?: "next";
}

/**
 * A button (B8-SCR-073).
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param labelKey - The label; `\n` marks the line break; `undefined` for a button that shows no
 *   label text (an icon or a `glyph` only).
 * @param options - Chevron, enabled, icon, outcome and glyph.
 * @returns The control.
 */
export function buttonControl(
  id: string,
  place: Place,
  labelKey: TranslationKey | undefined,
  options: ButtonOptions = {},
): ButtonControl {
  return {
    kind: "button",
    id,
    x: place.x,
    row: place.row,
    enabled: options.enabled ?? true,
    labelKey,
    chevron: options.chevron ?? true,
    icon: options.icon,
    outcome: options.outcome ?? { kind: "notice" },
    ...(options.glyph === undefined ? {} : { glyph: options.glyph }),
  };
}

/** What a selection key may have besides its label and states. */
export interface SelectionOptions {
  /** The field label left of the key. */
  readonly heading?: TranslationKey;
  /** The icon left of the key. */
  readonly icon?: ControlIcon;
}

/**
 * A selection key with the states shown below its line (B8-SCR-073).
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param labelKey - The label.
 * @param choices - The states below the line.
 * @param outcome - The function of the key.
 * @param options - The field label and the icon.
 * @returns The control.
 */
export function selectionControl(
  id: string,
  place: Place,
  labelKey: TranslationKey,
  choices: readonly ChoiceText[],
  outcome: ButtonOutcome,
  options: SelectionOptions = {},
): SelectionControl {
  return {
    kind: "selection",
    id,
    x: place.x,
    row: place.row,
    enabled: true,
    labelKey,
    heading: options.heading,
    icon: options.icon,
    choices,
    outcome,
  };
}

/** What a list, spinner or volume spinner may have besides its choices. */
export interface ChoiceOptions {
  /** Whether the control takes input; on by default. */
  readonly enabled?: boolean;
  /** A touch shows the Not Implemented notice instead of opening the list. */
  readonly notice?: boolean;
  /** A symbol of the field. */
  readonly symbol?: ControlSymbol;
  /** The gap between the field label and the field when it is not 6 px. */
  readonly labelGap?: number;
}

/**
 * A drop-down list, spinner or volume spinner with its field label (B8-SCR-073).
 *
 * @param kind - `list`, `spinner` or `volume`.
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param labelKey - The field label, or `undefined` for none.
 * @param choices - The values, in the order of the steps.
 * @param options - Enabled, notice and symbol.
 * @returns The control.
 */
export function choiceControl(
  kind: ChoiceControl["kind"],
  id: string,
  place: Place,
  labelKey: TranslationKey | undefined,
  choices: readonly ChoiceText[],
  options: ChoiceOptions | boolean = {},
): ChoiceControl {
  const given: ChoiceOptions = typeof options === "boolean" ? { enabled: options } : options;
  return {
    kind,
    id,
    x: place.x,
    row: place.row,
    enabled: given.enabled ?? true,
    labelKey,
    choices,
    notice: given.notice ?? false,
    symbol: given.symbol,
    ...(given.labelGap === undefined ? {} : { labelGap: given.labelGap }),
  };
}

/**
 * A check box (B8-SCR-073).
 *
 * @param id - The id in the menu, which is also its value id.
 * @param place - Column and row.
 * @param labelKey - The label right of the box; `undefined` for none.
 * @returns The control.
 */
export function checkboxControl(
  id: string,
  place: Place,
  labelKey: TranslationKey | undefined,
): CheckboxControl {
  return { kind: "checkbox", id, x: place.x, row: place.row, enabled: true, labelKey };
}

/**
 * A radio button of a group (B8-SCR-073).
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param labelKey - The label.
 * @param group - The value id of the group.
 * @param option - The value of the group when this button is selected.
 * @param heading - The label of the group, for the first button of it.
 * @returns The control.
 */
export function radioControl(
  id: string,
  place: Place,
  labelKey: TranslationKey,
  group: string,
  option: number,
  heading?: TranslationKey,
): RadioControl {
  return {
    kind: "radio",
    id,
    x: place.x,
    row: place.row,
    enabled: true,
    labelKey,
    group,
    option,
    heading,
  };
}

/**
 * A tab with its page.
 *
 * @param id - The id in the menu.
 * @param labelKey - The label.
 * @param controls - The controls of the page; none for an empty page.
 * @param notice - Whether the tab shows the Not Implemented notice instead of being selected.
 * @param enabled - `false` for a tab that takes no input (B8-SCR-075).
 * @returns The tab.
 */
export function tabOf(
  id: string,
  labelKey: TranslationKey,
  controls: readonly ControlDefinition[] = [],
  notice = false,
  enabled = true,
): TabDefinition {
  return { id, labelKey, notice, enabled, controls };
}

/**
 * A submenu tab of a two-row menu.
 *
 * @param id - The id in the menu.
 * @param labelKey - The label.
 * @param tabs - The tabs of its page.
 * @param notice - Whether the submenu tab shows the notice instead of being selected.
 * @returns The submenu tab.
 */
export function submenuOf(
  id: string,
  labelKey: TranslationKey,
  tabs: readonly TabDefinition[],
  notice = false,
): SubmenuDefinition {
  return { id, labelKey, notice, enabled: true, tabs };
}

/** The parts of a menu that every menu has. */
export interface MenuParts {
  readonly id: string;
  readonly titleKey: TranslationKey;
  readonly submenus?: readonly SubmenuDefinition[];
  readonly tabs?: readonly TabDefinition[];
  readonly controls?: readonly ControlDefinition[];
  readonly helpKey?: TranslationKey;
  readonly valuesOf?: MenuDefinition["valuesOf"];
  readonly apply?: MenuDefinition["apply"];
  readonly adapt?: MenuDefinition["adapt"];
}

/**
 * A menu from its parts; what a menu does not have is empty.
 *
 * @param parts - The id, the title and the structure.
 * @returns The menu.
 */
export function menuOf(parts: MenuParts): MenuDefinition {
  return {
    id: parts.id,
    titleKey: parts.titleKey,
    submenus: parts.submenus ?? [],
    tabs: parts.tabs ?? [],
    controls: parts.controls ?? [],
    helpKey: parts.helpKey,
    valuesOf: parts.valuesOf,
    apply: parts.apply,
    adapt: parts.adapt,
  };
}
