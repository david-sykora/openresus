import type { ThemeName } from "./theme-name.js";

/** The media query that tells whether the operating system asks for a light theme. */
export const PREFERS_LIGHT_QUERY = "(prefers-color-scheme: light)";

/**
 * The theme to show: the viewer's choice if there is one, otherwise the operating
 * system's preference.
 *
 * @param choice - The stored choice, or `undefined` when the viewer has not chosen.
 * @param prefersLight - Whether {@link PREFERS_LIGHT_QUERY} matches.
 */
export function resolveTheme(choice: ThemeName | undefined, prefersLight: boolean): ThemeName {
  if (choice !== undefined) {
    return choice;
  }
  return prefersLight ? "light" : "dark";
}
