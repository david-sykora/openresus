import { ThemeNameSchema } from "./theme-name.js";

import type { KeyValueStore } from "../services/app-services.js";
import type { ThemeName } from "./theme-name.js";

/** `localStorage` key of the chosen colour theme. */
export const THEME_STORAGE_KEY = "openresus.theme";

/**
 * The theme the viewer chose.
 *
 * @param store - Where the choice is kept.
 * @returns `"light"` or `"dark"`; `undefined` ("no choice") when nothing is stored or the
 *   stored text is anything else.
 */
export function storedTheme(store: KeyValueStore): ThemeName | undefined {
  const parsed = ThemeNameSchema.safeParse(store.getItem(THEME_STORAGE_KEY));
  return parsed.success ? parsed.data : undefined;
}

/** Remembers `theme` as the viewer's choice, so the next page load uses it. */
export function rememberTheme(store: KeyValueStore, theme: ThemeName): void {
  store.setItem(THEME_STORAGE_KEY, theme);
}
