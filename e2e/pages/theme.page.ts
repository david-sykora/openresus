import type { Locator, Page } from "@playwright/test";

/** One of the two colour themes. */
export type ThemeName = "light" | "dark";

/** The colour theme of the landing page and the session setup page. */
export class ThemePage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Stores `theme` as the viewer's choice before the page loads, for a baseline. */
  public async useStored(theme: ThemeName): Promise<void> {
    await this.page.addInitScript((value: string) => {
      localStorage.setItem("openresus.theme", value);
    }, theme);
  }

  /** Stores `theme` as the viewer's choice in the page that is open now. */
  public async storeNow(theme: ThemeName): Promise<void> {
    await this.page.evaluate((value: string): void => {
      localStorage.setItem("openresus.theme", value);
    }, theme);
  }

  /** What the page has stored under `openresus.theme`, or `null`. */
  public async stored(): Promise<string | null> {
    return this.page.evaluate((): string | null => localStorage.getItem("openresus.theme"));
  }

  /** The theme toggle of the page header, whichever way it points, in English or Czech. */
  public toggle(): Locator {
    return this.page.getByRole("button", {
      name: /^(Switch to (dark|light) mode|Přepnout na (tmavý|světlý) režim)$/u,
    });
  }

  /** The toggle while the theme is light (a moon icon), in English or Czech. */
  public toggleToDark(): Locator {
    return this.page.getByRole("button", {
      name: /^(Switch to dark mode|Přepnout na tmavý režim|Перемкнути на темний режим)$/u,
    });
  }

  /** The toggle while the theme is dark (a sun icon), in English or Czech. */
  public toggleToLight(): Locator {
    return this.page.getByRole("button", {
      name: /^(Switch to light mode|Přepnout na světlý režim|Перемкнути на світлий режим)$/u,
    });
  }

  /** The `<html>` element, whose `data-theme` selects the token set. */
  public root(): Locator {
    return this.page.locator("html");
  }

  /** The value of a custom property on `<html>`, for example `--color-bg`. */
  public async token(name: string): Promise<string> {
    return this.page.evaluate(
      (property: string): string =>
        getComputedStyle(document.documentElement).getPropertyValue(property).trim(),
      name,
    );
  }
}
