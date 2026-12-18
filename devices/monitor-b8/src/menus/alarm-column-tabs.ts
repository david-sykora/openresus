import type { TranslationKey } from "@openresus/i18n";

import { limitSettingOf } from "../alarm/alarm-settings.js";
import { entryOf } from "../lookup.js";
import { APNEA_LIST_ID, alarmListId, limitSpinner } from "./alarm-controls.js";
import {
  COLUMN_DELAYS_ROW,
  COLUMN_FIRST_X,
  COLUMN_HEADING_ROW,
  COLUMN_HIGH_ROW,
  COLUMN_LIST_ROW,
  COLUMN_LOW_ROW,
  COLUMN_PITCH_X,
  COLUMN_SCALE_ROW,
  COLUMN_SCALE_SIZE,
  GRID_SIZE,
} from "./alarm-geometry.js";
import { buttonControl, choiceControl, tabOf } from "./controls.js";
import { scaleControl, textControl } from "./display-controls.js";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { ChoiceText, ControlDefinition, MenuScene, TabDefinition } from "./menu-definition.js";

/**
 * The `Alarms` tabs of the SpO2, NIBP, CO2 and temperature menus (B8-ALM-182 to B8-ALM-185, OQ-1249,
 * OQ-1482): per alarm a column with the heading, a high spinner, a scale with the marker of the
 * displayed value, a low spinner and the drop-down list `Alarm On`/`Alarm Off`. An alarm that is off
 * greys its column and its spinners.
 */

/** What one column needs: the alarm, its heading, its unit and the two texts of its drop-down list. */
interface ColumnSpec {
  readonly field: LimitField;
  readonly headingKey: TranslationKey;
  readonly unitKey: TranslationKey;
  readonly on: TranslationKey;
  readonly off: TranslationKey;
}

const ALARM_ON = "device.monitorB8.menu.alarm.choice.alarmOn";
const ALARM_OFF = "device.monitorB8.menu.alarm.choice.alarmOff";
const PERCENT = "device.monitorB8.screen.unitPercent";
const PER_MIN = "device.monitorB8.screen.unitPerMin";
const MMHG = "device.monitorB8.screen.unitMmHg";
const CELSIUS = "device.monitorB8.screen.unitCelsius";

/** The columns of every alarm that has one (B8-ALM-182 to B8-ALM-185). */
const COLUMNS: Readonly<Record<LimitField, ColumnSpec | undefined>> = {
  hr: undefined,
  hrCritical: undefined,
  spo2: {
    field: "spo2",
    headingKey: "device.monitorB8.menu.alarm.column.spo2",
    unitKey: PERCENT,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  spo2Critical: {
    field: "spo2Critical",
    headingKey: "device.monitorB8.menu.alarm.column.spo2Critical",
    unitKey: PERCENT,
    on: "device.monitorB8.menu.alarm.choice.criticalAlarmOn",
    off: "device.monitorB8.menu.alarm.choice.criticalAlarmOff",
  },
  prSpo2: {
    field: "prSpo2",
    headingKey: "device.monitorB8.menu.alarm.column.prSpo2",
    unitKey: PER_MIN,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  nibpSys: {
    field: "nibpSys",
    headingKey: "device.monitorB8.menu.alarm.column.nibpSys",
    unitKey: MMHG,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  nibpMean: {
    field: "nibpMean",
    headingKey: "device.monitorB8.menu.alarm.column.nibpMean",
    unitKey: MMHG,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  nibpDia: {
    field: "nibpDia",
    headingKey: "device.monitorB8.menu.alarm.column.nibpDia",
    unitKey: MMHG,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  etco2: {
    field: "etco2",
    headingKey: "device.monitorB8.menu.alarm.column.etco2",
    unitKey: MMHG,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  rrCo2: {
    field: "rrCo2",
    headingKey: "device.monitorB8.menu.alarm.column.rrCo2",
    unitKey: PER_MIN,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
  t1: {
    field: "t1",
    headingKey: "device.monitorB8.menu.alarm.column.t1",
    unitKey: CELSIUS,
    on: ALARM_ON,
    off: ALARM_OFF,
  },
};

/** The two choices of an `Alarm On`/`Alarm Off` list: on first (B8-ALM-182). */
function onOffChoices(on: TranslationKey, off: TranslationKey): readonly ChoiceText[] {
  return [
    { kind: "key", key: on },
    { kind: "key", key: off },
  ];
}

function columnX(index: number): number {
  return COLUMN_FIRST_X + index * COLUMN_PITCH_X;
}

/** The id of a column's heading and scale. */
function headingId(field: LimitField): string {
  return `heading.${field}`;
}

/** The id of the scale of a column. */
function scaleId(field: LimitField): string {
  return `scale.${field}`;
}

/** One column of an `Alarms` tab (B8-ALM-182). */
function column(spec: ColumnSpec, index: number, scene: MenuScene): readonly ControlDefinition[] {
  const x = columnX(index);
  const { enabled } = limitSettingOf(scene.settings, spec.field);
  return [
    textControl(headingId(spec.field), { x, row: COLUMN_HEADING_ROW }, GRID_SIZE, {
      labelKey: spec.headingKey,
      align: "middle",
      enabled,
    }),
    limitSpinner(spec.field, "high", { x, row: COLUMN_HIGH_ROW }, { enabled }),
    scaleControl(
      scaleId(spec.field),
      { x, row: COLUMN_SCALE_ROW },
      COLUMN_SCALE_SIZE,
      spec.field,
      spec.unitKey,
      enabled,
    ),
    limitSpinner(spec.field, "low", { x, row: COLUMN_LOW_ROW }, { enabled }),
    choiceControl(
      "list",
      alarmListId(spec.field),
      { x, row: COLUMN_LIST_ROW },
      undefined,
      onOffChoices(spec.on, spec.off),
    ),
  ];
}

function columnsOf(fields: readonly LimitField[], scene: MenuScene): readonly ControlDefinition[] {
  return fields.flatMap((field, index) => {
    const spec = entryOf(COLUMNS, field);
    return spec === undefined ? [] : column(spec, index, scene);
  });
}

/** The tab `Alarms` of the SpO2 menu: `SpO2`, `SpO2 Critical`, `PR SpO2`, `Delays Info >` (B8-ALM-182, B8-ALM-189). */
export function spo2AlarmsTab(scene: MenuScene): TabDefinition {
  return tabOf("alarms", "device.monitorB8.menu.tab.alarms", [
    ...columnsOf(["spo2", "spo2Critical", "prSpo2"], scene),
    buttonControl(
      "delaysInfo",
      { x: COLUMN_FIRST_X, row: COLUMN_DELAYS_ROW },
      "device.monitorB8.menu.button.delaysInfo",
    ),
  ]);
}

/** The tab `Alarms` of the NIBP menu: `Sys`, `Mean`, `Dia` (B8-ALM-183). */
export function nibpAlarmsTab(scene: MenuScene): TabDefinition {
  return tabOf(
    "alarms",
    "device.monitorB8.menu.tab.alarms",
    columnsOf(["nibpSys", "nibpMean", "nibpDia"], scene),
  );
}

/** The tab `Alarms` of the CO2 menu: `EtCO2`, `RR` and the drop-down list of `Apnea (CO2)` (B8-ALM-184). */
export function co2AlarmsTab(scene: MenuScene): TabDefinition {
  const x = columnX(2);
  return tabOf("alarms", "device.monitorB8.menu.tab.alarms", [
    ...columnsOf(["etco2", "rrCo2"], scene),
    textControl("heading.apneaCo2", { x, row: COLUMN_HEADING_ROW }, GRID_SIZE, {
      labelKey: "device.monitorB8.menu.alarm.column.apnea",
      align: "middle",
    }),
    choiceControl(
      "list",
      APNEA_LIST_ID,
      { x, row: COLUMN_LIST_ROW },
      undefined,
      onOffChoices(ALARM_ON, ALARM_OFF),
    ),
  ]);
}

/** The tab `Alarms` of the temperature menu: the column `T1` (B8-ALM-185). */
export function temperatureAlarmsTab(scene: MenuScene): TabDefinition {
  return tabOf("alarms", "device.monitorB8.menu.tab.alarms", columnsOf(["t1"], scene));
}
