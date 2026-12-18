import { describe, expect, it } from "vitest";

import { LOCALE_STORAGE_KEY, rememberLocale, storedLocale } from "./locale-store.js";

import type { KeyValueStore } from "../services/app-services.js";

interface MemoryStore extends KeyValueStore {
  readonly values: Map<string, string>;
}

function memory(): MemoryStore {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value);
    },
  };
}

describe("stored locale", () => {
  it("ignores an empty store and an unknown tag", () => {
    const store = memory();
    expect(storedLocale(store, ["en", "cs"])).toBeUndefined();
    store.setItem(LOCALE_STORAGE_KEY, "de");
    expect(storedLocale(store, ["en", "cs"])).toBeUndefined();
  });

  it("remembers a catalogue locale", () => {
    const store = memory();
    rememberLocale(store, "cs");
    expect(storedLocale(store, ["en", "cs"])).toBe("cs");
    expect(store.values.get(LOCALE_STORAGE_KEY)).toBe("cs");
  });
});
