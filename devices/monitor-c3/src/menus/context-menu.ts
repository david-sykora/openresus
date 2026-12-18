import type { TranslationKey } from "@openresus/i18n";

import type { FieldId } from "./field-order.js";

/**
 * What a row of a parameter or curve context menu does on a jog press (C3-SCR-051, C3-SCR-054):
 * `value` holds one of several values and is edited, `closingValue` is such a row that closes the
 * menu after the value is confirmed (ECG lead, gain and sweep speed), `action` acts and closes the
 * menu, `notice` shows the Not Implemented notice and leaves the menu open (MO08, MO13).
 */
export type ContextRowKind = "action" | "value" | "closingValue" | "notice";

/** One row of a context menu, as the monitoring areas define it. */
export interface ContextRow {
  /** Stable id of the row, given back in the events the menu raises. */
  readonly id: string;
  readonly kind: ContextRowKind;
  /** The catalogue text of the row; a `value` or `closingValue` row shows `valueTextKeys` instead when it has them. */
  readonly textKey: TranslationKey;
  /**
   * The catalogue text of each value of a `value` or `closingValue` row, one key per value: the
   * row shows the text of the value in edit, or else of the value it holds (C3-SCR-051).
   */
  readonly valueTextKeys?: readonly TranslationKey[];
  /** A greyed row can be highlighted but a press has no effect (C3-SCR-101, C3-ALM-007). */
  readonly greyed?: boolean;
  /** The jog-dial symbol stands at the right of a row that is not a value row, for example the first row of a menu (C3-SCR-051, C3-ECG-026). */
  readonly jogSymbol?: boolean;
  /** The number of values of a `value` or `closingValue` row. */
  readonly valueCount?: number;
  /** The index of the value the row shows when the menu opens. */
  readonly valueIndex?: number;
}

/** An open context menu (UI07). */
export interface OpenContextMenu {
  readonly field: FieldId;
  readonly rows: readonly ContextRow[];
  /** The highlighted row; the first one when the menu opens (C3-SCR-049). */
  readonly row: number;
  /** The value index of the row being edited; `undefined` while no row is in edit. */
  readonly candidate: number | undefined;
}

/** What a jog press on the highlighted row does. */
export type RowPress = "none" | "edit" | "action" | "notice";

/**
 * Opens the context menu of a field with the first row highlighted (UI07, C3-SCR-049).
 *
 * @param field - The highlighted field.
 * @param rows - The rows of the menu.
 * @returns The open menu.
 */
export function openContextMenu(field: FieldId, rows: readonly ContextRow[]): OpenContextMenu {
  return { field, rows, row: 0, candidate: undefined };
}

/** The highlighted row. */
export function highlightedRow(menu: OpenContextMenu): ContextRow | undefined {
  return menu.rows[menu.row];
}

/**
 * Moves the row highlight; it stops at the first and the last row and includes the greyed rows
 * (UI08, C3-SCR-054, C3-SCR-101, OQ-522).
 *
 * @param menu - The open menu.
 * @param delta - The detent: `1` clockwise (down), `-1` counter-clockwise (up).
 * @returns The menu with the new row.
 */
export function moveRow(menu: OpenContextMenu, delta: 1 | -1): OpenContextMenu {
  const row = Math.min(Math.max(menu.row + delta, 0), menu.rows.length - 1);
  return { ...menu, row };
}

/**
 * What a jog press does on the highlighted row (UI09, UI10, MO08, MO09, MO10, MO13).
 *
 * @param menu - The open menu.
 * @returns `none` for a greyed row or a value row without values.
 */
export function pressOnRow(menu: OpenContextMenu): RowPress {
  const row = highlightedRow(menu);
  if (row === undefined || row.greyed === true) {
    return "none";
  }
  switch (row.kind) {
    case "action":
      return "action";
    case "notice":
      return "notice";
    case "value":
    case "closingValue":
      return (row.valueCount ?? 0) > 0 ? "edit" : "none";
  }
}

/** Starts editing the highlighted row from the value it shows (UI09). */
export function startEdit(menu: OpenContextMenu): OpenContextMenu {
  return { ...menu, candidate: highlightedRow(menu)?.valueIndex ?? 0 };
}

/**
 * Shows the next or previous value of the row in edit; it stops at both ends (UI11, MO11, OQ-598).
 *
 * @param menu - The open menu.
 * @param delta - The detent.
 * @returns The menu with the new candidate.
 */
export function stepCandidate(menu: OpenContextMenu, delta: 1 | -1): OpenContextMenu {
  if (menu.candidate === undefined) {
    return menu;
  }
  const last = Math.max((highlightedRow(menu)?.valueCount ?? 1) - 1, 0);
  return { ...menu, candidate: Math.min(Math.max(menu.candidate + delta, 0), last) };
}

/** Leaves editing and keeps the value as before the edit (UI14, MO14). */
export function discardEdit(menu: OpenContextMenu): OpenContextMenu {
  return { ...menu, candidate: undefined };
}

/** The value a confirmed edit selects. */
export interface RowSelection {
  readonly field: FieldId;
  readonly rowId: string;
  readonly valueIndex: number;
}

/** The result of a confirmed edit. */
export interface EditConfirmation {
  /** The menu with the row showing the new value. */
  readonly menu: OpenContextMenu;
  /** The selection to raise; `undefined` when no row was in edit. */
  readonly selection: RowSelection | undefined;
  /** Whether the row closes the menu (UI12) or leaves it open (UI13). */
  readonly closes: boolean;
}

/**
 * Applies the value in edit (UI12, UI13): the row shows it from now on.
 *
 * @param menu - The open menu with a row in edit.
 * @returns The confirmation.
 */
export function confirmEdit(menu: OpenContextMenu): EditConfirmation {
  const row = highlightedRow(menu);
  if (row === undefined || menu.candidate === undefined) {
    return { menu, selection: undefined, closes: false };
  }
  const rows = menu.rows.map((entry, index) =>
    index === menu.row ? { ...entry, valueIndex: menu.candidate ?? 0 } : entry,
  );
  return {
    menu: { ...menu, rows, candidate: undefined },
    selection: { field: menu.field, rowId: row.id, valueIndex: menu.candidate },
    closes: row.kind === "closingValue",
  };
}
