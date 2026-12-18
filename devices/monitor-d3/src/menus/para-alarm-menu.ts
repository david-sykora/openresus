import { withDefaultRows, isAlarmRow } from "../alarm/alarm-defaults.js";
import { ROWS_PER_PAGE, TABLE_ROWS } from "../alarm/alarm-table.js";
import { entryOf } from "../lookup.js";
import { runItem } from "./menu-items.js";
import { COLUMNS, COLUMN_KEYS, ROW_KEYS, rowCells } from "./para-alarm-cells.js";
import {
  ARROW_DOWN_BOX,
  ARROW_UP_BOX,
  AUTO_LIMITS_BOX,
  DEFAULTS_BOX,
  PREV_NEXT_BOX,
  PREV_NEXT_BUTTON,
  TABLE_COLUMN_CENTRES,
  TABLE_HEADER_CAP_TOP,
  TABLE_HEADING_FIT,
  TABLE_LABEL_X,
  TABLE_NAME_FIT,
  rowBarOf,
} from "./para-alarm-layout.js";
import { alarmSettingsEvent } from "./settings-events.js";

import type { TableRowId, TableSource } from "../alarm/alarm-table.js";
import type { Box } from "../screen/layout.js";
import type {
  ButtonItem,
  MenuColumn,
  MenuDefinition,
  MenuId,
  MenuItem,
  MenuView,
  StaticText,
} from "./menu-types.js";

/** The menus of the table: from `Alarm Setup` (all rows) and from each parameter menu (its own rows, D3-ALM-186). */
export const PARA_ALARM_MENU = "paraAlarm";
export const PARA_ALARM_ECG_MENU = "paraAlarmEcg";
export const PARA_ALARM_PR_MENU = "paraAlarmPr";
export const PARA_ALARM_SPO2_MENU = "paraAlarmSpo2";
export const PARA_ALARM_NIBP_MENU = "paraAlarmNibp";
export const PARA_ALARM_CO2_MENU = "paraAlarmCo2";

/** The row of the controls under the table: the focus comes after the cells (D3-ALM-185). */
const CONTROL_ROW = ROWS_PER_PAGE;

/** The two arrows (`Prev/Next`): the up arrow one page back, the down arrow one page forward, no wrap (D3-ALM-187). */
function arrowItem(id: string, delta: -1 | 1, column: MenuColumn, box: Box): ButtonItem {
  return {
    kind: "button",
    id,
    column,
    row: CONTROL_ROW,
    label:
      id === "pageUp"
        ? "device.monitorD3.menu.paraAlarm.pageUp"
        : "device.monitorD3.menu.paraAlarm.pageDown",
    action: { type: "page", delta },
    glyph: delta === -1 ? "up" : "down",
    place: { box },
  };
}

/** `Auto Limits` and `Defaults`, placed in the control row. */
function controlButtons(rows: readonly TableRowId[]): readonly MenuItem[] {
  const alarmRows = rows.filter(isAlarmRow);
  return [
    {
      ...runItem(
        "autoLimits",
        2,
        CONTROL_ROW,
        "device.monitorD3.menu.paraAlarm.autoLimits",
        () => ({
          events: [{ type: "alarm.autoLimits", rows: alarmRows }],
          then: "stay",
        }),
      ),
      place: { box: AUTO_LIMITS_BOX },
      centred: true,
    },
    {
      ...runItem(
        "defaults",
        3,
        CONTROL_ROW,
        "device.monitorD3.menu.paraAlarm.defaults",
        (view) => ({
          events: [
            alarmSettingsEvent(
              view,
              withDefaultRows(
                view.settings.alarms,
                view.profile.alarms,
                view.settings.category,
                rows,
              ),
            ),
          ],
          then: "stay",
        }),
      ),
      place: { box: DEFAULTS_BOX },
      centred: true,
    },
  ];
}

/** The centre of the label `Prev/Next` between the arrow parts and the width it may take (UI-34). */
const PREV_NEXT_CENTRE_X = (PREV_NEXT_BOX.left + PREV_NEXT_BOX.right + 1) / 2;
const PREV_NEXT_FIT = PREV_NEXT_BOX.right - PREV_NEXT_BOX.left + 1 - 6;

/** The headings, the names of the rows of the page and `Prev/Next` (D3-ALM-217): `Parameter` starts at x 68, the other headings are centred on their column. */
function staticsOf(rows: readonly TableRowId[], page: number): readonly StaticText[] {
  const headings = [
    {
      key: "device.monitorD3.menu.paraAlarm.parameter" as const,
      x: TABLE_LABEL_X,
      fit: TABLE_NAME_FIT,
    },
    ...COLUMNS.map((column) => ({
      key: entryOf(COLUMN_KEYS, column),
      x: entryOf(TABLE_COLUMN_CENTRES, column),
      anchor: "middle" as const,
      fit: TABLE_HEADING_FIT,
    })),
  ].map((heading): StaticText => ({ ...heading, capTop: TABLE_HEADER_CAP_TOP }));
  const names = rows
    .slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE)
    .map((row, pageRow): StaticText => ({
      key: entryOf(ROW_KEYS, row),
      x: TABLE_LABEL_X,
      box: rowBarOf(pageRow),
      row: pageRow,
      fit: TABLE_NAME_FIT,
    }));
  return [
    ...headings,
    ...names,
    {
      key: "device.monitorD3.menu.paraAlarm.prevNext",
      x: PREV_NEXT_CENTRE_X,
      box: PREV_NEXT_BOX,
      anchor: "middle",
      fit: PREV_NEXT_FIT,
    },
  ];
}

/** The definition of one opening of the table. */
function tableDefinition(id: MenuId, source: TableSource): MenuDefinition {
  const rows = entryOf(TABLE_ROWS, source);
  const pages = Math.ceil(rows.length / ROWS_PER_PAGE);
  const cells = rows.flatMap((row, index) =>
    rowCells(row, index % ROWS_PER_PAGE, Math.floor(index / ROWS_PER_PAGE)),
  );
  return {
    id,
    titleKey: "device.monitorD3.menu.paraAlarm.title",
    footer: "previousExit",
    order: "rows",
    pages,
    items: [
      ...cells,
      arrowItem("pageUp", -1, 0, ARROW_UP_BOX),
      arrowItem("pageDown", 1, 1, ARROW_DOWN_BOX),
      ...controlButtons(rows),
    ],
    statics: (_view: MenuView, page: number) => staticsOf(rows, page),
    frames: [PREV_NEXT_BUTTON],
  };
}

/** `Para. Alarm` from `Alarm Setup`: every row, five pages of two rows (D3-ALM-185, D3-ALM-186). */
export const PARA_ALARM_DEFINITION: MenuDefinition = tableDefinition(PARA_ALARM_MENU, "all");
/** `Para. Alarm` from `ECG Setup`: the `HR` row. */
export const PARA_ALARM_ECG_DEFINITION: MenuDefinition = tableDefinition(
  PARA_ALARM_ECG_MENU,
  "ecg",
);
/** `Para. Alarm` from `PR Setup`: the `PR` row. */
export const PARA_ALARM_PR_DEFINITION: MenuDefinition = tableDefinition(PARA_ALARM_PR_MENU, "pr");
/** `Para. Alarm` from `SpO2 Setup`: the `SpO2` and `Desat` rows. */
export const PARA_ALARM_SPO2_DEFINITION: MenuDefinition = tableDefinition(
  PARA_ALARM_SPO2_MENU,
  "spo2",
);
/** `Para. Alarm` from `NIBP Setup`: the three NIBP rows. */
export const PARA_ALARM_NIBP_DEFINITION: MenuDefinition = tableDefinition(
  PARA_ALARM_NIBP_MENU,
  "nibp",
);
/** `Para. Alarm` from `CO2 Setup`: the `EtCO2`, `FiCO2` and `awRR` rows. */
export const PARA_ALARM_CO2_DEFINITION: MenuDefinition = tableDefinition(
  PARA_ALARM_CO2_MENU,
  "co2",
);
