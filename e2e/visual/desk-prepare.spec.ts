import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Page } from "@playwright/test";

/** The phone width of the control panel. */
const PHONE_SIZE = { width: 390, height: 844 } as const;

test.beforeEach(() => {
  requireVisualContainer();
});

/**
 * Opens the run screen in Czech at a size with the clock paused, chooses "Prepare and send" and
 * drafts HR 120 and NIBP 110/70 two drafts over a patient with 80 and 120/80.
 */
async function openWithTwoDrafts(
  page: Page,
  session: TestSession,
  size: AppScreenshotSize,
): Promise<PatientTabPage> {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(size);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.chooseMode("prepare");
  await patient.draftBy("TF", "120");
  await patient.draftPressure("110", "70", "TK");
  await expect(patient.draftBar()).toContainText("2 neodeslané změny");
  return patient;
}

test("MX-53 MX-54 MX-55 MX-56 desk-prepare baseline: Prepare and send with two drafts, warn frames on HR and NIBP with 'now 80' and 'now 120/80', the bar with Discard changes and Send", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await openWithTwoDrafts(page, session, APP_SCREENSHOT_SIZES.compact);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-prepare", APP_SCREENSHOT_SIZES.compact);
});

test("MX-119 MX-55 desk-prepare-trend baseline: a draft of HR 120 on a channel whose trend runs to 150 stands at the draft in the warn frame, with the marker at the target of the trend", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command({
    type: "setVitals",
    vitals: { hr: 150 },
    transitionMs: 60_000,
  });
  await serverControl.advanceClock(12_000);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.chooseMode("prepare");
  await patient.draftBy("TF", "120");
  await expect(patient.draftBar()).toContainText("1 neodeslaná změna");
  await expect(patient.faderTarget("TF")).toHaveCount(1);
  await expect(patient.slider("TF /min")).toHaveAttribute("aria-valuenow", "120");
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-prepare-trend", APP_SCREENSHOT_SIZES.compact);
});

test("MX-55 MX-56 desk-prepare baseline at 1920 x 1080: the same with wider channels", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await openWithTwoDrafts(page, session, APP_SCREENSHOT_SIZES.large);
  await page.mouse.move(900, 4);
  await expectAppScreenshot(page, "desk-prepare", APP_SCREENSHOT_SIZES.large);
});

test("MX-58 desk-prepare-switch baseline: the dialog 'You have unsent changes' with Cancel, Discard and Send over the desk", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openWithTwoDrafts(page, session, APP_SCREENSHOT_SIZES.compact);
  await patient.modeOption("now").click();
  await expect(patient.switchDialog()).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-prepare-switch", APP_SCREENSHOT_SIZES.compact);
});

test("MX-55 MX-56 desk-prepare-phone baseline: at 390 x 844 the rows of HR and NIBP have a warn frame and the bar has the count cut, Cancel and Send", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openWithTwoDrafts(page, session, PHONE_SIZE);
  await patient.vitalsCard().evaluate((card) => {
    card.scrollIntoView({ block: "start" });
  });
  await expect(patient.slider("Diastolický tlak mmHg")).toBeVisible();
  await page.mouse.move(380, 4);
  await expectAppScreenshot(page, "desk-prepare-phone", PHONE_SIZE);
});

test("MX-57 MX-60 desk-prepare-notice baseline: after a change of the rhythm the drafts are gone and a neutral toast above the dock says why", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openWithTwoDrafts(page, session, APP_SCREENSHOT_SIZES.compact);
  await session.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus-tachycardia"),
  });
  await serverControl.advanceClock(PATIENT_TICK_MS);
  await expect(patient.discardNotice()).toHaveText("Neodeslané změny zahozeny: změnil se rytmus.");
  await expect(patient.draftBar()).toBeHidden();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-prepare-notice", APP_SCREENSHOT_SIZES.compact);
});
