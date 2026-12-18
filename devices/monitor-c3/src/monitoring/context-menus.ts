import type { TranslationKey } from "@openresus/i18n";

import { CO2_SPEEDS, CO2_UNITS, SCALE_INDEXES, scaleRowKey } from "./co2.js";
import { isFieldFixed, leadOfCurve } from "./ecg-curves.js";
import { CURVE_SPEEDS, GAIN_CHOICES, gainRowKey, leadRowKey, speedRowKey } from "./ecg-display.js";
import { leadChoicesShowing } from "./ecg-leads.js";

import type { MenuView } from "../menus/area-hooks.js";
import type { ContextRow } from "../menus/context-menu.js";
import type { FieldId } from "../menus/field-order.js";
import type { EcgCurveField } from "./channel-state.js";
import type { Co2Unit } from "./co2.js";

/** The ids of the rows of the monitoring context menus, given back in `menu.select` and `menu.action` (MO12). */
export const ROW_IDS = {
  title: "title",
  lead: "lead",
  sweep: "sweep",
  gain: "gain",
  filter: "filter",
  unit: "unit",
  scale: "scale",
  fastAveraging: "fastAveraging",
  sensitivity: "sensitivity",
  alarm: "alarm",
  autolimits: "autolimits",
  vtVfAlarm: "vtVfAlarm",
} as const;

/** The first row of every menu assigns another parameter or curve to the field: the Not Implemented notice (C3-ECG-033, OQ-591). */
function titleRow(textKey: TranslationKey): ContextRow {
  return { id: ROW_IDS.title, kind: "notice", textKey, jogSymbol: true };
}

/** A row that holds one of several values and closes the menu when the value is confirmed (C3-ECG-027, OQ-598). */
function valueRow(
  id: string,
  keys: readonly TranslationKey[],
  index: number,
  greyed = false,
): ContextRow {
  const valueIndex = Math.max(index, 0);
  return {
    id,
    kind: "closingValue",
    textKey: keys.at(valueIndex) ?? "device.monitorC3.menu.ecg",
    valueTextKeys: keys,
    valueCount: keys.length,
    valueIndex,
    ...(greyed ? { greyed } : {}),
  };
}

/** A row of the alarm system, which is deferred: greyed, can be highlighted, a press has no effect (C3-ALM-007, OQ-635). */
function alarmRow(id: string, textKey: TranslationKey): ContextRow {
  return { id, kind: "action", textKey, greyed: true };
}

const ALARM_ROWS: readonly ContextRow[] = [
  alarmRow(ROW_IDS.alarm, "device.monitorC3.menu.alarmOn"),
  alarmRow(ROW_IDS.autolimits, "device.monitorC3.menu.autolimits"),
];

/** The ECG curve context menu: `ECG`, the lead, the sweep, the gain and the 20 Hz filter (C3-ECG-026, C3-ECG-004). */
function ecgCurveRows(field: EcgCurveField, view: MenuView): readonly ContextRow[] {
  const { channels, mode } = view;
  const fixed = isFieldFixed(field, mode);
  const lead = leadOfCurve(channels.leads, field, mode);
  const leads = leadChoicesShowing(channels.leadSet, lead);
  const gain = fixed ? 1 : channels.display.ecgGain;
  return [
    titleRow("device.monitorC3.menu.ecg"),
    valueRow(ROW_IDS.lead, leads.map(leadRowKey), leads.indexOf(lead), fixed),
    valueRow(
      ROW_IDS.sweep,
      CURVE_SPEEDS.map(speedRowKey),
      CURVE_SPEEDS.indexOf(channels.display.ecgSpeed),
    ),
    valueRow(ROW_IDS.gain, GAIN_CHOICES.map(gainRowKey), GAIN_CHOICES.indexOf(gain), fixed),
    {
      id: ROW_IDS.filter,
      kind: "action",
      textKey: channels.display.filter20Hz
        ? "device.monitorC3.menu.filterOff"
        : "device.monitorC3.menu.filterOn",
    },
  ];
}

function unitKey(unit: Co2Unit): TranslationKey {
  return unit === "mmHg" ? "device.monitorC3.unit.mmHg" : "device.monitorC3.unit.kPa";
}

/** The unit row of the CO2 menus (C3-CO2-007, C3-CO2-013). */
function co2UnitRow(view: MenuView): ContextRow {
  return valueRow(
    ROW_IDS.unit,
    CO2_UNITS.map(unitKey),
    CO2_UNITS.indexOf(view.channels.display.co2Unit),
  );
}

/** The scale row of the CO2 menus: the scales of the current unit (C3-CO2-007, C3-CO2-013). */
function co2ScaleRow(view: MenuView): ContextRow {
  const { co2Unit, co2Scale } = view.channels.display;
  return valueRow(
    ROW_IDS.scale,
    SCALE_INDEXES.map((index) => scaleRowKey(co2Unit, index)),
    co2Scale,
  );
}

/** The CO2 curve context menu: `CO2`, the unit, the sweep and the scale (C3-CO2-007). */
function co2CurveRows(view: MenuView): readonly ContextRow[] {
  return [
    titleRow("device.monitorC3.curve.co2"),
    co2UnitRow(view),
    valueRow(
      ROW_IDS.sweep,
      CO2_SPEEDS.map(speedRowKey),
      CO2_SPEEDS.indexOf(view.channels.display.co2Speed),
    ),
    co2ScaleRow(view),
  ];
}

/** The pleth curve context menu: `Pleth` and the sweep (C3-SPO-013, OQ-607). */
function plethCurveRows(view: MenuView): readonly ContextRow[] {
  return [
    titleRow("device.monitorC3.curve.pleth"),
    valueRow(
      ROW_IDS.sweep,
      CURVE_SPEEDS.map(speedRowKey),
      CURVE_SPEEDS.indexOf(view.channels.display.plethSpeed),
    ),
  ];
}

function curveRows(field: FieldId, view: MenuView): readonly ContextRow[] | undefined {
  if (field === "curve1") {
    return ecgCurveRows("curve1", view);
  }
  if (field === "curve2") {
    return view.mode === "pacer" ? co2CurveRows(view) : ecgCurveRows("curve2", view);
  }
  if (field === "curve3") {
    return plethCurveRows(view);
  }
  return field === "curve4" ? co2CurveRows(view) : undefined;
}

const HR_ROWS: readonly ContextRow[] = [
  titleRow("device.monitorC3.field.hr"),
  ...ALARM_ROWS,
  alarmRow(ROW_IDS.vtVfAlarm, "device.monitorC3.menu.vtVfAlarmOn"),
];

const SPO2_ROWS: readonly ContextRow[] = [
  titleRow("device.monitorC3.field.spo2"),
  { id: ROW_IDS.fastAveraging, kind: "notice", textKey: "device.monitorC3.menu.fastAveraging" },
  {
    id: ROW_IDS.sensitivity,
    kind: "notice",
    textKey: "device.monitorC3.menu.sensNormal",
    jogSymbol: true,
  },
  ...ALARM_ROWS,
];

const PR_ROWS: readonly ContextRow[] = [titleRow("device.monitorC3.field.pr"), ...ALARM_ROWS];

/** The NIBP parameter context menu: `NIBP`, `Alarm ON`, `Autolimits`; no `Auto ON` and no `Start NIBP` row (C3-NBP-026, OQ-627). */
const NIBP_ROWS: readonly ContextRow[] = [titleRow("device.monitorC3.field.nibp"), ...ALARM_ROWS];

function parameterRows(field: FieldId, view: MenuView): readonly ContextRow[] | undefined {
  if (field === "parameter1") {
    return HR_ROWS;
  }
  if (field === "parameter2") {
    return SPO2_ROWS;
  }
  if (field === "parameter3") {
    return PR_ROWS;
  }
  if (field === "parameter4") {
    return NIBP_ROWS;
  }
  return field === "parameter5"
    ? [titleRow("device.monitorC3.field.co2"), co2UnitRow(view), co2ScaleRow(view), ...ALARM_ROWS]
    : undefined;
}

/**
 * The rows of the context menu of a field, top to bottom (04 "Menus and panels of this file"): the
 * curve menus of the ECG, pleth and CO2 curve fields and the parameter menus of HR, SpO2, PR, NIBP
 * and CO2. In the pacer view curve field 2 is the CO2 curve.
 *
 * @param field - The highlighted field.
 * @param view - The mode, the setup and the settings of the channels.
 * @returns The rows, or `undefined` for a field without a menu.
 */
export function contextRowsOf(field: FieldId, view: MenuView): readonly ContextRow[] | undefined {
  return curveRows(field, view) ?? parameterRows(field, view);
}
