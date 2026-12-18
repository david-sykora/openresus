import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PacingDialogPage } from "../pages/pacing-card.page.js";
import { RunPage } from "../pages/run.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { startPacer, startPacingScene } from "../support/pacing-steps.js";
import {
  BOARD_SIZES,
  openBoardMain,
  openBoardPanel,
  openBoardScreen,
  scrollScreenToTop,
  joinBoardMonitor,
} from "../support/run-screen-board.js";
import { expectAppScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { BoardLook } from "../support/run-screen-board.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/**
 * The run screen at the other sizes and looks (MX-102, MX-103): portrait 820 x 1180, wide 1920 x
 * 1080, phone 390 x 844, the dark theme and Ukrainian. The tablet size is in `run-screen.spec.ts`;
 * states that other visual specs capture are not repeated (see `ui-rendering.md`).
 */
const { phone, portrait, wide, tablet } = BOARD_SIZES;
const DARK: BoardLook = { theme: "dark", language: "cs" };
const UKRAINIAN: BoardLook = { theme: "light", language: "uk" };

test.beforeEach(() => {
  requireVisualContainer();
});

test("MX-102 run-board-main baseline at 820 x 1180: the rhythm card above the desk, the bar of two drafts, the desk with the faders on the remaining height", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, portrait);
  await expectAppScreenshot(page, "run-board-main", portrait);
});

test("MX-102 run-board-pending baseline at 820 x 1180: the bar of the pending transition under the strip, VF without a pulse, CPR running", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardScreen(page, session, serverControl, "pending", portrait);
  await expect(new RunPage(page).transitionBar()).toHaveAttribute("data-kind", "pending");
  await expectAppScreenshot(page, "run-board-pending", portrait);
});

test("MX-102 run-board-open baseline at 820 x 1180: Change rhythm and Advanced of the rhythm card open above the desk with its own Advanced open", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const desk = await openBoardScreen(page, session, serverControl, "rosc", portrait);
  await desk.openRhythms();
  await desk.openAdvanced();
  await desk.openDeskAdvanced();
  await page.mouse.move(400, 4);
  await expectAppScreenshot(page, "run-board-open", portrait);
});

test("MX-102 run-board-tasks baseline at 820 x 1180: the panel Tasks from the right over the run screen", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardScreen(page, session, serverControl, "now", portrait);
  await new RunPage(page).openTasks();
  await page.mouse.move(100, 4);
  await expectAppScreenshot(page, "run-board-tasks", portrait);
});

test("MX-102 run-board-event baseline at 820 x 1180: the event dialog centred in two columns over the run screen of phase 6", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardScreen(page, session, serverControl, "rosc", portrait);
  await new EventSheetPage(page).open();
  await page.mouse.move(100, 4);
  await expectAppScreenshot(page, "run-board-event", portrait);
});

test("MX-102 run-board-main baseline at 1920 x 1080: the same screen with wider channels, the rhythm column 360 px and no third column", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, wide);
  await expectAppScreenshot(page, "run-board-main", wide);
});

test("MX-102 run-board-rhythms baseline at 1920 x 1080: the dialog of all rhythms in its groups over the wide screen, the current rhythm selected", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const desk = await openBoardScreen(page, session, serverControl, "rosc", wide);
  await desk.openRhythms();
  await desk.allRhythmsButton().click();
  await expect(desk.allRhythmsDialog()).toBeVisible();
  await page.mouse.move(900, 4);
  await expectAppScreenshot(page, "run-board-rhythms", wide);
});

test("MX-102 run-board-main baseline at 390 x 844: one column, rows with a horizontal slider, the bar of two drafts and the dock with CPR, analysis, time and + Event", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, phone);
  await expectAppScreenshot(page, "run-board-main", phone);
});

test("MX-102 run-board-pending baseline at 390 x 844: the bar of the pending transition above the rhythm card, VF, CPR running", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardScreen(page, session, serverControl, "pending", phone);
  await expect(new RunPage(page).transitionBar()).toHaveAttribute("data-kind", "pending");
  await expectAppScreenshot(page, "run-board-pending", phone);
});

test("MX-102 run-board-rhythms baseline at 390 x 844: Change open with the six quick rhythms as tiles under the rhythm card", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const desk = await openBoardScreen(page, session, serverControl, "rosc", phone);
  await desk.openRhythms();
  await scrollScreenToTop(page);
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-rhythms", phone);
});

test("MX-102 run-board-advanced baseline at 390 x 844: Advanced of the rhythm card open with the next shock, the ischemia and the Pacing row", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const desk = await openBoardScreen(page, session, serverControl, "rosc", phone);
  await desk.openAdvanced();
  await scrollScreenToTop(page);
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-advanced", phone);
});

test("MX-102 run-board-free baseline at 390 x 844: a free run before its start, 'Free run' without a strip, '–:––' and 'ready 0:00' with the start button", async ({
  page,
  session,
}) => {
  test.setTimeout(120_000);
  await joinBoardMonitor(page, session);
  await session.instructor.command({
    type: "setVitals",
    vitals: { hr: 100, spo2: 92, systolic: 90, diastolic: 60, etco2: 35, rr: 20 },
    transitionMs: 0,
  });
  const panel = await openBoardPanel(page, session, phone);
  await expect(panel.timer()).toHaveAttribute("data-state", "ready");
  await expect(panel.title()).toHaveText("Volný běh");
  await expectAppScreenshot(page, "run-board-free", phone);
});

test("MX-102 run-board-rhythms-dialog baseline at 390 x 844: the dialog of all rhythms as a bottom sheet with the tiles in two columns", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const desk = await openBoardScreen(page, session, serverControl, "rosc", phone);
  await desk.openRhythms();
  await desk.allRhythmsButton().click();
  await expect(desk.allRhythmsDialog()).toBeVisible();
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-rhythms-dialog", phone);
});

test("MX-102 run-board-jump baseline at 390 x 844: the confirmation of a jump to a phase as a bottom sheet that says the drafts will be discarded", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, phone);
  const run = new RunPage(page);
  await run.phaseCard(/^7\. /u).click();
  await expect(run.jumpDialog()).toBeVisible();
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-jump", phone);
});

test("MX-102 run-board-tasks baseline at 390 x 844: the panel Tasks over the whole screen", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardScreen(page, session, serverControl, "now", phone);
  await new RunPage(page).openTasks();
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-tasks", phone);
});

test("MX-102 run-board-ecg baseline at 390 x 844: the dialog of the ECG leads as a bottom sheet with the cable choice and the electrodes", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const desk = await openBoardScreen(page, session, serverControl, "rosc", phone);
  await desk.advancedIcon("ecg").click();
  await expect(desk.ecgDialog()).toBeVisible();
  await desk.electrode(/^LL /u).click();
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-ecg", phone);
});

/** A device that paces a patient with capture, in a free run: the chip is in the header. */
async function openPacing(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
): Promise<PacingDialogPage> {
  await session.instructor.command({ type: "startRun" });
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorL15Page(devicePage);
  await device.open(session.sessionCode);
  await startPacingScene(device, session.instructor);
  await startPacer(device, session.instructor, serverControl, 70);
  await expect
    .poll(async () => {
      await serverControl.advanceClock(PATIENT_TICK_MS);
      return session.instructor.snapshot()?.flags.pacingCaptured;
    })
    .toBe(true);
  await openBoardPanel(page, session, phone);
  return new PacingDialogPage(page);
}

test("MX-102 run-board-pacing baseline at 390 x 844: the Pacing dialog as a bottom sheet with the readout of the device, the capture line and the controls", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  const pacing = await openPacing(page, session, serverControl);
  await pacing.chip().click();
  await expect(pacing.dialog()).toBeVisible();
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-board-pacing", phone);
});

test("MX-103 run-board-main baseline in the dark theme at 1180 x 820: the tokens of the dark theme, the warn frames and the bar of two drafts", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, tablet, DARK);
  await expectAppScreenshot(page, "run-board-main-dark", tablet);
});

test("MX-103 run-board-now baseline in the dark theme at 1180 x 820: VF without a pulse, disabled faders, CPR running", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardScreen(page, session, serverControl, "now", tablet, DARK);
  await expectAppScreenshot(page, "run-board-now-dark", tablet);
});

test("MX-103 run-board-main baseline in the dark theme at 390 x 844", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, phone, DARK);
  await expectAppScreenshot(page, "run-board-main-dark", phone);
});

test("MX-103 run-board-main baseline in Ukrainian at 1180 x 820: every text of the screen is Ukrainian, cut with an ellipsis where it is long", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, tablet, UKRAINIAN);
  await expectAppScreenshot(page, "run-board-main-uk", tablet);
});

test("MX-103 run-board-main baseline in Ukrainian at 390 x 844", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await openBoardMain(page, session, serverControl, phone, UKRAINIAN);
  await expectAppScreenshot(page, "run-board-main-uk", phone);
});

test("MX-81 MX-104 run-board-hours baseline at 390 x 844: after 1 h 5 min the time card of the dock gives 'h:mm:ss' its own row, whole, above the pause button", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(3_906_000);
  const panel = await openBoardPanel(page, session, phone);
  await expect(panel.timer().getByTestId("timer-time")).toHaveText("1:05:07");
  await expectAppScreenshot(page, "run-board-hours", phone);
});
