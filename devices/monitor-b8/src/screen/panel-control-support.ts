import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { SCREEN_THEME } from "./theme.js";

import type { ChoiceText, ControlDefinition, PanelValues } from "../menus/menu-definition.js";
import type { ScreenBox } from "./layout.js";

/** What every control view gets: the control, its box on the screen, the values and the translator. */
export interface ControlViewProps<TControl extends ControlDefinition> {
  readonly control: TControl;
  readonly box: ScreenBox;
  readonly values: PanelValues;
  readonly i18n: Translator;
}

/** What the views of the controls that hold a value also get: whether a list is open or the edit state is on. */
export interface ValueViewProps<
  TControl extends ControlDefinition,
> extends ControlViewProps<TControl> {
  /** Whether a drop-down list of this control is open (B8-SCR-086). */
  readonly listOpen: boolean;
  /** Whether this spinner is in the edit state (B8-SCR-085). */
  readonly editing: boolean;
}

/**
 * The text of a choice in the language of the session.
 *
 * @param i18n - The translator.
 * @param choice - The choice; `undefined` for a value outside the list.
 * @returns The text; empty for none.
 */
export function choiceLabel(i18n: Translator, choice: ChoiceText | undefined): string {
  if (choice === undefined) {
    return "";
  }
  return choice.kind === "key" ? plainText(i18n, choice.key) : choice.text;
}

/** The colour of the texts of a control: white, `textDisabled` for a disabled one (B8-SCR-075). */
export function textColour(enabled: boolean): string {
  return enabled ? SCREEN_THEME.menuText : SCREEN_THEME.textDisabled;
}

/**
 * The first row of the capitals of a one-line text centred vertically in a box.
 *
 * @param box - The box.
 * @param capPx - The cap height of the type class.
 * @returns The first row of the capitals, whole px.
 */
export function centredCapTop(box: ScreenBox, capPx: number): number {
  return Math.round(box.top + (box.height - capPx) / 2);
}

/**
 * The current choice of a control: the choice its value in the panel values points at.
 *
 * @param i18n - The translator.
 * @param choices - The choices of the control.
 * @param values - The panel values.
 * @param id - The id of the control.
 * @returns The text of the current choice.
 */
export function currentChoice(
  i18n: Translator,
  choices: readonly ChoiceText[],
  values: PanelValues,
  id: string,
): string {
  return choiceLabel(i18n, choices.at(values.numbers.get(id) ?? 0));
}
