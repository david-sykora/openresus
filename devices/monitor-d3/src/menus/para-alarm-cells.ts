import type { TranslationKey } from "@openresus/i18n";

import { isAlarmRow } from "../alarm/alarm-defaults.js";
import {
  withDesatLimit,
  withLimit,
  withRowEnabled,
  withRowLevel,
} from "../alarm/alarm-settings-update.js";
import { DESAT_MIN_PERCENT, OFFERED_LEVELS, limitsOf } from "../alarm/alarm-settings.js";
import { desatBoundsOf, limitBoundsOf, ruleOf } from "../alarm/alarm-table.js";
import { entryOf } from "../lookup.js";
import { cellBoxOf, rowBarOf } from "./para-alarm-layout.js";
import { alarmSettingsEvent } from "./settings-events.js";

import type { AlarmLevel, ParaRowId } from "../alarm/alarm-catalogue.js";
import type { TableRowId } from "../alarm/alarm-table.js";
import type { DropDownItem, ItemPlace, MenuColumn, MenuItem, NumericItem } from "./menu-types.js";
import type { TableColumn } from "./para-alarm-layout.js";

/**
 * The cells of the `Para. Alarm` table (D3-ALM-185 to D3-ALM-193): each is an item of the one panel
 * engine, placed by its owner, with its page. A detent applies the next value at once (D3-ALM-007,
 * D3-ALM-189).
 */

export type CellColumn = TableColumn;

/** The order of the columns, which is also the focus order inside a row. */
export const COLUMNS: readonly CellColumn[] = ["onOff", "level", "record", "high", "low"];

const LEVEL_KEYS: Readonly<Record<AlarmLevel, TranslationKey>> = {
  high: "device.monitorD3.setup.choices.level.high",
  medium: "device.monitorD3.setup.choices.level.med",
  low: "device.monitorD3.setup.choices.level.low",
};

export const ROW_KEYS: Readonly<Record<TableRowId, TranslationKey>> = {
  hr: "device.monitorD3.menu.paraAlarm.rowHr",
  pr: "device.monitorD3.menu.paraAlarm.rowPr",
  spo2: "device.monitorD3.menu.paraAlarm.rowSpo2",
  desat: "device.monitorD3.menu.paraAlarm.rowDesat",
  nibpSys: "device.monitorD3.menu.paraAlarm.rowNibpSys",
  nibpMean: "device.monitorD3.menu.paraAlarm.rowNibpMean",
  nibpDia: "device.monitorD3.menu.paraAlarm.rowNibpDia",
  etco2: "device.monitorD3.menu.paraAlarm.rowEtco2",
  fico2: "device.monitorD3.menu.paraAlarm.rowFico2",
  awrr: "device.monitorD3.menu.paraAlarm.rowAwrr",
};

export const COLUMN_KEYS: Readonly<Record<CellColumn, TranslationKey>> = {
  onOff: "device.monitorD3.menu.paraAlarm.onOff",
  level: "device.monitorD3.menu.paraAlarm.level",
  record: "device.monitorD3.menu.paraAlarm.record",
  high: "device.monitorD3.menu.paraAlarm.high",
  low: "device.monitorD3.menu.paraAlarm.low",
};

const NONE_KEY: TranslationKey = "device.monitorD3.menu.paraAlarm.none";
const ON_KEY: TranslationKey = "device.monitorD3.menu.common.on";
const OFF_KEY: TranslationKey = "device.monitorD3.menu.common.off";

/** The alarm row whose settings a table row shows: `Desat` shows the `SpO2` row's switch and level (D3-ALM-193). */
function alarmRowOf(row: TableRowId): ParaRowId {
  return isAlarmRow(row) ? row : "spo2";
}

/** The column index of each cell column: the focus order inside a row. */
const COLUMN_INDEX: Readonly<Record<CellColumn, MenuColumn>> = {
  onOff: 0,
  level: 1,
  record: 2,
  high: 3,
  low: 4,
};

/** The fields every cell has: its place on its page, its page and that it has no label of its own. */
interface CellBase {
  readonly id: string;
  readonly column: MenuColumn;
  readonly row: number;
  readonly page: number;
  readonly place: ItemPlace;
  readonly bare: true;
  readonly label: TranslationKey;
}

/** What every cell has: where it lies, its page and that it has no label of its own. */
function cellBase(column: CellColumn, pageRow: number, page: number): CellBase {
  const box = cellBoxOf(pageRow, column);
  return {
    id: "",
    column: entryOf(COLUMN_INDEX, column),
    row: pageRow,
    page,
    place: { box, control: box, bar: rowBarOf(pageRow) },
    bare: true,
    label: entryOf(COLUMN_KEYS, column),
  };
}

/** The `On/Off` cell (D3-ALM-188): `On` or `Off`; the `Desat` row shows the `SpO2` switch, greyed (D3-ALM-193). */
function onOffCell(row: TableRowId, pageRow: number, page: number): NumericItem {
  const alarmRow = alarmRowOf(row);
  return {
    ...cellBase("onOff", pageRow, page),
    kind: "numeric",
    id: `${row}.onOff`,
    min: 0,
    max: 1,
    step: 1,
    applyAtEachDetent: true,
    current: (view) => (entryOf(view.settings.alarms.rows, alarmRow).enabled ? 1 : 0),
    valueKey: (value) => (value === 1 ? ON_KEY : OFF_KEY),
    apply: (view, value) =>
      alarmSettingsEvent(view, withRowEnabled(view.settings.alarms, alarmRow, value === 1)),
    ...(row === "desat" ? { disabled: () => true } : {}),
  };
}

/** The `Level` cell (D3-ALM-191): the levels the row offers; the `Desat` row shows `High`, greyed. */
function levelCell(row: TableRowId, pageRow: number, page: number): NumericItem {
  const alarmRow = alarmRowOf(row);
  const levels =
    row === "desat" ? OFFERED_LEVELS.hr.slice(0, 1) : entryOf(OFFERED_LEVELS, alarmRow);
  const levelAt = (value: number): AlarmLevel => levels.at(value) ?? "high";
  return {
    ...cellBase("level", pageRow, page),
    kind: "numeric",
    id: `${row}.level`,
    min: 0,
    max: levels.length - 1,
    step: 1,
    applyAtEachDetent: true,
    current: (view) =>
      row === "desat"
        ? 0
        : Math.max(levels.indexOf(entryOf(view.settings.alarms.rows, alarmRow).level), 0),
    valueKey: (value) => entryOf(LEVEL_KEYS, levelAt(value)),
    apply: (view, value) =>
      alarmSettingsEvent(view, withRowLevel(view.settings.alarms, alarmRow, levelAt(value))),
    ...(row === "desat" ? { disabled: () => true } : {}),
  };
}

/** The `Record` cell (D3-ALM-192): `Off`; a press shows the Not Implemented notice (MD-18). */
function recordCell(row: TableRowId, pageRow: number, page: number): DropDownItem {
  return {
    ...cellBase("record", pageRow, page),
    kind: "dropdown",
    id: `${row}.record`,
    notice: true,
    choices: [{ value: 0, label: OFF_KEY }],
    current: () => 0,
    apply: () => ({ type: "notice.show" }),
  };
}

/** A limit cell that shows `---`, greyed: the `High` of `Desat` and the `Low` of `FiCO2` (D3-ALM-193). */
function dashCell(
  row: TableRowId,
  column: "high" | "low",
  pageRow: number,
  page: number,
): NumericItem {
  return {
    ...cellBase(column, pageRow, page),
    kind: "numeric",
    id: `${row}.${column}`,
    min: 0,
    max: 0,
    step: 1,
    current: () => 0,
    valueKey: () => NONE_KEY,
    apply: (view) => alarmSettingsEvent(view, view.settings.alarms),
    disabled: () => true,
  };
}

/** The `High` or `Low` cell of an alarm row (D3-ALM-188, D3-ALM-190): an integer within its range and the gap. */
function limitCell(
  row: ParaRowId,
  side: "high" | "low",
  pageRow: number,
  page: number,
): NumericItem {
  const rule = ruleOf(row, "adult");
  return {
    ...cellBase(side, pageRow, page),
    kind: "numeric",
    id: `${row}.${side}`,
    min: rule.lowMin,
    max: rule.highMax,
    step: 1,
    applyAtEachDetent: true,
    bounds: (view) => limitBoundsOf(view.settings.alarms, row, view.settings.category, side),
    current: (view): number => {
      const limits = limitsOf(view.settings.alarms, row, view.settings.category);
      return side === "high" ? limits.high : (limits.low ?? limits.high);
    },
    apply: (view, value) =>
      alarmSettingsEvent(
        view,
        withLimit(view.settings.alarms, row, view.settings.category, side, value),
      ),
  };
}

/** The `Low` cell of `Desat`: the only editable cell of the row, within 50 % and the `SpO2` high limit minus 1 (D3-ALM-193, D3-ALM-044). */
function desatLowCell(pageRow: number, page: number): NumericItem {
  return {
    ...cellBase("low", pageRow, page),
    kind: "numeric",
    id: "desat.low",
    min: DESAT_MIN_PERCENT,
    max: 99,
    step: 1,
    applyAtEachDetent: true,
    bounds: (view) => desatBoundsOf(view.settings.alarms, view.settings.category),
    current: (view) =>
      view.settings.category === "adult"
        ? view.settings.alarms.spo2Desat.adu
        : view.settings.alarms.spo2Desat.ped,
    apply: (view, value) =>
      alarmSettingsEvent(view, withDesatLimit(view.settings.alarms, view.settings.category, value)),
  };
}

/** The `High` cell of a row: `---` for `Desat`. */
function highCellOf(row: TableRowId, pageRow: number, page: number): NumericItem {
  return isAlarmRow(row)
    ? limitCell(row, "high", pageRow, page)
    : dashCell(row, "high", pageRow, page);
}

/** The `Low` cell of a row: the desaturation limit for `Desat`, `---` for `FiCO2` (D3-ALM-193). */
function lowCellOf(row: TableRowId, pageRow: number, page: number): NumericItem {
  if (!isAlarmRow(row)) {
    return desatLowCell(pageRow, page);
  }
  return row === "fico2"
    ? dashCell(row, "low", pageRow, page)
    : limitCell(row, "low", pageRow, page);
}

/** The five cells of a row. */
export function rowCells(row: TableRowId, pageRow: number, page: number): readonly MenuItem[] {
  return [
    onOffCell(row, pageRow, page),
    levelCell(row, pageRow, page),
    recordCell(row, pageRow, page),
    highCellOf(row, pageRow, page),
    lowCellOf(row, pageRow, page),
  ];
}
