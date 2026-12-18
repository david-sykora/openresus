import type { TwelveLeadKeyId } from "./twelve-lead-keys.js";
import type { SettingsField } from "./twelve-lead-state.js";

/**
 * The focus id of a key of the view.
 *
 * @param key - The key.
 * @returns `l12.key.<key>`.
 */
export function viewKeyFocusId(key: TwelveLeadKeyId): string {
  return `l12.key.${key}`;
}

/**
 * The focus id of a row of `Saved Reports`.
 *
 * @param row - The row, 0 for the newest.
 * @returns `l12.row.<row>`.
 */
export function savedRowFocusId(row: number): string {
  return `l12.row.${String(row)}`;
}

/**
 * The focus id of a field of the settings panel.
 *
 * @param field - The field.
 * @returns `l12.field.gender` or `l12.field.age`.
 */
export function settingsFieldFocusId(field: SettingsField): string {
  return `l12.field.${field}`;
}
