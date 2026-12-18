import { createMenuState } from "@openresus/device-sdk";
import type { MenuDefinition, MenuState, MenuValue } from "@openresus/device-sdk";

import type { InitialPressure, NibpInterval } from "../machine/nibp-context.js";

/** The IDs of the rows of the NIBP area menu (SC-075). */
export const NIBP_ROWS = {
  start: "start",
  interval: "interval",
  initialPressure: "initialPressure",
} as const;

/** The entries of the `Interval` row in the order of the list: `Off`, then `60 min` down to `2 min` (L15-NBP-005). */
export const NIBP_INTERVAL_ORDER: readonly NibpInterval[] = ["off", 60, 30, 15, 10, 5, 3, 2];

/** The entries of the `Initial Pressure` row: `180 mmHg` down to `80 mmHg` in steps of 20 (L15-NBP-005). */
export const NIBP_PRESSURE_ORDER: readonly InitialPressure[] = [180, 160, 140, 120, 100, 80];

/** The values the NIBP area menu shows when it opens. */
export interface NibpMenuValues {
  readonly interval: NibpInterval;
  readonly initialPressureMmHg: InitialPressure;
}

/**
 * The NIBP area menu (SC-075, L15-NBP-005): `Start` is an action row that starts a measurement and
 * leaves the menu open (UI20); `Interval` and `Initial Pressure` open a drop-down (UI21).
 */
export const NIBP_MENU: MenuDefinition = {
  id: "nibp",
  titleKey: "device.monitorL15.menu.nibp.title",
  items: [
    { id: NIBP_ROWS.start, kind: "action", labelKey: "device.monitorL15.menu.nibp.row.start" },
    {
      id: NIBP_ROWS.interval,
      kind: "valueChoice",
      labelKey: "device.monitorL15.menu.nibp.row.interval",
      choices: NIBP_INTERVAL_ORDER.map((minutes) => ({
        value: String(minutes),
        labelKey:
          minutes === "off"
            ? "device.monitorL15.menu.nibp.value.off"
            : "device.monitorL15.menu.nibp.value.minutes",
      })),
      initialValue: "off",
    },
    {
      id: NIBP_ROWS.initialPressure,
      kind: "valueChoice",
      labelKey: "device.monitorL15.menu.nibp.row.initialPressure",
      choices: NIBP_PRESSURE_ORDER.map((mmHg) => ({
        value: String(mmHg),
        labelKey: "device.monitorL15.menu.nibp.value.pressure",
      })),
      initialValue: "160",
    },
  ],
  initialIndex: 0,
};

/**
 * The NIBP area menu with the values in force.
 *
 * @param values - The interval and the initial pressure of the NIBP module.
 * @returns The open menu state with `Start` highlighted.
 */
export function nibpMenuState(values: NibpMenuValues): MenuState {
  return createMenuState(
    NIBP_MENU,
    new Map<string, MenuValue>([
      [NIBP_ROWS.interval, String(values.interval)],
      [NIBP_ROWS.initialPressure, String(values.initialPressureMmHg)],
    ]),
  );
}

/** The `Start` row was pressed (UI20). */
export interface NibpStartSelection {
  readonly row: "start";
}

/** The `Interval` row chose a value (UI21, NB10, NB11). */
export interface NibpIntervalSelection {
  readonly row: "interval";
  readonly minutes: NibpInterval;
}

/** The `Initial Pressure` row chose a value (UI21, NB13). */
export interface NibpPressureSelection {
  readonly row: "initialPressure";
  readonly mmHg: InitialPressure;
}

/** What a select intent of the NIBP area menu does. */
export type NibpSelection = NibpStartSelection | NibpIntervalSelection | NibpPressureSelection;

/**
 * Reads what a select intent of the NIBP area menu does.
 *
 * @param address - The address of the row.
 * @param value - The value of the intent.
 * @returns The selection; `undefined` for another row or a value the row does not allow.
 */
export function nibpSelectionOf(
  address: string,
  value: MenuValue | undefined,
): NibpSelection | undefined {
  switch (address) {
    case NIBP_ROWS.start:
      return { row: "start" };
    case NIBP_ROWS.interval: {
      const minutes = NIBP_INTERVAL_ORDER.find((entry) => String(entry) === value);
      return minutes === undefined ? undefined : { row: "interval", minutes };
    }
    case NIBP_ROWS.initialPressure: {
      const mmHg = NIBP_PRESSURE_ORDER.find((entry) => String(entry) === value);
      return mmHg === undefined ? undefined : { row: "initialPressure", mmHg };
    }
    default:
      return undefined;
  }
}
