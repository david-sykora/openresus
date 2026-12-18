import type { MonitorB8SetupProfile } from "@openresus/protocol";

import type {
  ChoiceText,
  MenuScene,
  PanelValues,
  ValueChange,
  ValueOutcome,
} from "./menu-definition.js";

/** The parts of a menu scene that only the alarm pages read, for a scene that has no alarm state: `Apnea (CO2)` on, nothing to undo, no group (OQ-1477). */
export const NO_ALARM_SCENE: Pick<MenuScene, "apneaAlarmOn" | "undoAvailable" | "group"> = {
  apneaAlarmOn: true,
  undoAvailable: false,
  group: undefined,
};

/** The columns of the parameter menus: labels stand left of the controls (B8-SCR-071, OQ-1435). */
export const LEFT_COLUMN_X = 143;
export const RIGHT_COLUMN_X = 443;

/**
 * Choices that are shown as written: a number with its unit, a lead name, a size (B8-SCR-073).
 *
 * @param texts - The texts.
 * @returns The choices.
 */
export function plainChoices(texts: readonly (number | string)[]): readonly ChoiceText[] {
  return texts.map((text) => ({ kind: "text", text: String(text) }));
}

/** The values of the controls as the panel shows them. */
export type NumberEntries = readonly (readonly [string, number])[];

/**
 * The values a menu shows: the index of the choice of each control.
 *
 * @param entries - Control id and value pairs.
 * @returns The values; no control is running.
 */
export function valuesOfEntries(entries: NumberEntries): PanelValues {
  return { numbers: new Map(entries), active: new Set() };
}

/**
 * The index of a value in the list a control offers; 0 for a value the list does not have.
 *
 * @param list - The values of the choices in order.
 * @param value - The value of the setting.
 * @returns The index.
 */
export function indexIn<TValue>(list: readonly TValue[], value: TValue): number {
  return Math.max(list.indexOf(value), 0);
}

/**
 * A value outcome that changes the settings.
 *
 * @param settings - The new settings.
 * @returns The outcome without notice or preview.
 */
export function changed(settings: MonitorB8SetupProfile): ValueOutcome {
  return { settings, notice: false, beatVolume: undefined, nibpVolume: undefined };
}

/**
 * A value outcome that shows the Not Implemented notice and keeps the settings.
 *
 * @param settings - The settings, unchanged.
 * @returns The outcome.
 */
export function noticeOnly(settings: MonitorB8SetupProfile): ValueOutcome {
  return { settings, notice: true, beatVolume: undefined, nibpVolume: undefined };
}

/** What every menu receives when a value is set. */
export interface ValueRequest {
  readonly settings: MonitorB8SetupProfile;
  readonly change: ValueChange;
  readonly scene: MenuScene;
}
