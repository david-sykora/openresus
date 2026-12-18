import { createContext, createSignal, useContext } from "solid-js";
import { z } from "zod";

import type { KeyValueStore } from "../../services/app-services.js";
import type { Accessor } from "solid-js";

/** Storage key of the units this browser shows (PV-10). */
export const UNITS_STORAGE_KEY = "openresus.controlPanel.units.v1";

const Etco2UnitSchema = z.enum(["mmHg", "kPa"]);
const TemperatureUnitSchema = z.enum(["C", "F"]);
const PressureUnitSchema = z.enum(["mmHg", "kPa"]);

const UnitsSchema = z.strictObject({
  etco2: Etco2UnitSchema,
  temperature: TemperatureUnitSchema,
  bloodPressure: PressureUnitSchema,
});

/** The EtCO2 unit this browser shows. */
export type Etco2Unit = z.infer<typeof Etco2UnitSchema>;

/** The body temperature unit this browser shows. */
export type TemperatureUnit = z.infer<typeof TemperatureUnitSchema>;

/** The blood pressure unit this browser shows (NIBP). */
export type PressureUnit = z.infer<typeof PressureUnitSchema>;

/** The units of the control panel; the stored values stay mmHg and °C (PV-10). */
export type Units = z.infer<typeof UnitsSchema>;

/** The units of a browser that chose none. */
export const DEFAULT_UNITS: Units = { etco2: "mmHg", temperature: "C", bloodPressure: "mmHg" };

/**
 * Reads the units of this browser. A missing or invalid value is the defaults.
 *
 * @param store - Browser local store.
 */
export function readUnits(store: KeyValueStore): Units {
  const raw = store.getItem(UNITS_STORAGE_KEY);
  if (raw === null) {
    return DEFAULT_UNITS;
  }
  try {
    const parsed = UnitsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_UNITS;
  } catch {
    // The stored text is not JSON: the defaults apply until the next change writes valid units.
    return DEFAULT_UNITS;
  }
}

/**
 * Writes the units for this browser.
 *
 * @param store - Browser local store.
 * @param units - The units to keep.
 */
export function writeUnits(store: KeyValueStore, units: Units): void {
  store.setItem(UNITS_STORAGE_KEY, JSON.stringify(units));
}

/** The units as a signal: a change shows at once in every reader (PV-10). */
export interface UnitsStore {
  readonly units: Accessor<Units>;
  /** Changes some of the units and keeps them in this browser. */
  readonly update: (change: Partial<Units>) => void;
}

/**
 * The reactive units of this browser.
 *
 * @param store - Browser local store.
 */
export function createUnitsStore(store: KeyValueStore): UnitsStore {
  const [units, setUnits] = createSignal(readUnits(store));
  return {
    units,
    update: (change): void => {
      const next: Units = { ...units(), ...change };
      setUnits(next);
      writeUnits(store, next);
    },
  };
}

/** Units that never change, for a view shown outside the control panel. */
export const FIXED_UNITS: UnitsStore = {
  units: (): Units => DEFAULT_UNITS,
  update: (): void => undefined,
};

/** The units of the nearest control panel. */
export const UnitsContext = createContext<UnitsStore>(FIXED_UNITS);

/** Returns the units of the nearest control panel. */
export function useUnits(): UnitsStore {
  return useContext(UnitsContext);
}
