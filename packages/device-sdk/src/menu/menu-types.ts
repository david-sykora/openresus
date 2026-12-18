import type { TranslationKey } from "@openresus/i18n";

/** The value of a value item: the `value` of a chosen choice, or a number of a numeric range. */
export type MenuValue = string | number;

/** Fields shared by all menu items. */
export interface MenuItemBase {
  /** ID of the item, unique within its menu and free of `/`. */
  readonly id: string;
  /** Translation key of the row label. */
  readonly labelKey: TranslationKey;
  /** The row is shown but cannot be highlighted or selected. */
  readonly disabled?: boolean;
}

/** A command; selecting it emits a `select` intent. */
export interface ActionMenuItem extends MenuItemBase {
  readonly kind: "action";
  /** The menu closes after the selection (`close` intent with reason `select`); defaults to false. */
  readonly closeOnSelect?: boolean;
}

/** A row that opens a further menu. */
export interface SubmenuMenuItem extends MenuItemBase {
  readonly kind: "submenu";
  readonly menu: MenuDefinition;
}

/** One entry of a value-choice item. */
export interface MenuChoice {
  /** The value stored when the entry is chosen; unique within the item. */
  readonly value: string;
  /** Translation key of the entry text. */
  readonly labelKey: TranslationKey;
  /** The entry is shown but cannot be highlighted or chosen. */
  readonly disabled?: boolean;
}

/** A row whose value is picked from a list (a drop-down). */
export interface ValueChoiceMenuItem extends MenuItemBase {
  readonly kind: "valueChoice";
  readonly choices: readonly MenuChoice[];
  /** The value before anything is chosen; must be the value of one choice. */
  readonly initialValue: string;
  /** The choice list wraps around at its ends; defaults to false. */
  readonly wrap?: boolean;
  /** Every highlight move applies the value at once (a `select` intent per move) instead of on press. */
  readonly applyLive?: boolean;
}

/** A row whose value is a number in a range, changed in steps (a value bar). */
export interface NumericRangeMenuItem extends MenuItemBase {
  readonly kind: "numericRange";
  /** Smallest value. */
  readonly min: number;
  /** Largest value, not below `min`. */
  readonly max: number;
  /** Change per detent, greater than 0. */
  readonly step: number;
  /** The value before anything is changed, within the range. */
  readonly initialValue: number;
  /** Every change applies the value at once (a `select` intent per change) instead of on press. */
  readonly applyLive?: boolean;
}

/** A row that leaves the current menu for its parent (or closes the root menu). */
export interface BackMenuItem extends MenuItemBase {
  readonly kind: "back";
}

/** A row of a menu. */
export type MenuItem =
  ActionMenuItem | SubmenuMenuItem | ValueChoiceMenuItem | NumericRangeMenuItem | BackMenuItem;

/** A menu: a titled list of rows. */
export interface MenuDefinition {
  /** ID of the menu; used for the path of submenus. */
  readonly id: string;
  /** Translation key of the title. */
  readonly titleKey: TranslationKey;
  /** The rows in the order the highlight moves through them. */
  readonly items: readonly MenuItem[];
  /** The highlight wraps from the last row to the first and back; defaults to false (the list stops at its ends). */
  readonly wrap?: boolean;
  /** Index of the row that is highlighted when the menu opens; it must not be disabled. Defaults to the first enabled row. */
  readonly initialIndex?: number;
}

/** A value item: a row that holds a value. */
export type ValueMenuItem = ValueChoiceMenuItem | NumericRangeMenuItem;
