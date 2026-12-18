import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import {
  FIXED_INSTRUCTOR_TOKEN,
  FIXED_SESSION_CODE,
  FIXED_SESSION_ID,
} from "../support/fixed-secure-random.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

import type { Locator, Page } from "@playwright/test";

/** A window size in CSS px. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

const PHONE: WindowSize = { width: 390, height: 844 };
const LARGE: WindowSize = { width: 1920, height: 1080 };

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** `--header-height` in CSS px: the header of every app page (LS-01). */
const HEADER_HEIGHT_PX = 60;

/** The shared header of the page that is open now. */
function headerOf(page: Page): Locator {
  return page.locator('[data-region="header"]');
}

/**
 * Expects the header to be the shared one: 60 px high, nothing cut off, and spanning the window. The
 * header of the landing page sits in the margins of its page (LL-01, LL-03), so it passes
 * `spansWindow` as `false` and is only measured for its height.
 */
async function expectSharedHeader(page: Page, size: WindowSize, spansWindow = true): Promise<void> {
  const header = headerOf(page);
  await expect(header).toBeVisible();
  const box = await header.boundingBox();
  expect(box?.height).toBe(HEADER_HEIGHT_PX);
  if (spansWindow) {
    expect(box?.width).toBe(size.width);
  }
  const cut = await header.evaluate(
    (element): boolean => element.scrollWidth > element.clientWidth,
  );
  expect(cut).toBe(false);
}

/** A device page joins by the session code typed on the landing page, then the picker opens MonitorL15. */
async function joinByCode(page: Page): Promise<void> {
  await pinDeviceClient(page);
  const landing = new LandingPage(page);
  await landing.open();
  await page.getByLabel("Training code").fill(FIXED_SESSION_CODE.toLowerCase());
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByRole("link", { name: "MonitorL15" }).click();
  await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
}

/** Landing, "New training", the setup and the connection step; the header is checked on each. */
async function prepareSession(page: Page, size: WindowSize): Promise<PreparationPage> {
  const landing = new LandingPage(page);
  await landing.open();
  await expectSharedHeader(page, size, false);
  await page.getByRole("button", { name: "New training" }).click();
  const preparation = new PreparationPage(page);
  await expect(preparation.heading()).toBeVisible();
  // The setup shares the plain header of the landing page, which stands in the column of the page (SX-02).
  await expectSharedHeader(page, size, false);
  await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
  await preparation.leaveSubpage();
  return preparation;
}

/** CPR, a rhythm analysis, a pause and a resume with the dock; each is confirmed by the log of the session. */
async function runDock(panel: ControlPanelPage, instructor: InstructorConnection): Promise<void> {
  await panel.cpr().click();
  await expect.poll(() => instructor.eventsOfType("setFlags")).toHaveLength(1);
  await panel.analysis().click();
  await expect.poll(() => instructor.eventsOfType("rhythmAnalysed")).toHaveLength(1);
  await panel.timerButton(/^Pause run$/u).click();
  await expect.poll(() => instructor.eventsOfType("runPaused")).toHaveLength(1);
  await expect(panel.timer()).toHaveAttribute("data-state", "paused");
  await panel.timerButton(/^Resume run$/u).click();
  await expect.poll(() => instructor.eventsOfType("runResumed")).toHaveLength(1);
  await expect(panel.timer()).not.toHaveAttribute("data-state", "paused");
}

/** An event with the sheet of the dock and a mark in the panel "Tasks". */
async function recordAndMark(page: Page, instructor: InstructorConnection): Promise<void> {
  const sheet = new EventSheetPage(page);
  await sheet.open();
  await sheet.dose("Adrenaline 1 mg").click();
  await expect.poll(() => instructor.eventsOfType("recordEvent")).toHaveLength(1);
  await expect(sheet.dialog()).toBeHidden();
  const view = new ScenarioViewPage(page);
  await view.openPanel();
  await view.row("Start chest compressions and ventilation 30:2, not done").click();
  await expect.poll(() => instructor.eventsOfType("markCriterion")).toHaveLength(1);
  await new RunPage(page).closeTasks();
}

/** "More" > "End run" > "End", then the debriefing in the frame shows the run. */
async function endAndDebrief(
  page: Page,
  panel: ControlPanelPage,
  instructor: InstructorConnection,
): Promise<void> {
  await page.getByRole("button", { name: /More|Více/u }).click();
  await page.getByRole("menuitem", { name: /End run|Ukončit běh/u }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^(End|Ukončit)$/u })
    .click();
  await expect.poll(() => instructor.eventsOfType("endRun")).toHaveLength(1);
  await expect(panel.dock()).toBeHidden();
  const debriefing = new DebriefingPage(page);
  await debriefing.openFrame();
  await expect(debriefing.tile("adrenaline")).toContainText("1 dose");
  await expect(debriefing.tile("runLength")).toContainText("ended");
}

for (const size of [PHONE, LARGE]) {
  test.describe(`full run at ${String(size.width)} x ${String(size.height)}`, () => {
    test(`LS-01 landing, New training, setup, connection, a monitor joins, the run with CPR, analysis, pause, an event and a mark, and the Debriefing at ${String(size.width)} x ${String(size.height)}`, async ({
      page,
      context,
      serverControl,
    }) => {
      test.setTimeout(480_000);
      await page.setViewportSize(size);
      await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
      await serverControl.releaseFixedSession();
      const preparation = await prepareSession(page, size);

      // The MonitorL15 joins by the code typed on the landing page.
      const devicePage = await context.newPage();
      await joinByCode(devicePage);
      await expect(page.getByText("connected", { exact: true })).toHaveCount(1, {
        timeout: JOIN_TIMEOUT_MS,
      });

      const instructor = await InstructorConnection.join(
        {
          sessionId: FIXED_SESSION_ID,
          sessionCode: FIXED_SESSION_CODE,
          instructorToken: FIXED_INSTRUCTOR_TOKEN,
        },
        serverControl,
      );
      try {
        // The scenario is chosen over the protocol; the setup page is not under test here.
        await instructor.command(
          InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
        );
        await preparation.openControl().click();
        const panel = new ControlPanelPage(page);
        await expect(panel.content()).toBeVisible();
        await expectSharedHeader(page, size);
        await preparation.startRun().click();
        await expect.poll(() => instructor.eventsOfType("startRun")).toHaveLength(1);
        await runDock(panel, instructor);
        await recordAndMark(page, instructor);
        await endAndDebrief(page, panel, instructor);
        await expectSharedHeader(page, size);
      } finally {
        instructor.close();
        await devicePage.close();
      }
    });
  });
}
