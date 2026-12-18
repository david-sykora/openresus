import { createMenuState } from "@openresus/device-sdk";
import type { MenuDefinition, MenuState, MenuValue } from "@openresus/device-sdk";

import type { Co2Scale } from "../monitoring/index.js";

/** The ID of the row of the CO2 area menu (SC-078). */
export const CO2_SCALE_ROW = "scale";

/** The entries of the `Scale` row in the order of the list (L15-CO2-003). */
export const CO2_SCALE_ORDER: readonly Co2Scale[] = ["autoscale", 20, 50, 100];

/**
 * The CO2 area menu (SC-078, L15-CO2-003, OQ-125): a label / value list with the single row
 * `Scale`, a drop-down of `Autoscale` and the spans 0-20, 0-50 and 0-100 (UI25, CO10).
 */
export const CO2_MENU: MenuDefinition = {
  id: "co2",
  titleKey: "device.monitorL15.menu.co2.title",
  items: [
    {
      id: CO2_SCALE_ROW,
      kind: "valueChoice",
      labelKey: "device.monitorL15.menu.co2.row.scale",
      choices: CO2_SCALE_ORDER.map((scale) => ({
        value: String(scale),
        labelKey:
          scale === "autoscale"
            ? "device.monitorL15.menu.co2.value.autoscale"
            : "device.monitorL15.menu.co2.value.range",
      })),
      initialValue: "autoscale",
    },
  ],
  initialIndex: 0,
};

/**
 * The CO2 area menu with the scale in force.
 *
 * @param scale - The scale of the CO2 channel.
 * @returns The open menu state with `Scale` highlighted.
 */
export function co2MenuState(scale: Co2Scale): MenuState {
  return createMenuState(CO2_MENU, new Map<string, MenuValue>([[CO2_SCALE_ROW, String(scale)]]));
}

/**
 * Reads the scale a select intent of the CO2 area menu chose.
 *
 * @param address - The address of the row.
 * @param value - The value of the intent.
 * @returns The scale; `undefined` for another row or a value the row does not allow.
 */
export function co2ScaleOf(address: string, value: MenuValue | undefined): Co2Scale | undefined {
  return address === CO2_SCALE_ROW
    ? CO2_SCALE_ORDER.find((entry) => String(entry) === value)
    : undefined;
}
