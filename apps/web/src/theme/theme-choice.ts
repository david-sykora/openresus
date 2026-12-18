import { createContext, useContext } from "solid-js";

import type { ThemeName } from "./theme-name.js";
import type { Accessor } from "solid-js";

/** The viewer's theme and the way to change it. The choice is stored by the provider. */
export interface ThemeChoice {
  /** The theme the landing page and the session setup page show. */
  readonly theme: Accessor<ThemeName>;
  /** Applies `theme` at once and stores it as the viewer's choice. */
  readonly setTheme: (theme: ThemeName) => void;
}

const fallback: ThemeChoice = {
  theme: () => "dark",
  setTheme: () => {
    // Components rendered outside the app root keep the dark theme.
  },
};

/** The theme choice. Dark, and a no-op setter, until the app root provides one. */
export const ThemeContext = createContext<ThemeChoice>(fallback);

/** Returns the theme choice of the nearest provider. */
export function useThemeChoice(): ThemeChoice {
  return useContext(ThemeContext);
}
