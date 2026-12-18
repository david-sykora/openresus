import type { TranslationKey } from "@openresus/i18n";

import { limitSettingOf } from "../alarm/alarm-settings.js";
import { alarmOnId, limitSpinner } from "./alarm-controls.js";
import {
  GRID_SIZE,
  TABLE_DELAYS_ROW,
  TABLE_HEADING_ROW,
  TABLE_HIGH_X,
  TABLE_LIMIT,
  TABLE_LOW_X,
  TABLE_ON,
  TABLE_ON_X,
  TABLE_ROWS,
  TABLE_SOURCE,
  TABLE_SOURCE_ROW,
  TABLE_VALUE,
  TABLE_VALUE_X,
  TABLE_WIDTH,
  TABLE_X,
} from "./alarm-geometry.js";
import { buttonControl, checkboxControl, tabOf } from "./controls.js";
import { bandControl, placed, textControl } from "./display-controls.js";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { ControlDefinition, MenuScene, TabDefinition } from "./menu-definition.js";

/**
 * The tab `HR/PR Alarms` of the ECG menu (B8-ALM-180, B8-ALM-181, B8-ALM-189, OQ-1483): the table
 * with the columns `Source`, `Value /min`, `High`, `Low` and `Alarm on` and the rows `HR(ECG)
 * Tachy/Brady`, `Critical Tachy/Brady` and `PR(SpO2)`, and below it `Primary HR Source:` `ECG` and
 * `Delays Info >`. A row is highlighted while one of its controls has the focus.
 */

/** The alarms of the three rows, in order, with the name of the row. */
const ROWS: readonly (readonly [LimitField, TranslationKey])[] = [
  ["hr", "device.monitorB8.menu.alarm.row.hr"],
  ["hrCritical", "device.monitorB8.menu.alarm.row.hrCritical"],
  ["prSpo2", "device.monitorB8.menu.alarm.row.pr"],
];

/** The id of the band behind the row of an alarm. */
export function bandId(field: LimitField): string {
  return `band.${field}`;
}

/** The headings of the columns, left to right. */
const HEADINGS: readonly (readonly [string, number, number, TranslationKey, "start" | "middle"])[] =
  [
    ["source", TABLE_X, TABLE_SOURCE.width, "device.monitorB8.menu.alarm.heading.source", "start"],
    [
      "value",
      TABLE_VALUE_X,
      TABLE_VALUE.width,
      "device.monitorB8.menu.alarm.heading.value",
      "middle",
    ],
    ["high", TABLE_HIGH_X, TABLE_LIMIT.width, "device.monitorB8.menu.alarm.heading.high", "middle"],
    ["low", TABLE_LOW_X, TABLE_LIMIT.width, "device.monitorB8.menu.alarm.heading.low", "middle"],
    ["on", TABLE_ON_X, TABLE_ON.width, "device.monitorB8.menu.alarm.heading.alarmOn", "middle"],
  ];

function headings(): readonly ControlDefinition[] {
  return HEADINGS.map(([id, x, width, labelKey, align]) =>
    textControl(
      `heading.${id}`,
      { x, row: TABLE_HEADING_ROW },
      { width, height: GRID_SIZE.height },
      { labelKey, align },
    ),
  );
}

function tableRow(
  field: LimitField,
  nameKey: TranslationKey,
  row: number,
  scene: MenuScene,
): readonly ControlDefinition[] {
  const { enabled } = limitSettingOf(scene.settings, field);
  return [
    bandControl(
      bandId(field),
      { x: TABLE_X, row },
      { width: TABLE_WIDTH, height: GRID_SIZE.height },
      field,
    ),
    placed(
      textControl(`name.${field}`, { x: TABLE_X, row }, TABLE_SOURCE, {
        labelKey: nameKey,
        enabled,
      }),
      undefined,
      field,
    ),
    placed(
      textControl(`value.${field}`, { x: TABLE_VALUE_X, row }, TABLE_VALUE, {
        field,
        align: "middle",
        enabled,
      }),
      undefined,
      field,
    ),
    limitSpinner(
      field,
      "high",
      { x: TABLE_HIGH_X, row },
      { enabled, size: TABLE_LIMIT, rowId: field },
    ),
    limitSpinner(
      field,
      "low",
      { x: TABLE_LOW_X, row },
      { enabled, size: TABLE_LIMIT, rowId: field },
    ),
    placed(checkboxControl(alarmOnId(field), { x: TABLE_ON_X, row }, undefined), TABLE_ON, field),
  ];
}

/**
 * The tab `HR/PR Alarms` for a scene.
 *
 * @param scene - The settings in force.
 * @returns The tab.
 */
export function hrPrAlarmsTab(scene: MenuScene): TabDefinition {
  const rows = ROWS.flatMap(([field, nameKey], index) =>
    tableRow(field, nameKey, TABLE_ROWS.at(index) ?? 0, scene),
  );
  return tabOf("hrPrAlarms", "device.monitorB8.menu.tab.hrPrAlarms", [
    ...headings(),
    ...rows,
    textControl("primaryHrSourceLabel", { x: TABLE_X, row: TABLE_SOURCE_ROW }, TABLE_SOURCE, {
      labelKey: "device.monitorB8.menu.field.primaryHrSourceLabel",
    }),
    textControl("primaryHrSourceValue", { x: TABLE_VALUE_X, row: TABLE_SOURCE_ROW }, TABLE_VALUE, {
      labelKey: "device.monitorB8.menu.choice.ecg",
      align: "middle",
    }),
    buttonControl(
      "delaysInfo",
      { x: TABLE_X, row: TABLE_DELAYS_ROW },
      "device.monitorB8.menu.button.delaysInfo",
    ),
  ]);
}
