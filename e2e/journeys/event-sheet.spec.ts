import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;

/** Two minutes of run time have passed when the panel joins, so an offset of 30 s stays inside the run. */
const RUN_TIME_AT_JOIN_MS = 120_000;

/** Starts the run, lets two minutes pass and opens the panel with its clock paused. */
async function openRunningPanel(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
): Promise<ControlPanelPage> {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(RUN_TIME_AT_JOIN_MS);
  await page.setViewportSize(COMPACT);
  const panel = new ControlPanelPage(page);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  return panel;
}

test.describe("event sheet", () => {
  test("CR-05 the sheet is a modal dialog above an inert dock: the dock keeps its place, focus moves in and out, a click outside closes it", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await openRunningPanel(page, session, serverControl);
    const sheet = new EventSheetPage(page);
    const before = await panel.dock().boundingBox();
    expect(before).not.toBeNull();

    await sheet.opener().focus();
    await sheet.open();
    expect(await panel.dock().boundingBox()).toEqual(before);
    await expect(panel.dock()).toHaveAttribute("inert", "");
    await expect(sheet.dialog().locator(":focus")).toHaveCount(1);

    await sheet.closeButton().click();
    await expect(sheet.dialog()).toBeHidden();
    await expect(panel.dock()).not.toHaveAttribute("inert", "");
    await expect(sheet.opener()).toBeFocused();
    expect(await panel.dock().boundingBox()).toEqual(before);

    await sheet.open();
    await page.mouse.click(4, 4);
    await expect(sheet.dialog()).toBeHidden();
    await expect(sheet.opener()).toBeFocused();
  });

  test("the open sheet has no accessibility violations", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await serverControl.advanceClock(RUN_TIME_AT_JOIN_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await expectNoAxeViolations(page);
    await sheet.dialog().getByRole("button", { name: "Search the catalogue…" }).click();
    await expect(page.getByRole("dialog", { name: "More drugs" })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("drugs with route and dose, an other drug, a call with its pair, a procedure and a note", async ({
    page,
    session,
    serverControl,
  }) => {
    await openRunningPanel(page, session, serverControl);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.closeAfter().uncheck();

    await sheet.dialog().getByRole("radio", { name: "i.o." }).first().click();
    await sheet.dose("Amiodarone 300 mg").click();
    await expect(sheet.tally("Amiodarone")).toHaveText(/^1× · \d+:\d\d · /u);
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
    expect(session.instructor.eventsOfType("recordEvent")[0]?.payload).toEqual({
      catalogueItemId: "amiodarone",
      doseText: "300 mg",
      route: "io",
    });
    // MD-04: a dose with its own route is recorded by that route, whatever route is chosen.
    await sheet.dose("Adrenaline 0.5 mg i.m.").click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(2);
    expect(session.instructor.eventsOfType("recordEvent")[1]?.payload).toEqual({
      catalogueItemId: "adrenaline",
      doseText: "0.5 mg",
      route: "im",
    });

    await sheet.dialog().getByRole("button", { name: "Search the catalogue…" }).click();
    const catalogue = page.getByRole("dialog", { name: "More drugs" });
    await catalogue.getByRole("button", { name: "+ Other drug…" }).click();
    await catalogue.getByLabel("Drug name").fill("Nitroglycerin");
    await catalogue.getByRole("button", { name: "Record" }).click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(3);
    expect(session.instructor.eventsOfType("recordEvent")[2]?.payload).toEqual({
      catalogueItemId: "other-drug",
      text: "Nitroglycerin",
      route: "io",
    });
    await expect(catalogue).toBeHidden();

    await sheet.tile(/^EMS called/u).click();
    await sheet
      .tile(/^EMS called/u)
      .locator("xpath=self::*[contains(@class,'entered')]")
      .waitFor();
    await serverControl.advanceClock(30_000);
    await sheet.tile(/^EMS arrived/u).click();
    await expect(sheet.tile(/^EMS arrived/u)).toContainText(/\d+:\d\d$/u);
    await expect(sheet.tile(/^EMS arrived/u)).not.toContainText(/after the call/u);
    await sheet.tile(/^Intubation/u).click();
    await sheet.note().fill("The leader did not assign roles");
    await sheet.noteSave().click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(7);
    expect(session.instructor.eventsOfType("recordEvent")[6]?.payload).toEqual({
      text: "The leader did not assign roles",
    });
    await expect(sheet.dialog()).toBeVisible();
  });

  test("MD-04 CR-05 the dock is inert under the stacked dialogs and Escape closes only the top one", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await openRunningPanel(page, session, serverControl);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.closeAfter().uncheck();
    await sheet.dialog().getByRole("button", { name: "Search the catalogue…" }).click();
    const catalogue = page.getByRole("dialog", { name: "More drugs" });
    await expect(catalogue).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(2);
    await expect(panel.dock()).toHaveAttribute("inert", "");

    // MD-04: a tile records the dose of the drug with the route and closes the catalogue.
    await catalogue.getByRole("button", { name: "Atropine 1 mg" }).click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
    expect(session.instructor.eventsOfType("recordEvent")[0]?.payload).toEqual({
      catalogueItemId: "atropine",
      doseText: "1 mg",
      route: "iv",
    });
    await expect(catalogue).toBeHidden();
    await expect(sheet.dialog()).toBeVisible();

    // CR-05: Escape closes the top dialog only; the dock stays inert until the last one is gone.
    await sheet.dialog().getByRole("button", { name: "Search the catalogue…" }).click();
    await expect(catalogue).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(catalogue).toBeHidden();
    await expect(sheet.dialog()).toBeVisible();
    await expect(panel.dock()).toHaveAttribute("inert", "");
    await page.keyboard.press("Escape");
    await expect(sheet.dialog()).toBeHidden();
    await expect(panel.dock()).not.toHaveAttribute("inert", "");
    expect(session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
  });

  test("MD-04 the catalogue tiles filter by name without diacritics and the open dialog has no accessibility violations", async ({
    page,
    session,
    serverControl,
  }) => {
    // Not frozen: axe needs the page timers.
    await session.instructor.command({ type: "startRun" });
    await serverControl.advanceClock(RUN_TIME_AT_JOIN_MS);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.dialog().getByRole("button", { name: "Search the catalogue…" }).click();
    const catalogue = page.getByRole("dialog", { name: "More drugs" });
    await expect(
      catalogue.getByRole("button", { name: /^(Lidocaine|Atropine|Calcium|Sodium)/u }),
    ).toHaveCount(7);
    const tiles = await catalogue.getByRole("button", { name: /mg|ml/u }).evaluateAll((nodes) => {
      const firstTop = nodes[0]?.getBoundingClientRect().top;
      return nodes.filter((node) => node.getBoundingClientRect().top === firstTop).length;
    });
    expect(tiles).toBeGreaterThanOrEqual(3);
    await catalogue.getByRole("searchbox", { name: "Search drug…" }).fill("ATROP");
    await expect(catalogue.getByRole("button", { name: /^Atropine/u })).toHaveCount(2);
    await expect(catalogue.getByRole("button", { name: /^Lidocaine/u })).toHaveCount(0);
    await expect(catalogue.getByRole("button", { name: "+ Other drug…" })).toBeVisible();
    await catalogue.getByRole("searchbox", { name: "Search drug…" }).fill("zzz");
    await expect(catalogue.getByText("No drug matches the search.")).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("two quick taps on one button send one entry", async ({ page, session, serverControl }) => {
    await openRunningPanel(page, session, serverControl);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.closeAfter().uncheck();

    await sheet.dose("Adrenaline 1 mg").dblclick();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
    await serverControl.advanceClock(1_000);
    expect(session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
  });

  test("the sheet closes after an entry unless Close after recording is off, and the choice is kept", async ({
    page,
    session,
    serverControl,
  }) => {
    await openRunningPanel(page, session, serverControl);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.tile(/^ROSC/u).click();
    await expect(sheet.dialog()).toBeHidden();

    await sheet.open();
    await sheet.closeAfter().uncheck();
    await sheet.closeButton().click();
    await sheet.open();
    await expect(sheet.closeAfter()).not.toBeChecked();
    await sheet.tile(/^Intubation/u).click();
    await expect(sheet.dialog()).toBeVisible();
  });

  test("in preparation now reads preparation, other… is disabled and an offset clamps at session time 0", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    const sheet = new EventSheetPage(page);
    await sheet.open();

    await expect(sheet.time("now preparation")).toBeVisible();
    await expect(sheet.time("other…")).toBeDisabled();
    await sheet.time("−1 min").click();
    await sheet.tile(/^Intubation/u).click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
    const [entry] = session.instructor.eventsOfType("recordEvent");
    expect(entry?.payload.occurredAtMs).toBeGreaterThanOrEqual(0);
    expect(entry?.payload.occurredAtMs).toBeLessThanOrEqual(entry?.sessionTimeMs ?? 0);
  });

  test("DB-01 an entry made in preparation of a scenario shows as preparation in the debriefing", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.tile(/^Intubation/u).click();
    await expect(sheet.dialog()).toBeHidden();
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(debriefing.entry(/Intubation/u)).toContainText("preparation");
  });
});
