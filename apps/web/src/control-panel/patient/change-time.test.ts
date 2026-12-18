import { describe, expect, it } from "vitest";

import {
  CHANGE_TIME_STORAGE_KEY,
  ChangeTimeSchema,
  changeTimeFrom,
  changeTimeMinutes,
  changeTimeSeconds,
  isChangeTimeMs,
  isPresetChangeTime,
  parseChangeTimeMs,
  readChangeTimeMs,
  writeChangeTimeMs,
} from "./change-time.js";

import type { KeyValueStore } from "../../services/app-services.js";

/** A store that can also delete a key, as `localStorage` can. */
interface MemoryStore extends KeyValueStore {
  removeItem(key: string): void;
}

function memoryStore(initial: Readonly<Record<string, string>> = {}): MemoryStore {
  const values = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value);
    },
    removeItem: (key: string): void => {
      values.delete(key);
    },
  };
}

describe("change-time", () => {
  it("defaults to immediate and keeps a valid stored choice", () => {
    const store = memoryStore();
    expect(readChangeTimeMs(store)).toBe(0);
    writeChangeTimeMs(store, 30_000);
    expect(store.getItem(CHANGE_TIME_STORAGE_KEY)).toBe("30000");
    expect(readChangeTimeMs(store)).toBe(30_000);
  });

  it("MD-05 stores the choice under the v2 key", () => {
    expect(CHANGE_TIME_STORAGE_KEY).toBe("openresus.controlPanel.changeTime.v2");
  });

  it("MD-05 accepts whole 5 s steps from 0 to 3 600 000 ms and refuses the rest", () => {
    for (const ms of [0, 5_000, 90_000, 3_595_000, 3_600_000]) {
      expect(ChangeTimeSchema.safeParse(ms).success).toBe(true);
    }
    for (const ms of [-5_000, 3_605_000, 1, 4_999, 5_001, 2_500, 0.5, Number.NaN, "5000"]) {
      expect(ChangeTimeSchema.safeParse(ms).success).toBe(false);
    }
  });

  it("MD-05 reads a valid custom value and falls back to 0 for an invalid one", () => {
    const valid = memoryStore({ [CHANGE_TIME_STORAGE_KEY]: "90000" });
    expect(readChangeTimeMs(valid)).toBe(90_000);
    for (const raw of ["nope", "15", "3605000", "-5000", "", "1e3", "5000.5"]) {
      expect(readChangeTimeMs(memoryStore({ [CHANGE_TIME_STORAGE_KEY]: raw }))).toBe(0);
    }
  });

  it("MD-05 reads nothing but the v2 key: another key is ignored", () => {
    const store = memoryStore({ "openresus.controlPanel.changeTime.v1": "120000" });
    expect(readChangeTimeMs(store)).toBe(0);
    expect(store.getItem(CHANGE_TIME_STORAGE_KEY)).toBeNull();
  });

  it("treats invalid segmented values as immediate and knows the presets", () => {
    expect(parseChangeTimeMs("60000")).toBe(60_000);
    expect(parseChangeTimeMs("bad")).toBe(0);
    expect(isChangeTimeMs("0")).toBe(true);
    expect(isChangeTimeMs("120000")).toBe(true);
    expect(isChangeTimeMs("15")).toBe(false);
    expect(isChangeTimeMs("90000")).toBe(false);
    expect(isChangeTimeMs("custom")).toBe(false);
    expect(isPresetChangeTime(30_000)).toBe(true);
    expect(isPresetChangeTime(90_000)).toBe(false);
  });

  it("MD-05 splits and builds a change time from minutes and seconds", () => {
    expect(changeTimeMinutes(95_000)).toBe(1);
    expect(changeTimeSeconds(95_000)).toBe(35);
    expect(changeTimeFrom(1, 35)).toBe(95_000);
    expect(changeTimeFrom(0, 0)).toBe(0);
    expect(changeTimeFrom(60, 0)).toBe(3_600_000);
  });

  it("MD-05 builds nothing from a value that is not valid", () => {
    expect(changeTimeFrom(60, 5)).toBeUndefined();
    expect(changeTimeFrom(61, 0)).toBeUndefined();
    expect(changeTimeFrom(0, 3)).toBeUndefined();
    expect(changeTimeFrom(-1, 0)).toBeUndefined();
    expect(changeTimeFrom(0, 0.5)).toBeUndefined();
  });
});
