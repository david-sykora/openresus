import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DevUiPage } from "../pages/dev-ui.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

import type { ThemeName } from "../pages/theme.page.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** The height of a `--control-md` control, in CSS pixels (DS-04). */
const CONTROL_MD_PX = 44;

const THEMES: readonly ThemeName[] = ["light", "dark"];

/** The part of a bounding box that the checks read. */
interface SizedBox {
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The bounding box of a locator that is on the page. */
async function boxOf(locator: Locator): Promise<SizedBox> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box");
  }
  return box;
}

/** The variants for the control panel (CR-05, CR-20) in the gallery. */
async function expectPanelVariants(page: Page): Promise<void> {
  // A switch with an icon and a coloured hint, a row with a tappable value, a note and a footer, a
  // card with a hidden title.
  const probe = page.getByRole("switch", { name: "SpO2 probe" });
  await expect(probe).toBeVisible();
  await expect(page.getByText("connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Pacing" })).toBeVisible();
  const tapValue = page.getByRole("button", { name: "Heart rate, type a value" });
  await expect(tapValue).toHaveText("124");
  await expect(page.getByText("above the rhythm range (max 100)")).toBeVisible();
  // The footer of the row sits inside its box, under the value.
  const footer = await boxOf(page.getByRole("button", { name: "Back to automatic" }));
  const value = await boxOf(tapValue);
  expect(footer.y).toBeGreaterThan(value.y + value.height);
  const hidden = page.getByRole("region", { name: "Card with a hidden title" });
  await expect(hidden).toContainText("The title is only the name of the card for a screen reader.");
  // The heading is there for a screen reader and is not drawn.
  const box = await boxOf(hidden.getByRole("heading"));
  expect(box.width * box.height).toBeLessThanOrEqual(1);
}

test.describe("design system", () => {
  test("DS-04 a 44 px control measures 44 px at 1180 and at 1920 and the root stays 16 px", async ({
    page,
  }) => {
    await new DevUiPage(page).open();
    const back = page.getByRole("button", { name: "Back", exact: true });
    for (const size of [COMPACT, LARGE]) {
      await page.setViewportSize(size);
      const box = await back.boundingBox();
      expect(box?.height).toBe(CONTROL_MD_PX);
      const rootFont = await page.evaluate(
        (): string => getComputedStyle(document.documentElement).fontSize,
      );
      expect(rootFont).toBe("16px");
    }
  });

  test("the gallery follows the viewer's theme and its header toggle switches it", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const theme = new ThemePage(page);
    await new DevUiPage(page).open();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    expect(await theme.token("--color-bg")).toBe("#f3f5f7");
    await theme.toggleToDark().click();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    expect(await theme.token("--color-bg")).toBe("#111417");
    await page.reload();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
  });

  test("the design system section shows the swatches, radii, type scale, controls, card, rows and switches", async ({
    page,
  }) => {
    await new DevUiPage(page).open();
    await expect(page.getByRole("heading", { name: "Design system", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dark colour set" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Light colour set" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Radii" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Type scale" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Start run", exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Selection" })).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Compact" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Value" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Devices", level: 3 })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Mains power" })).toBeChecked();
    await expect(page.getByRole("switch", { name: "Sound" })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: "Alarm limits" })).toBeDisabled();
    await expectPanelVariants(page);
    // The other sections of the gallery.
    await expect(page.getByRole("heading", { name: "Buttons", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Overlays", level: 2 })).toBeVisible();
  });

  test("PV-04 the gallery shows the item cards: chosen with the accent edge, plain, and an empty slot dashed, with the icon button", async ({
    page,
  }) => {
    await new DevUiPage(page).open();
    await expect(page.getByRole("heading", { name: "Item cards", level: 2 })).toBeVisible();
    const chosen = page.locator('[role="group"][data-selected="true"]');
    await expect(chosen).toHaveCount(1);
    await expect(chosen).toHaveCSS("border-top-style", "solid");
    await expect(chosen.getByText("Controlling")).toBeVisible();
    const settings = chosen.getByRole("button", { name: "Monitor settings" });
    const gear = await boxOf(settings);
    expect(gear.width).toBe(CONTROL_MD_PX);
    expect(gear.height).toBe(CONTROL_MD_PX);
    const empty = page.locator('[role="group"][data-empty="true"]');
    await expect(empty).toHaveCSS("border-top-style", "dashed");
    await expect(empty).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const plain = page.getByRole("group", { name: "MonitorC3", exact: true });
    await expect(plain).toHaveCSS("border-top-style", "solid");
    expect(
      await plain.evaluate((element): string => getComputedStyle(element).borderTopColor),
    ).not.toBe(
      await chosen.evaluate((element): string => getComputedStyle(element).borderTopColor),
    );
  });

  test("a switch toggles with the keyboard and keeps a visible focus ring", async ({ page }) => {
    await new DevUiPage(page).open();
    const toggle = page.getByRole("switch", { name: "Sound" });
    await toggle.focus();
    await expect(toggle).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Space");
    await expect(toggle).toBeChecked();
    const box = await toggle.boundingBox();
    expect(box?.width).toBe(52);
    expect(box?.height).toBe(30);
  });

  test("the compact segmented control is 36 px high", async ({ page }) => {
    await new DevUiPage(page).open();
    const box = await page.getByRole("radiogroup", { name: "Compact" }).boundingBox();
    expect(box?.height).toBe(36);
  });

  for (const name of THEMES) {
    test(`the gallery has no WCAG violations in the ${name} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: name });
      const theme = new ThemePage(page);
      await page.setViewportSize(COMPACT);
      await new DevUiPage(page).open();
      await expect(theme.root()).toHaveAttribute("data-theme", name);
      await expectNoAxeViolations(page);
      await page.setViewportSize(LARGE);
      await expectNoAxeViolations(page);
    });

    test(`DS-12 the control panel run view follows a ${name} viewer`, async ({ page, session }) => {
      await page.emulateMedia({ colorScheme: name });
      const theme = new ThemePage(page);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      await expect(theme.root()).toHaveAttribute("data-theme", name);
    });
  }

  test("DS-12 MP-20 the device pages stay dark for a light viewer and the picker follows it", async ({
    page,
    session,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const theme = new ThemePage(page);
    await page.goto(`/d/${session.sessionCode}`);
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    await page.goto(`/d/${session.sessionCode}/monitor-l15`);
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await page.goto("/dev/layout/monitor-l15");
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
  });

  test("DS-12 the theme follows the viewer from the control panel to the gallery", async ({
    page,
    session,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const theme = new ThemePage(page);
    await theme.useStored("light");
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
    await new DevUiPage(page).open();
    await expect(theme.root()).toHaveAttribute("data-theme", "light");
  });
});
