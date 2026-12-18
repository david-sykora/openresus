import { expect, test } from "../fixtures/test.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TwelveLeadState } from "../pages/twelve-lead.page.js";

const FULL_HD_WIDTH = 1920;
const FULL_HD_HEIGHT = 1080;
const BASELINE_PREFIX = "twelve-lead";

test.beforeEach(() => {
  requireVisualContainer();
});

/** Opens a state of the developer route at 1920 x 1080 and waits until the stage is at scale 1. */
async function openSettled(twelveLead: TwelveLeadPage, state: TwelveLeadState): Promise<void> {
  await twelveLead.resize(FULL_HD_WIDTH, FULL_HD_HEIGHT);
  await twelveLead.open(state);
  // The stage is scaled after the first resize notification; capture only the settled page.
  await expect.poll(async () => twelveLead.stageScale()).toBe(1);
}

test("TL-11 the device page without a record matches the baseline", async ({ page }) => {
  const twelveLead = new TwelveLeadPage(page);
  await openSettled(twelveLead, "empty");
  await expect(twelveLead.recordsButton()).toHaveCount(0);
  await expectScreenshot(page, "empty", BASELINE_PREFIX);
});

test("TL-11 the list of two records matches the baseline", async ({ page }) => {
  const twelveLead = new TwelveLeadPage(page);
  await openSettled(twelveLead, "list");
  await expect(twelveLead.listRows()).toHaveCount(2);
  await expectScreenshot(page, "list", BASELINE_PREFIX);
});

test("TL-03 the sheet of the second record matches the baseline", async ({ page }) => {
  const twelveLead = new TwelveLeadPage(page);
  await openSettled(twelveLead, "sheet");
  await expect(twelveLead.sheet()).toBeVisible();
  await expectScreenshot(page, "sheet", BASELINE_PREFIX);
});
