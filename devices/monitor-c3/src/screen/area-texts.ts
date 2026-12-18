import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";

import type { AreaHooks, FieldTextPlace, MenuView } from "../menus/area-hooks.js";
import type { FieldId } from "../menus/field-order.js";

/**
 * The lines of the texts an area draws in a field at a place (C3-MSG-020): a text with a line
 * break (`No` / `Sensor`) gives one line for each part.
 *
 * @param hooks - What the areas contribute.
 * @param view - The mode and the setup.
 * @param field - The curve or parameter field.
 * @param place - After the label, or in the value position.
 * @param i18n - Translator of the session language.
 * @returns The lines in the order the area gave them.
 */
export function fieldTextLines(
  hooks: AreaHooks,
  view: MenuView,
  field: FieldId,
  place: FieldTextPlace,
  i18n: Translator,
): readonly string[] {
  return hooks
    .curveAreaText(field, view)
    .filter((text) => text.place === place)
    .flatMap((text) => plainText(i18n, text.textKey).split("\n"));
}
