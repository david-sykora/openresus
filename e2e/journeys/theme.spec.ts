import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** How long a device join and its first screen may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The target size of a control, in CSS pixels. */
const MIN_TARGET_PX = 44;

/** `--color-bg` of each theme. */
const BACKGROUNDS: Readonly<Record<ThemeName, string>> = { light: "#f3f5f7", dark: "#111417" };

/** The ring of the paper controls of the landing page and the setup: the text colour of the theme (LL-15). */
function inkRing(name: ThemeName): string {
  return name === "light" ? "rgb(17, 17, 17)" : "rgb(241, 243, 245)";
}

const THEMES: readonly ThemeName[] = ["light", "dark"];

async function startFromLanding(page: Page, advance: () => Promise<void>): Promise<void> {
  await advance();
  await new LandingPage(page).open();
  await page.getByRole("button", { name: "New training" }).click();
  await expect(new PreparationPage(page).heading()).toBeVisible();
}

test.describe("theme", () => {
  test("the landing page follows the emulated light colour scheme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const theme = new ThemePage(page);
    await new LandingPage(page).open();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    expect(await theme.token("--color-bg")).toBe(BACKGROUNDS.light);
    await expect(theme.toggleToDark()).toBeVisible();
  });

  test("the landing page follows the emulated dark colour scheme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const theme = new ThemePage(page);
    await new LandingPage(page).open();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    expect(await theme.token("--color-bg")).toBe(BACKGROUNDS.dark);
    await expect(theme.toggleToLight()).toBeVisible();
  });

  test("a stored choice wins over the colour scheme and a bad value is ignored", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const theme = new ThemePage(page);
    const landing = new LandingPage(page);
    await landing.open();
    await theme.storeNow("light");
    await page.reload();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    await page.evaluate((): void => {
      localStorage.setItem("openresus.theme", "sepia");
    });
    await page.reload();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
  });

  test("DS-12 a light landing page and setup page lead to a light control panel", async ({
    page,
    serverControl,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const theme = new ThemePage(page);
    await startFromLanding(page, async () => {
      await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
      await serverControl.releaseFixedSession();
    });
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    const preparation = new PreparationPage(page);
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    await preparation.openControl().click();
    await expect(preparation.startRun()).toBeVisible();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    expect(await theme.token("--color-bg")).toBe(BACKGROUNDS.light);
  });

  test("MP-20 the participant's picker follows a light viewer and its toggle switches it, a device page opened from it is dark at once, and the gallery follows the viewer", async ({
    page,
    session,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await pinDeviceClient(page);
    const theme = new ThemePage(page);
    await page.goto(`/d/${session.sessionCode}`);
    await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    expect(await theme.token("--color-paper")).toBe("#fff");
    await theme.toggleToDark().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    expect(await theme.token("--color-paper")).toBe("#0e1013");
    expect(await theme.stored()).toBe("dark");
    await theme.toggleToLight().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    // Every value `data-theme` takes from now on is recorded, so a light frame of the device would show.
    await page.evaluate((): void => {
      const root = document.documentElement;
      new MutationObserver(() => {
        root.dataset["seenThemes"] =
          `${root.dataset["seenThemes"] ?? ""}${root.dataset["theme"] ?? ""},`;
      }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    });
    await page.getByRole("link", { name: "MonitorL15" }).click();
    await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    expect(
      await page.evaluate((): string => document.documentElement.dataset["seenThemes"] ?? ""),
    ).toBe("dark,");
    await page.goto("/dev/ui");
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
  });

  test("the toggle is at least 44 px and its choice survives a reload", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const theme = new ThemePage(page);
    await new LandingPage(page).open();
    for (const size of [COMPACT, LARGE]) {
      await page.setViewportSize(size);
      const box = await theme.toggle().boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    }
    await theme.toggleToDark().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await expect(theme.toggleToLight()).toBeVisible();
    expect(await theme.stored()).toBe("dark");
    await page.reload();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await theme.toggleToLight().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    expect(await theme.stored()).toBe("light");
    await page.reload();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
  });

  test("the toggle of the setup page switches the theme and the landing page keeps it", async ({
    page,
    session,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const theme = new ThemePage(page);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    const box = await theme.toggleToDark().boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    await theme.toggleToDark().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await preparation.homeLink().click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await expect(theme.toggleToLight()).toBeVisible();
  });

  for (const name of THEMES) {
    test(`the landing page has no WCAG violations and a visible focus ring in the ${name} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: name });
      const theme = new ThemePage(page);
      await page.setViewportSize(COMPACT);
      await new LandingPage(page).open();
      await expect(theme.root()).toHaveAttribute("data-theme", name);
      await expectNoAxeViolations(page);
      await page.setViewportSize(LARGE);
      await expectNoAxeViolations(page);
      await theme.toggle().focus();
      await expect(theme.toggle()).toHaveCSS("outline-color", inkRing(name));
      await expect(theme.toggle()).not.toHaveCSS("outline-style", "none");
      await expect(theme.toggle()).toHaveCSS("outline-width", "3px");
    });

    test(`the setup screen has no WCAG violations and a visible ink focus ring in the ${name} theme`, async ({
      page,
      session,
    }) => {
      await page.emulateMedia({ colorScheme: name });
      const theme = new ThemePage(page);
      await page.setViewportSize(COMPACT);
      await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
      const preparation = new PreparationPage(page);
      await expect(preparation.heading()).toBeVisible();
      await expect(theme.root()).toHaveAttribute("data-theme", name);
      await expectNoAxeViolations(page);
      await theme.toggle().focus();
      await expect(theme.toggle()).toHaveCSS("outline-color", inkRing(name));
      await expect(theme.toggle()).not.toHaveCSS("outline-style", "none");
      await expectNoAxeViolations(page);
      await page.setViewportSize(LARGE);
      await expectNoAxeViolations(page);
    });
  }
});
