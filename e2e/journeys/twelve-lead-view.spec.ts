import { expect, test } from "../fixtures/test.js";
import { MODEL_NAME, TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

test.describe("shared 12-lead view", () => {
  test("TL-11 shows no button while the page has no record", async ({ page }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.open("empty");
    await expect(twelveLead.recordsButton()).toHaveCount(0);
    await expect(twelveLead.sheet()).toHaveCount(0);
  });

  test("TL-11 lists the newest record first and has no axe violation", async ({ page }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.open("list");
    await expect(twelveLead.recordsButton()).toHaveText("Records (2)");
    await expect(twelveLead.listRows()).toHaveText([
      `#2 · 09:46:51 · ${MODEL_NAME}`,
      `#1 · 09:41:07 · ${MODEL_NAME}`,
    ]);
    await expectNoAxeViolations(page);
  });

  test("TL-11 a row opens the sheet and closes the list", async ({ page }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.open("list");
    await twelveLead.listRow(1).click();
    await expect(twelveLead.sheet()).toBeVisible();
    await expect(twelveLead.list()).toHaveCount(0);
    expect(await twelveLead.headerText()).toContain("#1");
  });

  test("TL-03 the sheet has no axe violation, the close button closes it and Escape does too", async ({
    page,
  }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.open("sheet");
    await expect(twelveLead.sheet()).toBeVisible();
    await expectNoAxeViolations(page);
    expect(await twelveLead.headerText()).toBe(
      "12-lead ECG #2, HR 60/min, 25 mm/s, 10 mm/mV, 0.05–150 Hz, Acquired 09:46:51, Age 50 (default), male (default)",
    );
    await twelveLead.closeButton().click();
    await expect(twelveLead.sheet()).toHaveCount(0);
    await expect(twelveLead.recordsButton()).toBeFocused();

    await twelveLead.recordsButton().click();
    await twelveLead.listRow(2).click();
    await expect(twelveLead.sheet()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(twelveLead.sheet()).toHaveCount(0);
  });

  test("TL-11 Escape closes the list", async ({ page }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.open("list");
    await expect(twelveLead.list()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(twelveLead.list()).toHaveCount(0);
    await expect(twelveLead.recordsButton()).toBeVisible();
  });
});
