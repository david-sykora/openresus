import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { messageText } from "./text-format.js";

import type { ContextMenuModel, SoftkeyMenuModel } from "../machine/index.js";
import type { ContextRow } from "../menus/context-menu.js";
import type { SoftkeyMenuEntry } from "../menus/softkey-menu.js";

/** How a row is drawn: highlighted rows are `menuHighlight`, the row in edit `menuEdit` (C3-SCR-055). */
export type RowState = "normal" | "highlight" | "edit";

/** One row of a menu as the screen draws it. */
export interface MenuRowView {
  readonly text: string;
  readonly state: RowState;
  /** Greyed rows are drawn in `menuTextGreyed` (C3-SCR-101). */
  readonly greyed: boolean;
  /** The row holds one of several values: the jog-dial symbol stands at its right (C3-SCR-051). */
  readonly symbol: boolean;
}

function holdsValue(row: ContextRow): boolean {
  return row.kind === "value" || row.kind === "closingValue";
}

/**
 * Whether the jog-dial symbol stands at the right of a row: a row that holds a value, and a row
 * that asks for the symbol, such as the first row of a menu (C3-SCR-051, C3-ECG-026).
 *
 * @param row - The row.
 * @returns `true` when the symbol is drawn.
 */
export function rowHasSymbol(row: ContextRow): boolean {
  return holdsValue(row) || row.jogSymbol === true;
}

/** The text of a context-menu row: the text of the value it holds or has in edit, else its own. */
function rowText(row: ContextRow, candidate: number | undefined, i18n: Translator): string {
  const keys = row.valueTextKeys;
  const key = holdsValue(row) ? keys?.at(candidate ?? row.valueIndex ?? 0) : undefined;
  return plainText(i18n, key ?? row.textKey);
}

/** Every text a row can show, so that the menu keeps its width while a value is edited. */
function rowTexts(row: ContextRow, i18n: Translator): readonly string[] {
  return holdsValue(row) && row.valueTextKeys !== undefined
    ? row.valueTextKeys.map((key) => plainText(i18n, key))
    : [plainText(i18n, row.textKey)];
}

/**
 * The rows of an open context menu: the highlighted row, the row in edit with the value being
 * chosen, greyed rows and the rows that hold a value (C3-SCR-049 to C3-SCR-051, C3-SCR-101).
 *
 * @param model - The open menu.
 * @param i18n - Translator of the session language.
 * @returns The rows from top to bottom.
 */
export function contextRowViews(model: ContextMenuModel, i18n: Translator): readonly MenuRowView[] {
  return model.rows.map((row, index): MenuRowView => {
    const current = index === model.highlightedRow;
    const editing = current && model.candidate !== undefined;
    return {
      text: rowText(row, current ? model.candidate : undefined, i18n),
      state: editing ? "edit" : current ? "highlight" : "normal",
      greyed: row.greyed === true,
      symbol: rowHasSymbol(row),
    };
  });
}

/** All texts of the rows of a context menu, for the fitting width. */
export function contextMenuTexts(rows: readonly ContextRow[], i18n: Translator): readonly string[] {
  return rows.flatMap((row) => rowTexts(row, i18n));
}

/** The text of an entry of a softkey menu; a row that holds a number shows it (CP07). */
function entryText(
  entry: SoftkeyMenuEntry,
  model: SoftkeyMenuModel,
  i18n: Translator,
  current: boolean,
): string {
  if (entry.edit === undefined) {
    return plainText(i18n, entry.textKey);
  }
  const number = current ? (model.editing ?? entry.edit.value) : entry.edit.value;
  return messageText(i18n, entry.textKey, { n: number });
}

/**
 * The rows of an open softkey context menu from the top row to the bottom row (C3-SCR-057). The row
 * that holds a number carries the jog-dial symbol at its right end (C3-CPR-001).
 *
 * @param model - The open menu.
 * @param i18n - Translator of the session language.
 * @returns The rows.
 */
export function softkeyRowViews(model: SoftkeyMenuModel, i18n: Translator): readonly MenuRowView[] {
  return model.items.map((entry, index): MenuRowView => {
    const current = index === model.highlightedEntry;
    return {
      text: entryText(entry, model, i18n, current),
      state: current ? (model.editing !== undefined ? "edit" : "highlight") : "normal",
      greyed: false,
      symbol: entry.edit !== undefined,
    };
  });
}

/** All texts of a softkey menu, for the fitting width: a number row at its widest value. */
export function softkeyMenuTexts(model: SoftkeyMenuModel, i18n: Translator): readonly string[] {
  return model.items.flatMap((entry) =>
    entry.edit === undefined
      ? [plainText(i18n, entry.textKey)]
      : [entry.edit.min, entry.edit.max].map((n) => messageText(i18n, entry.textKey, { n })),
  );
}
