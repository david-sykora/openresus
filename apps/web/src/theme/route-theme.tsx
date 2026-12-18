import { createEffect } from "solid-js";

import { useThemeChoice } from "./theme-choice.js";

import type { ThemeName } from "./theme-name.js";
import type { Component } from "solid-js";

/**
 * Which theme a route shows. `viewer` is the viewer's theme (every app route); `dark` is the dark
 * theme whatever the viewer chose (the device routes, DS-12).
 */
export type RouteThemeScope = "viewer" | "dark";

/** Sets `data-theme` on the document element, where the token sets of `tokens.css` switch. */
export function applyDocumentTheme(theme: ThemeName): void {
  document.documentElement.setAttribute("data-theme", theme);
}

/**
 * Applies the theme of a route while the calling component is mounted. Call it while
 * a route component is setting up.
 */
export function useRouteTheme(scope: RouteThemeScope): void {
  const choice = useThemeChoice();
  createEffect(() => {
    applyDocumentTheme(scope === "viewer" ? choice.theme() : "dark");
  });
}

/**
 * The route component `Page` with the theme of `scope` applied while it is mounted.
 *
 * @param scope - Which theme the route shows.
 * @param Page - The route component.
 */
export function withRouteTheme(scope: RouteThemeScope, Page: Component): Component {
  return () => {
    useRouteTheme(scope);
    return <Page />;
  };
}
