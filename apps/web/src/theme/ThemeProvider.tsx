import { createSignal, untrack } from "solid-js";

import { createMediaQuery } from "../ui/media-query.js";
import { PREFERS_LIGHT_QUERY, resolveTheme } from "./resolve-theme.js";
import { ThemeContext } from "./theme-choice.js";
import { rememberTheme, storedTheme } from "./theme-store.js";

import type { LandingServices } from "../services/app-services.js";
import type { ThemeName } from "./theme-name.js";
import type { ParentComponent } from "solid-js";

/** Props of {@link ThemeProvider}. */
export interface ThemeProviderProps {
  /** Source of `matchMedia` and of the key/value store that keeps the choice. */
  readonly services: LandingServices;
}

/**
 * Provides the viewer's theme: the stored choice, else the operating system's
 * preference, which is followed while the viewer has not chosen.
 */
export const ThemeProvider: ParentComponent<ThemeProviderProps> = (props) => {
  // The services are fixed for the life of the app.
  const services = untrack(() => props.services);
  const [choice, setChoice] = createSignal(storedTheme(services.localStore));
  const prefersLight = createMediaQuery(services, PREFERS_LIGHT_QUERY);
  const setTheme = (theme: ThemeName): void => {
    setChoice(theme);
    rememberTheme(services.localStore, theme);
  };
  return (
    <ThemeContext.Provider
      value={{ theme: () => resolveTheme(choice(), prefersLight()), setTheme }}
    >
      {props.children}
    </ThemeContext.Provider>
  );
};
