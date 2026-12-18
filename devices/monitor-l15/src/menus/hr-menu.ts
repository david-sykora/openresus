import { createMenuState } from "@openresus/device-sdk";
import type { MenuDefinition, MenuState, MenuValue } from "@openresus/device-sdk";

/** The ID of the row of the HR area menu (SC-072). */
export const QRS_VOLUME_ROW = "qrsVolume";

/** The highest step of the QRS volume bar: 11 steps, 0 to 10 (L15-ECG-008). */
export const QRS_VOLUME_MAX = 10;

/**
 * The HR area menu (SC-072, L15-ECG-008, OQ-188): the single row `QRS Volume` as a value bar of
 * 11 steps. A press starts the edit, a turn changes the volume at once (UI18) and a press
 * ends the edit.
 */
export const HR_MENU: MenuDefinition = {
  id: "hr",
  titleKey: "device.monitorL15.menu.hr.title",
  items: [
    {
      id: QRS_VOLUME_ROW,
      kind: "numericRange",
      labelKey: "device.monitorL15.menu.hr.row.qrsVolume",
      min: 0,
      max: QRS_VOLUME_MAX,
      step: 1,
      initialValue: 0,
      applyLive: true,
    },
  ],
  initialIndex: 0,
};

/**
 * The HR area menu with the volume in force.
 *
 * @param qrsVolume - The QRS volume of the device, 0 to 10.
 * @returns The open menu state with `QRS Volume` highlighted.
 */
export function hrMenuState(qrsVolume: number): MenuState {
  return createMenuState(HR_MENU, new Map<string, MenuValue>([[QRS_VOLUME_ROW, qrsVolume]]));
}

/**
 * Reads the volume a select intent of the HR area menu carries.
 *
 * @param address - The address of the row.
 * @param value - The value of the intent.
 * @returns The volume; `undefined` for another row or a value that is no step.
 */
export function qrsVolumeOf(address: string, value: MenuValue | undefined): number | undefined {
  const isStep =
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= QRS_VOLUME_MAX;
  return address === QRS_VOLUME_ROW && isStep ? value : undefined;
}
