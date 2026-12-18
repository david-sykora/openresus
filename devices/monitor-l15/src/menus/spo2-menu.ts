import { createMenuState } from "@openresus/device-sdk";
import type { MenuDefinition, MenuState, MenuValue } from "@openresus/device-sdk";

import type { Spo2Averaging, Spo2Parameter, Spo2Sensitivity } from "../monitoring/index.js";

/** The IDs of the rows of the SpO2 area menu (SC-074). */
export const SPO2_ROWS = {
  parameter: "parameter",
  volume: "volume",
  sensitivity: "sensitivity",
  averaging: "averaging",
} as const;

/** The values the SpO2 area menu shows when it opens. */
export interface Spo2MenuValues {
  /** The parameter the SpO2 area shows now (OQ-356). */
  readonly parameter: Spo2Parameter;
  /** `SpO2 Volume`, 0 to 10. */
  readonly volume: number;
  readonly sensitivity: Spo2Sensitivity;
  readonly averagingS: Spo2Averaging;
}

/** The averaging times of the `Averaging Time` row in the order of the list (L15-SPO-006). */
export const SPO2_AVERAGING_ORDER: readonly Spo2Averaging[] = [4, 8, 12, 16];

/**
 * The SpO2 area menu `SpO2_COHb_MetHb` (SC-074, L15-SPO-006): the rows in the order of the
 * specification, opening on `Parameter`. `SpO2 Volume` is a value bar, the others drop-downs.
 */
export const SPO2_MENU: MenuDefinition = {
  id: "spo2",
  titleKey: "device.monitorL15.menu.spo2.title",
  items: [
    {
      id: SPO2_ROWS.parameter,
      kind: "valueChoice",
      labelKey: "device.monitorL15.menu.spo2.row.parameter",
      choices: [
        { value: "spo2", labelKey: "device.monitorL15.menu.spo2.value.spo2" },
        { value: "cohb", labelKey: "device.monitorL15.menu.spo2.value.cohb" },
        { value: "methb", labelKey: "device.monitorL15.menu.spo2.value.methb" },
      ],
      initialValue: "spo2",
    },
    {
      id: SPO2_ROWS.volume,
      kind: "numericRange",
      labelKey: "device.monitorL15.menu.spo2.row.spo2Volume",
      min: 0,
      max: 10,
      step: 1,
      initialValue: 0,
      applyLive: true,
    },
    {
      id: SPO2_ROWS.sensitivity,
      kind: "valueChoice",
      labelKey: "device.monitorL15.menu.spo2.row.sensitivity",
      choices: [
        { value: "normal", labelKey: "device.monitorL15.menu.spo2.value.normal" },
        { value: "high", labelKey: "device.monitorL15.menu.spo2.value.high" },
      ],
      initialValue: "normal",
    },
    {
      id: SPO2_ROWS.averaging,
      kind: "valueChoice",
      labelKey: "device.monitorL15.menu.spo2.row.averagingTime",
      choices: SPO2_AVERAGING_ORDER.map((seconds) => ({
        value: String(seconds),
        labelKey: "device.monitorL15.menu.spo2.value.seconds",
      })),
      initialValue: "8",
    },
  ],
  initialIndex: 0,
};

/**
 * The SpO2 area menu with the values in force.
 *
 * @param values - What the SpO2 module is set to.
 * @returns The open menu state with `Parameter` highlighted.
 */
export function spo2MenuState(values: Spo2MenuValues): MenuState {
  return createMenuState(
    SPO2_MENU,
    new Map<string, MenuValue>([
      [SPO2_ROWS.parameter, values.parameter],
      [SPO2_ROWS.volume, values.volume],
      [SPO2_ROWS.sensitivity, values.sensitivity],
      [SPO2_ROWS.averaging, String(values.averagingS)],
    ]),
  );
}

/** The `Parameter` row chose what the SpO2 area shows (SP10). */
export interface Spo2ParameterSelection {
  readonly row: "parameter";
  readonly parameter: Spo2Parameter;
}

/** The `SpO2 Volume` row changed (SP16). */
export interface Spo2VolumeSelection {
  readonly row: "volume";
  readonly volume: number;
}

/** The `Sensitivity` row chose a value (SP16). */
export interface Spo2SensitivitySelection {
  readonly row: "sensitivity";
  readonly sensitivity: Spo2Sensitivity;
}

/** The `Averaging Time` row chose a value (SP16). */
export interface Spo2AveragingSelection {
  readonly row: "averaging";
  readonly averagingS: Spo2Averaging;
}

/** What a select intent of the SpO2 area menu sets. */
export type Spo2Selection =
  Spo2ParameterSelection | Spo2VolumeSelection | Spo2SensitivitySelection | Spo2AveragingSelection;

function parameterOf(value: MenuValue | undefined): Spo2Parameter | undefined {
  return value === "spo2" || value === "cohb" || value === "methb" ? value : undefined;
}

function sensitivityOf(value: MenuValue | undefined): Spo2Sensitivity | undefined {
  return value === "normal" || value === "high" ? value : undefined;
}

function averagingOf(value: MenuValue | undefined): Spo2Averaging | undefined {
  return SPO2_AVERAGING_ORDER.find((seconds) => String(seconds) === value);
}

function volumeOf(value: MenuValue | undefined): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10
    ? value
    : undefined;
}

/**
 * Reads what a select intent of the SpO2 area menu sets.
 *
 * @param address - The address of the row.
 * @param value - The value of the intent.
 * @returns The setting; `undefined` for another row or a value the row does not allow.
 */
export function spo2SelectionOf(
  address: string,
  value: MenuValue | undefined,
): Spo2Selection | undefined {
  switch (address) {
    case SPO2_ROWS.parameter: {
      const parameter = parameterOf(value);
      return parameter === undefined ? undefined : { row: "parameter", parameter };
    }
    case SPO2_ROWS.volume: {
      const volume = volumeOf(value);
      return volume === undefined ? undefined : { row: "volume", volume };
    }
    case SPO2_ROWS.sensitivity: {
      const sensitivity = sensitivityOf(value);
      return sensitivity === undefined ? undefined : { row: "sensitivity", sensitivity };
    }
    case SPO2_ROWS.averaging: {
      const averagingS = averagingOf(value);
      return averagingS === undefined ? undefined : { row: "averaging", averagingS };
    }
    default:
      return undefined;
  }
}

/**
 * Whether a selection closes the whole menu: `COHb` and `MetHb` close the list and show the box
 * of the area (SP10).
 *
 * @param selection - What the intent set.
 * @returns `true` for a parameter other than SpO2.
 */
export function spo2SelectionClosesMenu(selection: Spo2Selection): boolean {
  return selection.row === "parameter" && selection.parameter !== "spo2";
}
