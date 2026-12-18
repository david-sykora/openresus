import { useTranslator } from "../../i18n/translator-context.js";
import { AppHeader } from "../../ui/AppHeader.js";
import { LanguageSwitch } from "../../ui/LanguageSwitch.js";
import { ThemeToggle } from "../../ui/ThemeToggle.js";

import type { Component } from "solid-js";

/**
 * The header of the setup screen and of the full-page states of its route (SX-02, SX-14, SX-54):
 * the shared `AppHeader` in its `plain` variant, with the logo tile (LL-41) and the name
 * "OpenResus" as one link to the landing page, named "OpenResus – home", the language select with
 * the globe and the 44 px theme button at every width. The link does not end the training. The code
 * pill, the 700 px theme toggle and the menu are not in it; "More" is in the title row.
 */
export const SetupHeader: Component = () => {
  const { t } = useTranslator();
  return (
    <AppHeader
      width="full"
      variant="plain"
      home={{ href: "/", label: t("controlPanel.preparation.homeLink") }}
      trailing={
        <>
          <LanguageSwitch variant="globe" />
          <ThemeToggle variant="icon" />
        </>
      }
    />
  );
};
