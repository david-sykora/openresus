import { expect, test } from "../fixtures/test.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { advanceToQuietFrame } from "../support/l15-quiet-frame.js";
import {
  PROMPT_OPEN_MS,
  SETTLE_MS,
  bootOnTwelveLeadCable,
  setCable,
  setNoiseFlags,
} from "../support/twelve-lead-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { Page } from "@playwright/test";

/** The age the baseline "twelve-lead-age-value" shows: the first detent shows 50, 12 more give 62. */
const AGE_YEARS = 62;

test.beforeEach(requireVisualContainer);

/** A booted device on the 12-lead cable with sinus rhythm. */
async function startScene(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode);
  await bootOnTwelveLeadCable(device, session.instructor);
  return device;
}

/** Presses 12-LEAD and lets the age prompt open. */
async function openAgePrompt(device: MonitorL15Page): Promise<void> {
  await device.press("12-LEAD");
  await device.advance(PROMPT_OPEN_MS + SETTLE_MS);
  await expect(device.menuPanel()).toContainText("Enter Patient Age");
}

test.describe("MonitorL15 12-lead screens at a frozen session time", () => {
  test("L15-L12-003 SC-150 the age prompt with the value cell ---", async ({ page, session }) => {
    const device = await startScene(page, session);
    await openAgePrompt(device);
    await advanceToQuietFrame(device);
    await expect(device.twelveLeadPrompt()).toHaveCount(1);
    await expect(device.twelveLeadPromptValue()).toHaveText("---");
    await expectScreenshot(page, "twelve-lead-age-prompt");
  });

  test("L15-L12-003 SC-150 the age prompt after the dial was turned to 62", async ({
    page,
    session,
  }) => {
    const device = await startScene(page, session);
    await openAgePrompt(device);
    await device.turnDial(AGE_YEARS - 50 + 1);
    await advanceToQuietFrame(device);
    await expect(device.twelveLeadPromptValue()).toHaveText(String(AGE_YEARS));
    await expectScreenshot(page, "twelve-lead-age-value");
  });

  test("L15-L12-003 SC-151 the sex prompt with the cell widened to Female", async ({
    page,
    session,
  }) => {
    const device = await startScene(page, session);
    await openAgePrompt(device);
    await device.pressDial();
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Indicate Patient Sex");
    await device.turnDial(1);
    await advanceToQuietFrame(device);
    await expect(device.twelveLeadPromptValue()).toHaveText("Female");
    await expectScreenshot(page, "twelve-lead-sex-prompt");
  });

  test("L15-L12-004 SC-281 Acquiring 12-Lead in the status row, channel 1 unchanged", async ({
    page,
    session,
  }) => {
    const device = await startScene(page, session);
    await openAgePrompt(device);
    await device.pressDial();
    await device.advance(SETTLE_MS);
    await device.pressDial();
    await device.advance(SETTLE_MS);
    await expect(device.messageArea()).toContainText("Acquiring 12-Lead");
    await advanceToQuietFrame(device);
    await expect(device.menuPanel()).toHaveCount(0);
    await expectScreenshot(page, "twelve-lead-acquiring");
  });

  test("L15-L12-005 SC-283 Noisy data! Press 12-LEAD to accept while the patient moves", async ({
    page,
    session,
  }) => {
    const device = await startScene(page, session);
    await openAgePrompt(device);
    await device.pressDial();
    await device.advance(SETTLE_MS);
    await device.pressDial();
    await device.advance(SETTLE_MS);
    await setNoiseFlags(session.instructor, { motion: true });
    await expect(device.messageArea()).toContainText("Noisy data! Press 12-LEAD to accept");
    await advanceToQuietFrame(device);
    await expectScreenshot(page, "twelve-lead-noisy");
  });

  test("L15-L12-002 SC-286 Connect Chest Leads with the 5-wire cable", async ({
    page,
    session,
  }) => {
    const device = await startScene(page, session);
    await setCable(session.instructor, "limb5");
    await device.advance(SETTLE_MS);
    await device.press("12-LEAD");
    await expect(device.messageArea()).toContainText("Connect Chest Leads");
    await advanceToQuietFrame(device);
    await expect(device.messageArea()).toContainText("Connect Chest Leads");
    await expectScreenshot(page, "twelve-lead-connect-chest-leads");
  });
});
