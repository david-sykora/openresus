import type { Page } from "@playwright/test";

/** The style that hides the round menu button of the device page, which belongs to the app and not to the monitor. */
const HIDE_MENU_CSS = '[data-testid="device-menu-button"] { display: none !important; }';

/**
 * Stores English as the language of a device page before it loads. The pages of the panel pictures
 * store the languages of their looks in the same browser, and the one set of device pictures is used
 * for every language.
 */
export async function useEnglish(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("openresus.locale", "en");
  });
}

/** Hides the menu button, so the picture shows the monitor only. */
export async function hideMenuButton(page: Page): Promise<void> {
  await page.addStyleTag({ content: HIDE_MENU_CSS });
}
