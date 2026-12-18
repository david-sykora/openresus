import { describe, expect, it } from "vitest";

import {
  DEFAULT_DESK_MODE,
  DESK_MODE_STORAGE_KEY,
  readDeskMode,
  writeDeskMode,
} from "./desk-mode.js";

import type { KeyValueStore } from "../../services/app-services.js";

function memoryStore(initial: Readonly<Record<string, string>> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string): string | null => data.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      data.set(key, value);
    },
  };
}

describe("desk mode store (MX-53)", () => {
  it("MX-53 is stored in openresus.controlPanel.deskMode.v1 and defaults to now", () => {
    expect(DESK_MODE_STORAGE_KEY).toBe("openresus.controlPanel.deskMode.v1");
    expect(DEFAULT_DESK_MODE).toBe("now");
    expect(readDeskMode(memoryStore())).toBe("now");
  });

  it("MX-53 reads back what it wrote", () => {
    const store = memoryStore();
    writeDeskMode(store, "prepare");
    expect(store.getItem(DESK_MODE_STORAGE_KEY)).toBe("prepare");
    expect(readDeskMode(store)).toBe("prepare");
    writeDeskMode(store, "now");
    expect(readDeskMode(store)).toBe("now");
  });

  it.each([
    ["an unknown word", "later"],
    ["upper case", "PREPARE"],
    ["JSON text", '"prepare"'],
    ["an empty string", ""],
    ["a number", "1"],
  ])("MX-53 an invalid stored value (%s) is now", (_why, raw) => {
    expect(readDeskMode(memoryStore({ [DESK_MODE_STORAGE_KEY]: raw }))).toBe("now");
  });
});
