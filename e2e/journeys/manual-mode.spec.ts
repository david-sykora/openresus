import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { RunPage } from "../pages/run.page.js";

const COMPACT = { width: 1180, height: 820 } as const;

test.describe("manual mode: no scenario", () => {
  test("the setup keeps the manual mode, the run screen has no scenario, the dock works and the debriefing is the plain one", async ({
    page,
    session,
  }) => {
    test.setTimeout(120_000);
    const { instructor } = session;
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);

    // The setup: the manual mode is the chosen option and the control panel opens from the screen.
    await panel.openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await expect(preparation.manualMode()).toBeVisible();
    await preparation.openControl().click();
    await preparation.startRun().click();
    await expect.poll(() => instructor.eventsOfType("startRun")).toHaveLength(1);
    expect(instructor.eventsOfType("scenarioSelected")).toHaveLength(0);

    // The run screen: no navigation, no Tasks button, no phase strip, no bar under it (MX-90).
    const run = new RunPage(page);
    await expect(panel.content()).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(run.tasksButton()).toHaveCount(0);
    await expect(run.phaseStrip()).toHaveCount(0);
    await expect(run.transitionBar()).toHaveCount(0);
    await expect(run.overrideBar()).toHaveCount(0);

    // The dock works: CPR, a rhythm analysis, pause and resume, an event from the sheet.
    await panel.cpr().click();
    await expect.poll(() => instructor.eventsOfType("setFlags")).toHaveLength(1);
    await panel.analysis().click();
    await expect.poll(() => instructor.eventsOfType("rhythmAnalysed")).toHaveLength(1);
    await panel.timerButton(/^Pause run$/u).click();
    await expect.poll(() => instructor.eventsOfType("runPaused")).toHaveLength(1);
    await panel.timerButton(/^Resume run$/u).click();
    await expect.poll(() => instructor.eventsOfType("runResumed")).toHaveLength(1);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.dose("Adrenaline 1 mg").click();
    await expect.poll(() => instructor.eventsOfType("recordEvent")).toHaveLength(1);
    await expect(sheet.dialog()).toBeHidden();

    // End of the run and the debriefing without a scenario: six tiles, no phases, no tasks.
    await page.getByRole("button", { name: /More|Více/u }).click();
    await page.getByRole("menuitem", { name: /End run|Ukončit běh/u }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^(End|Ukončit)$/u })
      .click();
    await expect.poll(() => instructor.eventsOfType("endRun")).toHaveLength(1);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await expect(debriefing.region().locator("[data-tile]")).toHaveCount(6);
    await expect(debriefing.tile("cpr")).toContainText("To CPR");
    await expect(debriefing.tile("adrenaline")).toContainText("1 dose");
    await expect(debriefing.tile("runLength")).toContainText("ended");
    await expect(debriefing.region().locator("[data-tile^='task:']")).toHaveCount(0);
    await expect(debriefing.region().locator("[id^='debrief-head-']")).toHaveCount(0);
    await expect(debriefing.timeline().locator("svg title", { hasText: "Phase" })).toHaveCount(0);
    await debriefing.showChronology();
    await expect(debriefing.entry("Run started")).toBeVisible();
    await expect(debriefing.entry("CPR started")).toBeVisible();
    await expect(debriefing.entry("Adrenaline 1 mg")).toBeVisible();
  });
});
