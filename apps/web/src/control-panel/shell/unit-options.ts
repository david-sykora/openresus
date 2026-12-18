import type { Translator } from "@openresus/i18n";

import type { Units } from "./units-store.js";

/** One unit a row of the units offers. */
export interface UnitOption {
  /** The stored value. */
  readonly value: string;
  /** The visible label. */
  readonly label: string;
}

/**
 * The units a row offers, in the words of the catalogue: mmHg or kPa for EtCO2 and blood pressure, °C
 * or °F for the body temperature (PV-10). The units dialog of the run screen and the units of the
 * setup page (SX-42) share them.
 *
 * @param t - The page translator.
 * @param id - Which unit.
 */
export function unitOptions(t: Translator["t"], id: keyof Units): readonly UnitOption[] {
  switch (id) {
    case "etco2":
    case "bloodPressure":
      return [
        { value: "mmHg", label: t("controlPanel.shell.mmHg") },
        { value: "kPa", label: t("controlPanel.shell.kPa") },
      ];
    case "temperature":
      return [
        { value: "C", label: t("controlPanel.shell.celsius") },
        { value: "F", label: t("controlPanel.shell.fahrenheit") },
      ];
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

/**
 * The change one row makes: the value is one of the row's options, so anything else is ignored.
 *
 * @param id - The row.
 * @param value - The chosen option.
 */
export function unitChange(id: keyof Units, value: string): Partial<Units> {
  switch (id) {
    case "etco2":
      return value === "kPa" || value === "mmHg" ? { etco2: value } : {};
    case "temperature":
      return value === "C" || value === "F" ? { temperature: value } : {};
    case "bloodPressure":
      return value === "kPa" || value === "mmHg" ? { bloodPressure: value } : {};
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}
