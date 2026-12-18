import { AppHeader } from "../ui/AppHeader.js";
import { LanguageSwitch } from "../ui/LanguageSwitch.js";
import { ThemeToggle } from "../ui/ThemeToggle.js";

import type { Component } from "solid-js";

/**
 * The shared `AppHeader` in its `plain` variant (LL-01, LL-41): the ECG logo tile (decoration) and
 * "OpenResus" as text, not a heading, then the language select with the globe and the theme icon
 * button, both 44 px high at every width. There is no About button and no social link; About sits in
 * the bottom row of the page.
 */
export const LandingHeader: Component = () => {
  return (
    <AppHeader
      width="full"
      variant="plain"
      trailing={
        <>
          <LanguageSwitch variant="globe" />
          <ThemeToggle variant="icon" />
        </>
      }
    />
  );
};
