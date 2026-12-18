import type { TranslationKey } from "@openresus/i18n";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { Place } from "./controls.js";
import type {
  BandControl,
  BarControl,
  ControlDefinition,
  ControlSize,
  OpenOutcome,
  ScaleControl,
  TextControl,
} from "./menu-definition.js";

/**
 * The controls of the alarm pages that are not 158 x 58 px buttons and fields (B8-ALM-162 to
 * B8-ALM-165, B8-ALM-180 to B8-ALM-182): the bar of `Alarm Limits`, the scale of an `Alarms` column,
 * a text and the band of a table row. Their sizes are named constants of the page that uses them
 * (OQ-1479 to OQ-1483).
 */

/**
 * A control with its own size and table row.
 *
 * @param control - The control.
 * @param size - The size in px, when it is not the grid size.
 * @param rowId - The table row of the control.
 * @returns The control with the size and the row.
 */
export function placed<TControl extends ControlDefinition>(
  control: TControl,
  size?: ControlSize,
  rowId?: string,
): TControl {
  return {
    ...control,
    ...(size === undefined ? {} : { size }),
    ...(rowId === undefined ? {} : { rowId }),
  };
}

/**
 * A bar of `Alarm Limits` (B8-ALM-162 to B8-ALM-165).
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param size - The size of the bar.
 * @param field - The parameter alarm.
 * @param labelKey - The label on top of the bar.
 * @param outcome - The alarm tab the bar opens.
 * @returns The control.
 */
export function barControl(
  id: string,
  place: Place,
  size: ControlSize,
  field: LimitField,
  labelKey: TranslationKey,
  outcome: OpenOutcome,
): BarControl {
  return {
    kind: "bar",
    id,
    x: place.x,
    row: place.row,
    enabled: true,
    size,
    field,
    labelKey,
    outcome,
  };
}

/**
 * The scale of an `Alarms` column with the marker of the displayed value (B8-ALM-182).
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param size - The size of the scale.
 * @param field - The parameter alarm.
 * @param unitKey - The unit under the scale.
 * @param enabled - `false` greys the scale of an alarm that is off.
 * @returns The control.
 */
export function scaleControl(
  id: string,
  place: Place,
  size: ControlSize,
  field: LimitField,
  unitKey: TranslationKey,
  enabled: boolean,
): ScaleControl {
  return { kind: "scale", id, x: place.x, row: place.row, enabled, size, field, unitKey };
}

/** What a text has besides its place: its words or the displayed value, and whether it is greyed. */
export interface TextOptions {
  /** The text; none for a text that shows the displayed value of `field`. */
  readonly labelKey?: TranslationKey;
  /** The alarm whose displayed value it shows (`Value /min`). */
  readonly field?: LimitField;
  readonly align?: "start" | "middle";
  readonly enabled?: boolean;
}

/**
 * A text that takes no input: a heading, the name of a table row or a displayed value.
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param size - The box the text is placed in.
 * @param options - The words or the value, the alignment and the grey look.
 * @returns The control.
 */
export function textControl(
  id: string,
  place: Place,
  size: ControlSize,
  options: TextOptions,
): TextControl {
  return {
    kind: "text",
    id,
    x: place.x,
    row: place.row,
    enabled: options.enabled ?? true,
    size,
    labelKey: options.labelKey,
    field: options.field,
    align: options.align ?? "start",
  };
}

/**
 * The band behind a table row (B8-ALM-181).
 *
 * @param id - The id in the menu.
 * @param place - Column and row.
 * @param size - The size of the band.
 * @param rowId - The table row; the band is filled while a control of the row has the focus.
 * @returns The control.
 */
export function bandControl(
  id: string,
  place: Place,
  size: ControlSize,
  rowId: string,
): BandControl {
  return { kind: "band", id, x: place.x, row: place.row, enabled: true, size, rowId };
}
