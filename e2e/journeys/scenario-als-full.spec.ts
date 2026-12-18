import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { PairedMonitorL15Page } from "../pages/paired-monitor-l15.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import {
  FIXED_INSTRUCTOR_TOKEN,
  FIXED_SESSION_CODE,
  FIXED_SESSION_ID,
} from "../support/fixed-secure-random.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import {
  DOWN_TO_150_J,
  UP_TO_200_J,
  chargeAndShock,
  finishShock,
  openFrozenPanel,
  selectEnergy,
} from "../support/scenario-steps.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** More than the 5 s the pending transition waits for. */
const HOLD_RUNS_OUT_MS = 6_000;

/** A device page joins by the session code typed on the landing page. */
async function joinByCode(page: Page): Promise<void> {
  await pinDeviceClient(page);
  await new LandingPage(page).open();
  await page.getByLabel("Training code").fill(FIXED_SESSION_CODE.toLowerCase());
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByRole("link", { name: "MonitorL15" }).click();
  await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
}

/** The seconds a countdown "0:05" shows. */
async function countdownSeconds(run: RunPage): Promise<number> {
  const text =
    (await run.transitionBar().locator("[aria-hidden='true']").first().textContent()) ?? "";
  const match = /^0:(\d\d)$/u.exec(text);
  if (match?.[1] === undefined) {
    throw new Error(`The countdown reads "${text}", not m:ss.`);
  }
  return Number(match[1]);
}

test.describe("scenario journey: ALS from the setup to the debriefing", () => {
  test("a whole ALS scenario: the setup, three shocks from the monitor, the pause, the drugs, the fourth shock, the end of the scenario and the debriefing", async ({
    page,
    context,
    serverControl,
  }) => {
    test.setTimeout(480_000);
    await page.setViewportSize(COMPACT);
    await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
    await serverControl.releaseFixedSession();

    // Landing, new training, the scenario in the setup and the connection step.
    await new LandingPage(page).open();
    await page.getByRole("button", { name: "New training" }).click();
    const preparation = new PreparationPage(page);
    await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
    await preparation.leaveSubpage();
    await preparation.chooseScenario("ALS adult");
    await expect(preparation.chosenScenario("ALS adult")).toBeVisible();

    // The MonitorL15 joins by the code; the same instance then runs with a paused clock.
    const joining = await context.newPage();
    await joinByCode(joining);
    await expect(page.getByText("connected", { exact: true })).toHaveCount(1, {
      timeout: JOIN_TIMEOUT_MS,
    });
    await joining.close();
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new PairedMonitorL15Page(devicePage, serverControl);
    await device.open(FIXED_SESSION_CODE);
    await device.boot();
    const access = {
      sessionId: FIXED_SESSION_ID,
      sessionCode: FIXED_SESSION_CODE,
      instructorToken: FIXED_INSTRUCTOR_TOKEN,
    };
    const instructor = await InstructorConnection.join(access, serverControl);
    try {
      // The monitor shows the starting state of the scenario before the run starts: VF.
      await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("vf-coarse");
      await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
      await expect(device.energyBolt()).toBeVisible();
      await preparation.openControl().click();
      await preparation.startRun().click();
      await expect.poll(() => instructor.eventsOfType("startRun")).toHaveLength(1);
      await device.advance(10_000);

      // First shock, 150 J: the transition is pending, the countdown runs and the pause stops it.
      await selectEnergy(device, DOWN_TO_150_J);
      await chargeAndShock(device, instructor, 150, 1);
      const panelPage = await openFrozenPanel(context, access, COMPACT);
      const panel = new ControlPanelPage(panelPage);
      const run = new RunPage(panelPage);
      await expect(run.currentPhase()).toHaveAccessibleName(/^1\. /u);
      await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
      const first = await countdownSeconds(run);
      await panelPage.clock.runFor(2_000);
      const ticking = await countdownSeconds(run);
      expect(ticking).toBeLessThan(first);
      await panel.timerButton(/^Pause run$/u).click();
      await expect(panel.timerButton(/^Resume run$/u)).toBeVisible();
      const frozen = await countdownSeconds(run);
      await panelPage.clock.runFor(10_000);
      expect(await countdownSeconds(run)).toBe(frozen);
      await panel.timerButton(/^Resume run$/u).click();
      await expect(panel.timerButton(/^Pause run$/u)).toBeVisible();

      // The hold runs out: phase 2.
      await device.advance(HOLD_RUNS_OUT_MS);
      await expect(run.currentPhase()).toHaveAccessibleName(/^2\. /u);
      await expect(run.transitionBar()).toHaveCount(0);
      await expect(device.menuPanel()).toBeHidden();

      // Second shock, 200 J: phase 3.
      await selectEnergy(device, UP_TO_200_J);
      await chargeAndShock(device, instructor, 200, 2);
      await device.advance(HOLD_RUNS_OUT_MS);
      await expect(run.currentPhase()).toHaveAccessibleName(/^3\. /u);

      // Third shock, 200 J: phase 4, the first one with drugs.
      await chargeAndShock(device, instructor, 200, 3);
      await device.advance(HOLD_RUNS_OUT_MS);
      await expect(run.currentPhase()).toHaveAccessibleName(/^4\. /u);

      // The drugs are tasks of the phase after the third shock, ticked in the panel "Tasks".
      await run.openTasks();
      await run.panelButton(/^Adrenaline 1 mg .*, not done$/u).click();
      await run.panelButton(/^Amiodarone 300 mg .*, not done$/u).click();
      await expect.poll(() => instructor.eventsOfType("markCriterion")).toHaveLength(2);
      expect(instructor.eventsOfType("markCriterion").map((e) => e.payload.criterionId)).toEqual([
        "adrenaline",
        "amiodarone",
      ]);

      await run.closeTasks();

      // Fourth shock, 200 J: the scenario goes on to ROSC without the instructor.
      await chargeAndShock(device, instructor, 200, 4);
      await device.advance(HOLD_RUNS_OUT_MS);
      await expect(run.currentPhase()).toHaveAccessibleName(/^6\. /u);
      await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("sinus");
      await finishShock(device);

      // "End scenario" in the panel "Tasks", then the end of the run.
      const view = new ScenarioViewPage(panelPage);
      await view.openPanel();
      await view.endButton().click();
      await view.endDialog().getByRole("button", { name: "End", exact: true }).click();
      await expect.poll(() => instructor.eventsOfType("scenarioEnded")).toHaveLength(1);
      await expect(view.region().getByText("ended", { exact: true })).toBeVisible();
      await run.closeTasks();
      await panelPage.getByRole("button", { name: /More|Více/u }).click();
      await panelPage.getByRole("menuitem", { name: /End run|Ukončit běh/u }).click();
      await panelPage
        .getByRole("dialog")
        .getByRole("button", { name: /^(End|Ukončit)$/u })
        .click();
      await expect.poll(() => instructor.eventsOfType("endRun")).toHaveLength(1);

      // The debriefing: key-task tiles, the lane of the phases and the accordion by phases.
      const debriefing = new DebriefingPage(panelPage);
      await debriefing.openFrame();
      await expect(debriefing.region().locator("[data-tile]")).toHaveCount(9);
      await expect(debriefing.tile("task:first-shock")).toContainText(
        "within 2:00 of phase start · on time",
      );
      await expect(debriefing.tile("task:adrenaline")).toContainText(
        "within 2:00 of phase start · on time",
      );
      await expect(debriefing.tile("task:twelve-lead")).toContainText("not done");
      const timeline = debriefing.timeline();
      for (const title of [
        "VF – cycle 1",
        "VF – cycle 2",
        "VF after the 2nd shock",
        "VF after the 3rd shock",
        "ROSC",
      ]) {
        await expect(timeline.locator("svg title", { hasText: title })).toHaveCount(1);
      }
      await expect(timeline.getByText(/^Course: 5 phases, 0 branches\./u)).toBeVisible();
      await expect(debriefing.cardHead("vf-first-cycle")).toContainText("done 1");
      await expect(debriefing.cardHead("vf-after-third-shock")).toContainText("done 2");
      await debriefing.cardHead("vf-after-third-shock").click();
      await expect(debriefing.cardPanel("vf-after-third-shock")).toContainText("Adrenaline 1 mg");
      await expect(debriefing.cardHead("rosc")).toBeVisible();
    } finally {
      instructor.close();
    }
  });
});
