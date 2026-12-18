import { describe, expect, it } from "vitest";

import { THEME_STORAGE_KEY, rememberTheme, storedTheme } from "./theme-store.js";
import { RecordingStore } from "./theme.test-support.js";

describe("theme store", () => {
  it("keeps the choice under openresus.theme", () => {
    expect(THEME_STORAGE_KEY).toBe("openresus.theme");
  });

  it("reads a stored light and a stored dark choice", () => {
    const store = new RecordingStore();
    store.setItem(THEME_STORAGE_KEY, "light");
    expect(storedTheme(store)).toBe("light");
    store.setItem(THEME_STORAGE_KEY, "dark");
    expect(storedTheme(store)).toBe("dark");
  });

  it("reads no choice when nothing is stored", () => {
    expect(storedTheme(new RecordingStore())).toBeUndefined();
  });

  it.each(["", "Light", "DARK", "auto", " light", "light ", "1", "null", '"light"'])(
    "reads no choice for the invalid stored value %j",
    (value) => {
      const store = new RecordingStore();
      store.setItem(THEME_STORAGE_KEY, value);
      expect(storedTheme(store)).toBeUndefined();
    },
  );

  it("writes the choice as the plain word", () => {
    const store = new RecordingStore();
    rememberTheme(store, "light");
    expect(store.values.get(THEME_STORAGE_KEY)).toBe("light");
    rememberTheme(store, "dark");
    expect(store.values.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(storedTheme(store)).toBe("dark");
  });
});
