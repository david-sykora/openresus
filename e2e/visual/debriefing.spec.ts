import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { FullRunSteps } from "../support/full-run-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Page } from "@playwright/test";

test.beforeEach(() => {
  requireVisualContainer();
});

/**
 * The state of the baselines: the scenario `als-adult`, a run with CPR, three shocks of 200 J
 * delivered by the MonitorL15, two doses of adrenaline (the second one corrected), a dose that was
 * taken back, ROSC, three marks and a note on the group Communication; the run is over. Every step
 * moves the session time by explicit steps.
 */
async function prepareDebriefedRun(
  session: TestSession,
  serverControl: ServerControl,
  device: MonitorL15Page,
): Promise<void> {
  const { instructor } = session;
  const steps = new FullRunSteps({
    openPanel: (): Promise<Page> => Promise.reject(new Error("The baselines open no panel.")),
    device,
    instructor,
    serverControl,
  });
  await instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await instructor.command({ type: "startRun" });
  await serverControl.advanceClock(20_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
  );
  await serverControl.advanceClock(15_000);
  await instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
  await steps.advance(20_000);
  await steps.shockablePatient();
  await steps.shock(1);
  await steps.advance(10_000);
  await steps.shock(2);
  await steps.advance(10_000);
  await steps.shock(3);
  await steps.advance(5_000);
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "markCriterion",
      criterionId: "leader-roles",
      mark: "met",
    }),
  );
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "markCriterion",
      criterionId: "closed-loop",
      mark: "notMet",
    }),
  );
  await serverControl.advanceClock(10_000);
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
    }),
  );
  await serverControl.advanceClock(30_000);
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
    }),
  );
  await serverControl.advanceClock(5_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "recordEvent", catalogueItemId: "lidocaine" }),
  );
  await serverControl.advanceClock(5_000);
  await expect.poll(() => instructor.eventsOfType("recordEvent").length).toBe(3);
  const [, second, third] = instructor.eventsOfType("recordEvent");
  if (second === undefined || third === undefined) {
    throw new Error("The record has no entries to correct.");
  }
  await instructor.command(
    InstructorCommandSchema.parse({ type: "retractEvent", targetSeq: third.seq }),
  );
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "amendEvent",
      targetSeq: second.seq,
      doseText: "0,5 mg",
    }),
  );
  await instructor.command(
    InstructorCommandSchema.parse({ type: "recordEvent", catalogueItemId: "rosc" }),
  );
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "setCategoryNote",
      categoryId: "communication",
      text: "Uzavřená smyčka chyběla",
    }),
  );
  await serverControl.advanceClock(15_000);
  await instructor.command({ type: "endRun" });
}

/** Opens the MonitorL15 of the session with a paused clock and switches it on. */
async function openDevice(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorL15Page(devicePage);
  await device.open(session.sessionCode);
  await device.boot();
  return device;
}

test("DB-02 DB-03 DB-04 debriefing baselines: tiles and timeline, group Communication expanded, the chronological list with a retracted row", async ({
  page,
  session,
  serverControl,
}) => {
  await prepareDebriefedRun(session, serverControl, await openDevice(page, session));
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const debriefing = new DebriefingPage(page);
  await debriefing.openFrame();
  await expect(debriefing.tile("shocks")).toContainText("200 · 200 · 200 J");
  // The key times and the run timeline at the top of the view.
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "debriefing", APP_SCREENSHOT_SIZES.compact);
  await debriefing.cardHead("communication").click();
  await expect(debriefing.cardHead("communication")).toHaveAttribute("aria-expanded", "true");
  await debriefing.cardHead("communication").scrollIntoViewIfNeeded();
  await expectAppScreenshot(page, "debriefing-expanded", APP_SCREENSHOT_SIZES.compact);
  await debriefing.showChronology();
  const retracted = debriefing.entry("odvoláno");
  await expect(retracted).toBeVisible();
  await retracted.scrollIntoViewIfNeeded();
  await expectAppScreenshot(page, "debriefing-chronology", APP_SCREENSHOT_SIZES.compact);
});

/**
 * The state of the DB-01 baselines: `als-adult` for four minutes with the first task and the
 * adrenaline (80 s late) marked, a change of the patient by hand, three phases and the branch to
 * asystole; the scenario is ended by the instructor and the run is over. Every step moves the
 * session time by explicit steps.
 */
async function prepareScenarioDebrief(
  session: TestSession,
  serverControl: ServerControl,
): Promise<void> {
  const { instructor } = session;
  await instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await instructor.command({ type: "startRun" });
  await serverControl.advanceClock(20_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
  );
  await serverControl.advanceClock(30_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
  );
  await serverControl.advanceClock(10_000);
  await instructor.command(InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "vf" }));
  await serverControl.advanceClock(50_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-after-third-shock" }),
  );
  await serverControl.advanceClock(150_000);
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "markCriterion",
      criterionId: "adrenaline",
      mark: "met",
    }),
  );
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
    }),
  );
  await serverControl.advanceClock(20_000);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "asystole" }),
  );
  await serverControl.advanceClock(30_000);
  await instructor.command({ type: "endScenario" });
  await serverControl.advanceClock(10_000);
  await instructor.command({ type: "endRun" });
}

const SCENARIO_SIZES: readonly AppScreenshotSize[] = [
  APP_SCREENSHOT_SIZES.compact,
  APP_SCREENSHOT_SIZES.large,
];

for (const size of SCENARIO_SIZES) {
  test(`DB-01 DB-02 DB-04 the debriefing of a scenario matches the baseline: key-task tiles, the lane Phases, the course, the accordion by phases (${String(size.width)}x${String(size.height)})`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await prepareScenarioDebrief(session, serverControl);
    const panel = new ControlPanelPage(page);
    await panel.useCzech();
    await new ThemePage(page).useStored("light");
    await page.setViewportSize(size);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await expect(debriefing.tile("task:adrenaline")).toContainText("pozdě");
    await expect(debriefing.region().getByText(/^Dráha: 4 fáze, 1 odbočka\./u)).toBeVisible();
    await page.mouse.move(600, 4);
    await expectAppScreenshot(page, "debriefing-scenario", size);
  });
}
