import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { RunPage } from "../pages/run.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const NARROW = { width: 900, height: 820 } as const;

/** Selects the scenario, starts the run and writes a small run record: CPR, adrenaline twice, a mark. */
async function seedRun(session: TestSession, serverControl: ServerControl): Promise<void> {
  const { instructor } = session;
  await instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await instructor.command({ type: "startRun" });
  await serverControl.advanceClock(30_000);
  await instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
  await serverControl.advanceClock(20_000);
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
    InstructorCommandSchema.parse({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
    }),
  );
  await serverControl.advanceClock(20_000);
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "markCriterion",
      criterionId: "leader-roles",
      mark: "notMet",
    }),
  );
  await serverControl.advanceClock(10_000);
}

/** Opens the debriefing of a panel whose clock is paused, or running when axe has to use timers. */
async function openDebriefing(
  page: Page,
  session: TestSession,
  clock: "paused" | "running" = "paused",
): Promise<DebriefingPage> {
  await page.setViewportSize(COMPACT);
  const panel = new ControlPanelPage(page);
  if (clock === "paused") {
    await panel.openFrozen(session.sessionId, session.instructorToken);
  } else {
    await panel.open(session.sessionId, session.instructorToken);
  }
  const debriefing = new DebriefingPage(page);
  await debriefing.openFrame();
  return debriefing;
}

test.describe("debriefing", () => {
  test("DB-02 DB-03 DB-04 the tiles, the accordion and the chronological list show the run", async ({
    page,
    session,
    serverControl,
  }) => {
    await seedRun(session, serverControl);
    const debriefing = await openDebriefing(page, session);

    await expect(debriefing.tile("cpr")).toContainText("To CPR");
    await expect(debriefing.tile("cpr")).toContainText(/\d+:\d\d/u);
    await expect(debriefing.tile("adrenaline")).toContainText("2 doses");
    await expect(debriefing.tile("shocks")).toContainText("not yet");
    await expect(debriefing.tile("runLength")).toContainText("in progress");

    // The accordion: collapsed cards with a summary, expanded rows are read-only.
    const head = debriefing.cardHead("communication");
    await expect(head).toHaveAttribute("aria-expanded", "false");
    await expect(head).toContainText("not met 1");
    await head.click();
    await expect(head).toHaveAttribute("aria-expanded", "true");
    await expect(
      debriefing.cardPanel("communication").getByRole("img", { name: "not met" }),
    ).toBeVisible();
    await expect(
      debriefing.cardPanel("communication").getByRole("button", { name: /assigned roles/u }),
    ).toHaveCount(0);

    // The list: every item in time order; "Only A–E" leaves the evidence and the marks.
    await debriefing.showChronology();
    await expect(debriefing.entry("Run started")).toBeVisible();
    await expect(debriefing.entry("CPR started")).toBeVisible();
    await debriefing.onlyAssessment().click();
    await expect(debriefing.entry("Run started")).toHaveCount(0);
    await expect(debriefing.entry("The team leader assigned roles: not met")).toBeVisible();
    await debriefing.onlyAssessment().click();
    await expect(debriefing.entry("Run started")).toBeVisible();
  });

  test("DB-05 a drug entry is corrected, retracted and commented; the record keeps the history", async ({
    page,
    session,
    serverControl,
  }) => {
    await seedRun(session, serverControl);
    const debriefing = await openDebriefing(page, session);

    // The time of the first adrenaline is corrected: only the time is sent.
    await debriefing.showChronology();
    await debriefing.entry("Adrenaline 1 mg i.v.").click();
    const dialog = debriefing.correctionDialog();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Run time (m:ss)").fill("0:35");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => session.instructor.eventsOfType("amendEvent")).toHaveLength(1);
    const [amendment] = session.instructor.eventsOfType("amendEvent");
    expect(Object.keys(amendment?.payload ?? {}).sort()).toEqual(["occurredAtMs", "targetSeq"]);
    await expect(debriefing.entry("Adrenaline 1 mg i.v.")).toContainText("edited");

    // The dialog shows what was there before.
    await debriefing.entry("Adrenaline 1 mg i.v.").click();
    await expect(dialog.getByText(/^originally \d+:\d\d$/u)).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();

    // The second dose is retracted after a question; it stays in the list, struck through.
    await debriefing.entry(/^\d+:\d\dAdrenaline 1 mg(?! i\.v\.)/u).click();
    await dialog.getByRole("button", { name: "Retract entry" }).click();
    await expect(dialog.getByText(/stays in the record/u)).toBeVisible();
    await dialog.getByRole("button", { name: "Retract", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => session.instructor.eventsOfType("retractEvent")).toHaveLength(1);
    await expect(debriefing.tile("adrenaline")).toContainText("1 dose");

    // An automatic entry can only be commented.
    await debriefing.entry("CPR started").click();
    const note = debriefing.annotationDialog();
    await note.getByLabel("Note").fill("CPR started late");
    await note.getByRole("button", { name: "Save" }).click();
    await expect(note).toBeHidden();
    await expect(debriefing.entry("CPR started")).toContainText("Note: CPR started late");
  });

  test("DB-05 the tab works after the run: a late entry has no offsets, and the record survives a reload", async ({
    page,
    session,
    serverControl,
  }) => {
    await seedRun(session, serverControl);
    await session.instructor.command({ type: "endRun" });
    const debriefing = await openDebriefing(page, session);
    await expect(debriefing.tile("runLength")).toContainText("ended");

    await debriefing.lateEntry().click();
    const sheet = new EventSheetPage(page);
    await expect(sheet.dialog()).toBeVisible();
    await expect(sheet.time(/^now /u)).toBeVisible();
    await expect(sheet.time("other…")).toBeVisible();
    await expect(sheet.time("−10 s")).toHaveCount(0);
    await sheet.time("other…").click();
    await sheet.dialog().getByLabel("Run time (m:ss)").fill("0:45");
    await sheet.tile("ROSC").click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(3);
    await expect(debriefing.tile("rosc")).toContainText("0:45");
    await expect(sheet.dialog()).toBeHidden();

    // Another page reads the same record from the event history (REST).
    const second = await page.context().newPage();
    await second.setViewportSize(COMPACT);
    await new ControlPanelPage(second).open(session.sessionId, session.instructorToken);
    const mirror = new DebriefingPage(second);
    await mirror.openFrame();
    await expect(mirror.tile("rosc")).toContainText("0:45");
    await expect(mirror.tile("adrenaline")).toContainText("2 doses");
  });

  test("the tab has no accessibility violations: full and compact, collapsed and expanded, dialog open", async ({
    page,
    session,
    serverControl,
  }) => {
    await seedRun(session, serverControl);
    const debriefing = await openDebriefing(page, session, "running");
    await expectNoAxeViolations(page);
    await debriefing.cardHead("vf-first-cycle").click();
    await expectNoAxeViolations(page);
    await debriefing.showChronology();
    await expectNoAxeViolations(page);
    await debriefing.entry("Adrenaline 1 mg i.v.").click();
    await expect(debriefing.correctionDialog()).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(debriefing.correctionDialog()).toBeHidden();

    // Below the split width the tab is compact: the list is behind a segmented control.
    await page.setViewportSize(NARROW);
    await expect(debriefing.view("Chronological")).toBeVisible();
    await expectNoAxeViolations(page);
    await debriefing.view("Chronological").click();
    await expectNoAxeViolations(page);
    await debriefing.entry("Adrenaline 1 mg i.v.").click();
    await expect(debriefing.correctionDialog()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("MX-94 the debriefing opens in a frame over the content area with 'Back to the run', the title and the hint, never scrolls the document and keeps the dock active (FX-02)", async ({
    page,
    session,
    serverControl,
  }) => {
    await seedRun(session, serverControl);
    const debriefing = await openDebriefing(page, session);
    const panel = new ControlPanelPage(page);
    for (const size of [
      { width: 390, height: 844 },
      { width: 820, height: 1180 },
      COMPACT,
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(size);
      await expect(panel.frameTitle()).toHaveText("Debriefing");
      await expect(page.getByText("run continues · bottom bar stays active")).toBeVisible();
      await expect(panel.backToRun()).toBeVisible();
      await expect(debriefing.region()).toBeVisible();
      await expect
        .poll(
          () =>
            page.evaluate(
              () =>
                (document.scrollingElement?.scrollHeight ?? 0) > window.innerHeight ||
                (document.scrollingElement?.scrollWidth ?? 0) > window.innerWidth,
            ),
          { message: `${String(size.width)} px` },
        )
        .toBe(false);
      const frame = await panel.frame().boundingBox();
      const dock = await panel.dock().boundingBox();
      expect((frame?.y ?? 0) + (frame?.height ?? 0)).toBeCloseTo(dock?.y ?? 0, 0);
    }
    // The dock stays active: the CPR button works under the frame.
    await panel.cpr().click();
    await expect.poll(() => session.instructor.eventsOfType("setFlags")).toHaveLength(2);
    await panel.backToRun().click();
    await expect(panel.frame()).toHaveCount(0);
    await expect(debriefing.region()).toHaveCount(0);
  });

  test("DB-01 DB-02 DB-04 the debriefing of a scenario shows the key-task tiles, the lane of the phases, the course and the accordion by phases", async ({
    page,
    session,
    serverControl,
  }) => {
    const { instructor } = session;
    await instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await instructor.command({ type: "startRun" });
    await serverControl.advanceClock(20_000);
    await instructor.command(
      InstructorCommandSchema.parse({
        type: "markCriterion",
        criterionId: "start-cpr",
        mark: "met",
      }),
    );
    await serverControl.advanceClock(10_000);
    await instructor.command(
      InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "vf-second-cycle" }),
    );
    await instructor.command(
      InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "sinus" }),
    );
    await serverControl.advanceClock(10_000);
    await instructor.command({ type: "endScenario" });
    await instructor.command({ type: "endRun" });
    const debriefing = await openDebriefing(page, session);

    // Six tiles and one for each key task, after them.
    await expect(debriefing.region().locator("[data-tile]")).toHaveCount(9);
    await expect(debriefing.tile("task:first-shock")).toContainText("not done");
    await expect(debriefing.tile("task:twelve-lead")).toContainText("not done");

    // The lane Phases, the tick of the change by hand and the line about the course.
    const timeline = debriefing.region().getByRole("region", { name: "Run timeline" });
    await expect(timeline.locator("svg title", { hasText: "VF – cycle 1" })).toHaveCount(1);
    await expect(timeline.locator("svg title", { hasText: "VF – cycle 2" })).toHaveCount(1);
    await expect(timeline.locator("svg title", { hasText: "Changed by hand" })).toHaveCount(1);
    await expect(
      timeline.getByText(/^Course: 2 phases, 0 branches\. Scenario ended at \d:\d\d /u),
    ).toBeVisible();

    // The summary and the accordion by phases: the counts, the rows, the link to the view.
    await expect(debriefing.region().getByText("met 1/30 · late 0")).toBeVisible();
    await expect(debriefing.cardHead("vf-first-cycle")).toContainText(/done 1 · .*not done 3/u);
    await debriefing.cardHead("vf-first-cycle").click();
    await expect(debriefing.cardPanel("vf-first-cycle")).toContainText(
      "Start chest compressions and ventilation 30:2",
    );
    await debriefing
      .region()
      .getByRole("button", { name: "Edit in the scenario VF – cycle 1" })
      .click();
    // MX-95: the link opens the panel "Tasks" over the frame, and closing it returns to the
    // debriefing.
    const run = new RunPage(page);
    await expect(run.tasksPanel()).toBeVisible();
    await expect(new ControlPanelPage(page).frame()).toBeVisible();
    await run.closeTasks();
    await expect(debriefing.region()).toBeVisible();
  });

  test("DB-04 the debriefing of a scenario has no accessibility violations", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    await serverControl.advanceClock(30_000);
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "rosc" }),
    );
    const debriefing = await openDebriefing(page, session, "running");
    await expectNoAxeViolations(page);
    await debriefing.cardHead("rosc").click();
    await expectNoAxeViolations(page);
  });
});
