import { InstructorCommandSchema } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { attachEverything } from "./journey-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { ThemeName } from "../pages/theme.page.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** A window size of the run-screen baselines. */
export interface BoardSize {
  readonly width: number;
  readonly height: number;
}

/** The sizes of the run-screen baselines: phone, tablet portrait, tablet landscape and a wide screen. */
export const BOARD_SIZES = {
  phone: { width: 390, height: 844 },
  portrait: { width: 820, height: 1180 },
  tablet: { width: 1180, height: 820 },
  wide: { width: 1920, height: 1080 },
} as const satisfies Record<string, BoardSize>;

/**
 * The language of the control panel in a run-screen baseline or a layout guard; English is the
 * language of the end-to-end browser.
 */
export type BoardLanguage = "en" | "cs" | "uk";

/** How a run-screen baseline opens the panel: the theme and the language. */
export interface BoardLook {
  readonly theme: ThemeName;
  readonly language: BoardLanguage;
}

/** Light theme, Czech: the default look of the run-screen baselines. */
export const BOARD_LOOK: BoardLook = { theme: "light", language: "cs" };

/**
 * The patient of the run-screen baselines. `now` is the first phase of `als-adult` with ventricular
 * fibrillation and CPR running; `pending` is `now` five minutes into the run, where the
 * deterioration of the scenario is pending; `rosc` is its sixth phase with sinus rhythm. The free
 * run uses no scenario.
 */
export type BoardPatient = "now" | "rosc" | "pending";

/** The CPR of `now` starts 42 s into the run and has run 47 s at 89 s; the join adds one second, so the panel reads 0:48 of CPR at 1:30. */
const CPR_START_MS = 42_000;
const CPR_RUN_MS = 47_000;
const FIRST_STEP_MS = 18_000;
const TASK_STEP_MS = 24_000;
const PENDING_STEP_MS = 211_000;
const RUN_REST_MS = 47_000;

/**
 * A MonitorL15 joins the session on a page of its own and everything is attached to the patient except
 * the temperature probe (its switch is off and its value grey), and the device is switched on. The device page
 * comes first because it pauses the clock of the browser context.
 */
export async function joinBoardMonitor(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorL15Page(devicePage);
  await device.open(session.sessionCode);
  await device.boot();
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  await attachEverything(session.instructor);
  await session.instructor.command({
    type: "setAttachment",
    attachment: "tempProbe",
    value: false,
  });
  return device;
}

/**
 * Selects `als-adult` and runs it to the pictured state at 89 s of run time, which the paused panel
 * reads as 1:30 (the join adds one second). Every step moves the session time by an explicit
 * amount, so a baseline does not depend on the position in the suite.
 */
export async function runBoardScenario(
  session: TestSession,
  serverControl: ServerControl,
  patient: BoardPatient,
): Promise<void> {
  const { instructor } = session;
  await instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await instructor.command({ type: "startRun" });
  if (patient === "now" || patient === "pending") {
    await serverControl.advanceClock(CPR_START_MS);
    await instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
    await instructor.command(
      InstructorCommandSchema.parse({
        type: "markCriterion",
        criterionId: "start-cpr",
        mark: "met",
      }),
    );
    await serverControl.advanceClock(CPR_RUN_MS);
    if (patient === "pending") {
      await serverControl.advanceClock(PENDING_STEP_MS);
    }
    return;
  }
  await serverControl.advanceClock(FIRST_STEP_MS);
  await instructor.command(
    InstructorCommandSchema.parse({ type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
  );
  await serverControl.advanceClock(TASK_STEP_MS);
  await instructor.command(InstructorCommandSchema.parse({ type: "goToPhase", phaseId: "rosc" }));
  await serverControl.advanceClock(RUN_REST_MS);
}

/**
 * Opens the run screen at `size` with the clock paused, in `look`, with the pointer out of
 * the way. With `frozen` false the clock of the page runs (an axe check needs its timers).
 */
export async function openBoardPanel(
  page: Page,
  session: TestSession,
  size: BoardSize,
  look: BoardLook = BOARD_LOOK,
  frozen = true,
): Promise<ControlPanelPage> {
  const panel = new ControlPanelPage(page);
  if (look.language === "uk") {
    await panel.useUkrainian();
  } else if (look.language === "cs") {
    await panel.useCzech();
  }
  await new ThemePage(page).useStored(look.theme);
  await page.setViewportSize(size);
  if (!frozen) {
    // The accessibility check of a journey needs the timers of the page, which a paused clock never fires.
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.content()).toBeVisible();
    await page.mouse.move(size.width / 2, 4);
    return panel;
  }
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await panel.readClockAfterJoin();
  await page.mouse.move(size.width / 2, 4);
  return panel;
}

/** The names of the heart rate and NIBP channels in each language. */
const CHANNEL_NAMES = {
  en: { hr: "HR", bp: "NIBP" },
  cs: { hr: "TF", bp: "TK" },
  uk: { hr: "ЧСС", bp: "АТ" },
} as const satisfies Record<BoardLanguage, Readonly<Record<"hr" | "bp", string>>>;

/**
 * Opens the run screen in the pictured state: the monitor joins, `als-adult` runs to `patient` and the panel
 * opens at `size` in `look`. The perfusion words of the rhythm card show when it returns.
 */
export async function openBoardScreen(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
  patient: BoardPatient,
  size: BoardSize,
  look: BoardLook = BOARD_LOOK,
): Promise<PatientTabPage> {
  await joinBoardMonitor(page, session);
  await runBoardScenario(session, serverControl, patient);
  await openBoardPanel(page, session, size, look);
  const desk = new PatientTabPage(page);
  await (patient === "rosc" ? desk.perfusionYes() : desk.perfusionNo()).waitFor();
  return desk;
}

/** The whole run screen: phase 6, prepare mode, heart rate 120 and NIBP 110/70 drafted. */
export async function openBoardMain(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
  size: BoardSize,
  look: BoardLook = BOARD_LOOK,
): Promise<PatientTabPage> {
  const desk = await openBoardScreen(page, session, serverControl, "rosc", size, look);
  const names = CHANNEL_NAMES[look.language];
  await desk.chooseMode("prepare");
  await desk.draftBy(names.hr, "120");
  await desk.draftPressure("110", "70", names.bp);
  await expect(desk.draftBar()).toBeVisible();
  await scrollScreenToTop(page);
  await page.mouse.move(size.width / 2, 4);
  return desk;
}

/**
 * Scrolls the content of the run screen to its top, where the phone baselines start; the controls
 * that open a block scroll it into view.
 */
export async function scrollScreenToTop(page: Page): Promise<void> {
  await page.locator('[data-region="content"]').evaluate((content) => {
    content.scrollTop = 0;
  });
}
