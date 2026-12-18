import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import {
  FIXED_INSTRUCTOR_TOKEN,
  FIXED_SESSION_CODE,
  FIXED_SESSION_ID,
} from "../support/fixed-secure-random.js";
import { FullRunSteps } from "../support/full-run-steps.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** A device page joins by the session code typed on the landing page. */
async function joinByCode(page: Page): Promise<void> {
  await pinDeviceClient(page);
  const landing = new LandingPage(page);
  await landing.open();
  await page.getByLabel("Training code").fill(FIXED_SESSION_CODE.toLowerCase());
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByRole("link", { name: "MonitorL15" }).click();
  await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
}

/** What the debrief of the run of `coreRun` shows, on any control panel page. */
async function expectDebrief(debriefing: DebriefingPage): Promise<void> {
  await expect(debriefing.tile("shocks")).toContainText("3");
  await expect(debriefing.tile("shocks")).toContainText("200 · 200 · 200 J");
  await expect(debriefing.tile("firstShock")).toContainText("200 J");
  await expect(debriefing.tile("adrenaline")).toContainText("2 doses");
  await expect(debriefing.tile("runLength")).toContainText("ended");
  await expect(debriefing.tile("rosc")).toContainText("ROSC at");
}

test.describe("full run", () => {
  test("a whole run from the landing page to the debrief, corrected and read again from the record", async ({
    page,
    context,
    serverControl,
  }) => {
    test.setTimeout(480_000);
    await page.setViewportSize(COMPACT);
    await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
    await serverControl.releaseFixedSession();

    // Landing -> new training -> profile in the preparation; the run is a manual one, without a scenario.
    const landing = new LandingPage(page);
    await landing.freezeClock();
    await landing.open();
    await page.getByRole("button", { name: "New training" }).click();
    const preparation = new PreparationPage(page);
    await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
    await preparation.leaveSubpage();

    // The MonitorL15 joins by the code; the same instance then runs with a paused clock.
    const joining = await context.newPage();
    await joinByCode(joining);
    await expect(page.getByText("connected", { exact: true })).toHaveCount(1, {
      timeout: JOIN_TIMEOUT_MS,
    });
    await joining.close();
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(FIXED_SESSION_CODE);
    await device.boot();
    const instructor = await InstructorConnection.join(
      {
        sessionId: FIXED_SESSION_ID,
        sessionCode: FIXED_SESSION_CODE,
        instructorToken: FIXED_INSTRUCTOR_TOKEN,
      },
      serverControl,
    );
    try {
      await preparation.openControl().click();
      await preparation.startRun().click();
      await expect.poll(() => instructor.eventsOfType("startRun")).toHaveLength(1);

      // The setup page ends here; the steps open their own control panel pages.
      const steps = new FullRunSteps({
        openPanel: async (): Promise<Page> => {
          const runPage = await context.newPage();
          await runPage.setViewportSize(COMPACT);
          await new ControlPanelPage(runPage).openFrozen(FIXED_SESSION_ID, FIXED_INSTRUCTOR_TOKEN);
          return runPage;
        },
        device,
        instructor,
        serverControl,
      });
      await steps.coreRun();

      const debriefing = new DebriefingPage(steps.panelPage());
      await debriefing.openFrame();
      await expectDebrief(debriefing);

      // One drug time is corrected and one entry is retracted.
      await debriefing.showChronology();
      await debriefing.entry("Amiodarone 300 mg").click();
      await debriefing.correctionDialog().getByLabel("Run time (m:ss)").fill("3:00");
      await debriefing.correctionDialog().getByRole("button", { name: "Save" }).click();
      await expect(debriefing.correctionDialog()).toBeHidden();
      await expect(debriefing.entry("Amiodarone 300 mg")).toContainText("edited");
      await debriefing.entry("Adrenaline 1 mg").last().click();
      await debriefing.correctionDialog().getByRole("button", { name: "Retract entry" }).click();
      await debriefing
        .correctionDialog()
        .getByRole("button", { name: "Retract", exact: true })
        .click();
      await expect(debriefing.entry("Adrenaline 1 mg").last()).toContainText("retracted");
      await expect(debriefing.tile("adrenaline")).toContainText("1 dose");

      // A control panel opened again reads the same record from the event history.
      const again = await context.newPage();
      await again.setViewportSize(COMPACT);
      await new ControlPanelPage(again).open(FIXED_SESSION_ID, FIXED_INSTRUCTOR_TOKEN);
      const reread = new DebriefingPage(again);
      await reread.openFrame();
      await expect(reread.tile("adrenaline")).toContainText("1 dose");
      await expect(reread.tile("shocks")).toContainText("200 · 200 · 200 J");
      await reread.showChronology();
      await expect(reread.entry("Amiodarone 300 mg")).toContainText("edited");
      await expect(reread.entry("Adrenaline 1 mg").last()).toContainText("retracted");
      await expect(reread.tile("runLength")).toContainText("ended");
    } finally {
      instructor.close();
    }
  });

  test("the same run at 1920 x 1080, where the Debriefing has both columns", async ({
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(480_000);
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await session.instructor.command({ type: "startRun" });
    const steps = new FullRunSteps({
      openPanel: async (): Promise<Page> => {
        const runPage = await context.newPage();
        await runPage.setViewportSize(LARGE);
        await new ControlPanelPage(runPage).openFrozen(session.sessionId, session.instructorToken);
        return runPage;
      },
      device,
      instructor: session.instructor,
      serverControl,
    });
    await steps.coreRun();
    const panelPage = steps.panelPage();
    const debriefing = new DebriefingPage(panelPage);
    await debriefing.openFrame();
    await expectDebrief(debriefing);
  });
});
