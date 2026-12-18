import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { RunPage } from "../pages/run.page.js";
import {
  BOARD_SIZES,
  joinBoardMonitor,
  openBoardMain,
  openBoardPanel,
  openBoardScreen,
  runBoardScenario,
} from "../support/run-screen-board.js";
import { expectAppScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/**
 * The run screen at 1180 x 820 in the light theme and Czech (MX-100, MX-101). States that other
 * visual specs capture are not repeated (see `ui-rendering.md`); the phone, portrait, wide, dark
 * and Ukrainian looks are in `run-screen-sizes.spec.ts`.
 */
const TABLET = BOARD_SIZES.tablet;

test.beforeEach(() => {
  requireVisualContainer();
});

/** Phase 6 with two drafts at the tablet size. */
async function openMain(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
): Promise<PatientTabPage> {
  const desk = await openBoardMain(page, session, serverControl, TABLET);
  await expect(desk.draftBar()).toContainText("2 neodeslané změny");
  return desk;
}

/** Phase 1 of `als-adult`, ventricular fibrillation, CPR running for 47 s. */
async function openNow(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
): Promise<void> {
  await openBoardScreen(page, session, serverControl, "now", TABLET);
  await expect(new ControlPanelPage(page).cpr()).toHaveAttribute("data-state", "on");
  await page.mouse.move(600, 4);
}

/** Phase 6 with the panel open and no draft. */
async function openRosc(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
): Promise<void> {
  await openBoardScreen(page, session, serverControl, "rosc", TABLET);
}

test("MX-100 run-board-main baseline: prepare mode with two drafts in the warn frame, the bar with Discard changes and Send, the strip at phase 6, the monitor chip and the dock", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openMain(page, session, serverControl);
  await expectAppScreenshot(page, "run-board-main", TABLET);
});

test("MX-100 run-board-now baseline: phase 1 with ventricular fibrillation, no pulse, the faders of HR, SpO2 and NIBP disabled, CPR running with 0:48 and the analysis tile", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openNow(page, session, serverControl);
  await expectAppScreenshot(page, "run-board-now", TABLET);
});

test("MX-101 run-board-entry baseline: the exact entry of NIBP in prepare mode says it is prepared for sending, over the desk with two drafts", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const patient = await openMain(page, session, serverControl);
  await patient.valueButton("TK").click();
  const dialog = page.getByRole("dialog", { name: "TK" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Připravit" })).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-board-entry", TABLET);
});

test("MX-101 run-board-end-scenario baseline: the confirmation 'End the scenario?' with Cancel and the danger button End, over the run screen of phase 1", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openNow(page, session, serverControl);
  const run = new RunPage(page);
  await run.openTasks();
  await run.panelButton(/^Ukončit scénář$/u).click();
  const dialog = page.getByRole("dialog", { name: "Ukončit scénář?" });
  await expect(dialog).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-board-end-scenario", TABLET);
});

test("MX-101 run-board-fail-now baseline: the dialog 'Fail now' with the list of the kinds of failure, Cancel and the primary button Fail, stacked over the NIBP dialog, while a measurement runs", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const device = await joinBoardMonitor(page, session);
  await runBoardScenario(session, serverControl, "rosc");
  // The tablet starts a measurement; its page clock is paused with the context, so the measurement stays under way.
  await device.advance(4_000);
  await device.press("NIBP");
  await openBoardPanel(page, session, TABLET);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.advancedIcon("nibp").click();
  await page.getByRole("button", { name: "Selhat teď" }).click();
  const dialog = page.getByRole("dialog", { name: "Selhat teď" });
  await expect(dialog).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-board-fail-now", TABLET);
});

/** Opens the event sheet over the phase 6 screen. */
async function openEventSheet(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
): Promise<EventSheetPage> {
  await openRosc(page, session, serverControl);
  const sheet = new EventSheetPage(page);
  await sheet.open();
  return sheet;
}

test("MX-101 run-board-event-time baseline: 'other…' chosen, the field for the run time with the invalid value 9:99 and the message, over the run screen", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const sheet = await openEventSheet(page, session, serverControl);
  await sheet.time(/^jiný…$/u).click();
  await sheet.dialog().getByRole("textbox", { name: "Čas běhu (m:ss)" }).fill("9:99");
  await expect(sheet.dialog().getByText("Zadejte čas ve tvaru m:ss.")).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-board-event-time", TABLET);
});

test("MX-101 run-board-custom-drug baseline: the catalogue dialog 'More drugs' showing the form of another drug with a Back link, the empty name field with its message and one full-width Record, without length hints", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const sheet = await openEventSheet(page, session, serverControl);
  await sheet.dialog().getByRole("button", { name: "Vyhledat v katalogu…" }).click();
  const catalogue = page.getByRole("dialog", { name: "Další léky" });
  await catalogue.getByRole("button", { name: /jiný lék…$/iu }).click();
  await expect(catalogue.getByLabel("Název léku")).toBeVisible();
  await catalogue.getByRole("button", { name: "Zapsat" }).click();
  await expect(catalogue.getByText("Zadejte název léku.")).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-board-custom-drug", TABLET);
});

test("MX-101 run-board-more-procedures baseline: the dialog 'More procedures' with the three procedures of the catalogue as tiles, stacked over the event sheet, without a Cancel button", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const sheet = await openEventSheet(page, session, serverControl);
  await sheet.tile(/^Další výkon…$/u).click();
  await expect(page.getByRole("dialog", { name: "Další výkon" })).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-board-more-procedures", TABLET);
});
