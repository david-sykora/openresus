import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_UNITS,
  UNITS_STORAGE_KEY,
  createUnitsStore,
  readUnits,
  writeUnits,
} from "./units-store.js";

import type { KeyValueStore } from "../../services/app-services.js";

/** A store that can delete, like the browser's. */
function memoryStore(initial: Readonly<Record<string, string>> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string): string | null => data.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      data.set(key, value);
    },
    removeItem: (key: string): void => {
      data.delete(key);
    },
  };
}

describe("units store", () => {
  it("PV-10 defaults to mmHg, °C and mmHg and keeps all three in one key", () => {
    const store = memoryStore();
    expect(readUnits(store)).toEqual({ etco2: "mmHg", temperature: "C", bloodPressure: "mmHg" });
    expect(UNITS_STORAGE_KEY).toBe("openresus.controlPanel.units.v1");
  });

  it("PV-10 reads back what it wrote", () => {
    const store = memoryStore();
    writeUnits(store, { etco2: "kPa", temperature: "F", bloodPressure: "kPa" });
    expect(readUnits(store)).toEqual({ etco2: "kPa", temperature: "F", bloodPressure: "kPa" });
  });

  it("PV-10 reads nothing but its own key: another key is ignored", () => {
    const store = memoryStore({ "openresus.controlPanel.etco2Unit.v1": "kPa" });
    expect(readUnits(store)).toEqual(DEFAULT_UNITS);
    expect(store.getItem("openresus.controlPanel.etco2Unit.v1")).toBe("kPa");
    expect(store.getItem(UNITS_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ["is not JSON", "{"],
    [
      "has an unknown unit",
      JSON.stringify({ etco2: "bar", temperature: "C", bloodPressure: "mmHg" }),
    ],
    ["lacks a field", JSON.stringify({ etco2: "kPa" })],
    ["has an extra field", JSON.stringify({ ...DEFAULT_UNITS, pulse: "bpm" })],
  ])("PV-10 falls back to the defaults for a stored value that %s", (_why, raw) => {
    expect(readUnits(memoryStore({ [UNITS_STORAGE_KEY]: raw }))).toEqual(DEFAULT_UNITS);
  });

  it("PV-10 changes one unit at once for every reader and keeps the others", () => {
    const store = memoryStore();
    createRoot((dispose) => {
      const units = createUnitsStore(store);
      const seen: string[] = [];
      expect(units.units().temperature).toBe("C");
      units.update({ temperature: "F" });
      seen.push(units.units().temperature);
      units.update({ bloodPressure: "kPa" });
      expect(units.units()).toEqual({ etco2: "mmHg", temperature: "F", bloodPressure: "kPa" });
      expect(seen).toEqual(["F"]);
      dispose();
    });
    expect(readUnits(store)).toEqual({ etco2: "mmHg", temperature: "F", bloodPressure: "kPa" });
  });
});
