import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { RunPage } from "../pages/run.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ThemeName } from "../pages/theme.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Page } from "@playwright/test";

test.beforeEach(() => {
  requireVisualContainer();
});

/** The three widths: phone, between the split and wide steps, and large. */
const PHONE = { width: 390, height: 844 } as const;
const SIZES: readonly AppScreenshotSize[] = [
  PHONE,
  APP_SCREENSHOT_SIZES.compact,
  APP_SCREENSHOT_SIZES.large,
];
const THEMES: readonly ThemeName[] = ["light", "dark"];

for (const size of SIZES) {
  for (const theme of THEMES) {
    const label = `${theme}-${String(size.width)}x${String(size.height)}`;
    test(`CR-05 the control panel matches its baselines: the screen, the panel Monitor, the debriefing, the event sheet and the all-rhythms sheet (${label})`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      const devicePage = await page.context().newPage();
      await pinDeviceClient(devicePage);
      const device = new MonitorL15Page(devicePage);
      await device.open(session.sessionCode);

      await session.instructor.command({ type: "startRun" });
      await serverControl.advanceClock(60_000);
      await session.instructor.command(
        InstructorCommandSchema.parse({
          type: "recordEvent",
          catalogueItemId: "adrenaline",
          doseText: "1 mg",
          route: "iv",
        }),
      );
      await serverControl.advanceClock(30_000);

      const panel = new ControlPanelPage(page);
      await panel.useCzech();
      await new ThemePage(page).useStored(theme);
      await page.setViewportSize(size);
      await panel.openFrozen(session.sessionId, session.instructorToken);
      // The run screen, the panel "Monitor" and the debriefing in the frame.
      await expect(page.getByRole("region", { name: /^Pacient$/u })).toBeVisible();
      await expectAppScreenshot(page, `control-patient-${theme}`, size);
      const devices = new DeviceTabPage(page);
      await devices.openPanel();
      await expectAppScreenshot(page, `control-monitor-${theme}`, size);
      await page.keyboard.press("Escape");
      await expect(devices.panel()).toBeHidden();
      await panel.openDebriefing();
      await expectAppScreenshot(page, `control-debriefing-${theme}`, size);
      await panel.backToRun().click();
      await expect(page.getByRole("region", { name: /^Pacient$/u })).toBeVisible();
      const sheet = new EventSheetPage(page);
      await sheet.open();
      await expectAppScreenshot(page, `control-event-sheet-${theme}`, size);
      await sheet.closeButton().click();
      await expect(sheet.dialog()).toBeHidden();

      const patient = new PatientTabPage(page);
      await patient.openRhythms();
      await patient.allRhythmsButton().click();
      await expect(patient.allRhythmsDialog()).toBeVisible();
      await expectAppScreenshot(page, `control-all-rhythms-${theme}`, size);
      await devicePage.close();
    });
  }
}

test("FX-01 the More menu matches its baseline and lies inside the window", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await page.getByRole("button", { name: "Více" }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect
    .poll(async () => {
      const box = await menu.boundingBox();
      return box !== null && box.x >= 0 && box.x + box.width <= APP_SCREENSHOT_SIZES.compact.width;
    })
    .toBe(true);
  await expectAppScreenshot(page, "more-menu", APP_SCREENSHOT_SIZES.compact);
});

/** The labels of the buttons of the "More" menu in Czech, for the dialogs of the menu. */
const CZECH_MENU = {
  endRun: /^Ukončit běh$/u,
  endSession: /^Ukončit trénink$/u,
  language: /^Jazyk$/u,
  units: /^Jednotky$/u,
} as const;

/** Opens the run screen in Czech and the light theme at `size`, with the dock joined. */
async function openRunScreen(
  page: Page,
  session: TestSession,
  size: AppScreenshotSize,
): Promise<ControlPanelPage> {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await new ThemePage(page).useStored("light");
  await page.setViewportSize(size);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await panel.readClockAfterJoin();
  await page.mouse.move(size.width / 2, 4);
  return panel;
}

test("MX-80 MX-81 run-dock-preparation baseline: CPR off, '–:––', 'ready 0:00' with the start button and '+ Record an event' with its hint", async ({
  page,
  session,
}) => {
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(panel.timer()).toHaveAttribute("data-state", "ready");
  await expect(panel.analysis()).toHaveAttribute("data-phase", "off");
  await expectAppScreenshot(page, "run-dock-preparation", APP_SCREENSHOT_SIZES.compact);
});

test("MX-81 run-dock-paused baseline: 'paused' on the tinted card with the resume button", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(90_000);
  await session.instructor.command({ type: "pauseRun" });
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(panel.timer()).toHaveAttribute("data-state", "paused");
  await expect(panel.timer().getByTestId("timer-time")).toHaveText("1:30");
  await expectAppScreenshot(page, "run-dock-paused", APP_SCREENSHOT_SIZES.compact);
});

test("MX-80 MX-81 run-dock-due baseline: CPR on, 'analyse now' with the danger bar and the run time", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
  await serverControl.advanceClock(120_000);
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(panel.cpr()).toHaveAttribute("data-state", "on");
  await expect(panel.analysis()).toHaveAttribute("data-phase", "due");
  await expectAppScreenshot(page, "run-dock-due", APP_SCREENSHOT_SIZES.compact);
});

test("MX-80 MX-81 run-dock-counting baseline: CPR on with 0:49 (48 s of CPR and the second the join adds), 'since analysis' with the accent bar and the run time", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
  await serverControl.advanceClock(48_000);
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(panel.cpr()).toHaveAttribute("data-state", "on");
  await expect(panel.analysis()).toHaveAttribute("data-phase", "counting");
  await expect(panel.analysis()).toContainText("od analýzy");
  await expectAppScreenshot(page, "run-dock-counting", APP_SCREENSHOT_SIZES.compact);
});

test("MX-80 MX-81 run-dock-phone baseline: CPR, the analysis card, the time card with the pause button and '+ Event' at 390 px", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
  await serverControl.advanceClock(112_000);
  const panel = await openRunScreen(page, session, PHONE);
  await expect(panel.analysis()).toHaveAttribute("data-phase", "warn");
  await expectAppScreenshot(page, "run-dock-phone", PHONE);
});

test("MX-80 run-dock-portrait baseline: the dock at 820 px without the hint under '+ Record an event'", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(90_000);
  const panel = await openRunScreen(page, session, { width: 820, height: 1180 });
  await expect(panel.dock().getByText("lék · volání · výkon")).toBeHidden();
  await expectAppScreenshot(page, "run-dock-portrait", { width: 820, height: 1180 });
});

test("MX-83 run-ended-bar baseline: no dock, the bar 'Run ended · 12:40 · the training stays open' with 'Open debriefing'", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(760_000);
  await session.instructor.command({ type: "endRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await new ThemePage(page).useStored("light");
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.endedBar()).toContainText("Běh ukončen · 12:40 · trénink zůstává otevřený");
  await expect(panel.dock()).toBeHidden();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-ended-bar", APP_SCREENSHOT_SIZES.compact);
});

test("MX-83 run-ended-bar-phone baseline: the bar with the button under the text at 390 px", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(760_000);
  await session.instructor.command({ type: "endRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await new ThemePage(page).useStored("light");
  await page.setViewportSize(PHONE);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.endedBar()).toContainText("Běh ukončen · 12:40");
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "run-ended-bar-phone", PHONE);
});

test("MX-84 run-toast baseline: the danger toast 'The training refused the change.' above the place of the dock after a refused 'End run'", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  await panel.more().click();
  await page.getByRole("menuitem", { name: CZECH_MENU.endRun }).click();
  const confirm = page
    .getByRole("dialog", { name: "Ukončit běh?" })
    .getByRole("button", { name: "Ukončit" });
  // The run ends from another panel while the confirmation is open, so the server refuses this command.
  await session.instructor.command({ type: "endRun" });
  await confirm.click();
  await expect(panel.toast()).toContainText("Trénink změnu odmítl.");
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-toast", APP_SCREENSHOT_SIZES.compact);
});

test("MX-85 run-offline baseline: the bar 'Connection lost – reconnecting…' under the strip with the content and the dock dimmed", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  await page.context().setOffline(true);
  await expect(panel.offlineBar()).toHaveText("Spojení přerušeno – obnovuji…");
  await expect(panel.dock()).toHaveAttribute("data-enabled", "false");
  await expectAppScreenshot(page, "run-offline", APP_SCREENSHOT_SIZES.compact);
});

test("MX-85 run-offline-phone baseline: the bar and the dimmed content and dock at 390 px", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = await openRunScreen(page, session, PHONE);
  await page.context().setOffline(true);
  await expect(panel.offlineBar()).toBeVisible();
  await expect(panel.dock()).toHaveAttribute("data-enabled", "false");
  await expectAppScreenshot(page, "run-offline-phone", PHONE);
});

test("MX-86 the dialogs of More match their baselines: end the run, end the training, language and units", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = await openRunScreen(page, session, APP_SCREENSHOT_SIZES.compact);
  for (const [name, item, title] of [
    ["run-end-run-dialog", CZECH_MENU.endRun, "Ukončit běh?"],
    ["run-end-session-dialog", CZECH_MENU.endSession, "Ukončit trénink?"],
    ["run-language-dialog", CZECH_MENU.language, "Jazyk"],
    ["run-units-dialog", CZECH_MENU.units, "Jednotky"],
  ] as const) {
    await panel.more().click();
    await page.getByRole("menuitem", { name: item }).click();
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    await page.mouse.move(600, 4);
    await expectAppScreenshot(page, name, APP_SCREENSHOT_SIZES.compact);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("MX-86 run-menu-phone baseline: the menu with its danger items at 390 px", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = await openRunScreen(page, session, PHONE);
  await panel.more().click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expectAppScreenshot(page, "run-menu-phone", PHONE);
});

/** A MonitorL15 joins the session on a page of its own (the page clock of its context is paused from here on). */
async function joinMonitor(page: Page, session: TestSession): Promise<Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(session.sessionCode);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  return devicePage;
}

test("MX-71 MX-72 run-header-free baseline: 'Free run', the patient line, the chip of a connected monitor, the code chip and More", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await joinMonitor(page, session);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.title()).toHaveText("Volný běh");
  await expect(panel.monitorChip()).toContainText(/MonitorL15 · (zapnutý|vypnutý|připojeno)/u);
  await page.mouse.move(600, 400);
  await expectAppScreenshot(page, "run-header-free", APP_SCREENSHOT_SIZES.compact);
});

test("MX-71 run-header-scenario baseline: the scenario title in bold with the patient line, the chips and More", async ({
  page,
  session,
  serverControl,
}) => {
  await joinMonitor(page, session);
  await prepareNormal(session, serverControl);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.title()).not.toHaveText("Volný běh");
  await expect(panel.header()).toContainText(/(Muž|Žena), [\d.]+ let, [\d.]+ kg/u);
  await page.mouse.move(600, 400);
  await expectAppScreenshot(page, "run-header-scenario", APP_SCREENSHOT_SIZES.compact);
});

test("MX-72 run-header-lost baseline: the controlled monitor is disconnected, a 2 px danger border and dot, +1 for the other monitor", async ({
  page,
  serverControl,
}) => {
  const created = await serverControl.createSession(["monitor-l15", "monitor-c3"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  try {
    await instructor.command({ type: "startRun" });
    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    await new MonitorL15Page(l15Page).open(created.sessionCode);
    await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();
    const c3Page = await page.context().newPage();
    await pinDeviceClient(c3Page);
    await new MonitorC3Page(c3Page).open(created.sessionCode);
    const panel = new ControlPanelPage(page);
    await panel.useCzech();
    await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
    await panel.openFrozen(created.sessionId, created.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await devices
      .row(/^MonitorC3/u)
      .getByRole("button", { name: /^Ovládat/u })
      .click();
    await expect(devices.controlledRow()).toContainText("MonitorC3");
    await page.keyboard.press("Escape");
    await c3Page.close();
    await expect(panel.monitorChip()).toContainText("MonitorC3 · odpojeno · +1");
    await expect(panel.monitorChip()).toHaveAttribute("data-attention", "");
    // Escape gave the focus back to the chip: the baseline shows its danger border, not the focus ring.
    await panel.monitorChip().blur();
    await page.mouse.move(600, 400);
    await expectAppScreenshot(page, "run-header-lost", APP_SCREENSHOT_SIZES.compact);
  } finally {
    instructor.close();
  }
});

test("MX-72 run-header-no-monitor baseline: 'No monitor' without a device", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.monitorChip()).toHaveText("Žádný monitor");
  await page.mouse.move(600, 400);
  await expectAppScreenshot(page, "run-header-no-monitor", APP_SCREENSHOT_SIZES.compact);
});

test("MX-71 MX-72 run-header-phone baseline: the title, the chip 'Monitor' with its dot and More, and no code", async ({
  page,
  session,
  serverControl,
}) => {
  await joinMonitor(page, session);
  await prepareNormal(session, serverControl);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(PHONE);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.monitorChip()).toHaveText("Monitor");
  await expect(panel.codeChip()).toBeHidden();
  await page.mouse.move(200, 400);
  await expectAppScreenshot(page, "run-header-phone", PHONE);
});

test("MX-73 run-qr-dialog baseline: the code chip opens 'Connection QR' over the run screen", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await joinMonitor(page, session);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await panel.codeChip().click();
  await expect(page.getByRole("dialog", { name: "QR připojení" })).toBeVisible();
  await page.mouse.move(40, 800);
  await expectAppScreenshot(page, "run-qr-dialog", APP_SCREENSHOT_SIZES.compact);
});

/** Chooses `als-adult`, starts the run and lets 90 s of run time pass with one task ticked. */
async function startAdultScenario(
  session: TestSession,
  serverControl: ServerControl,
): Promise<void> {
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "markCriterion", criterionId: "start-cpr", mark: "met" }),
  );
  await serverControl.advanceClock(90_000);
}

/** The normal card: phase 1, the scenario drives the patient. */
async function prepareNormal(session: TestSession, serverControl: ServerControl): Promise<void> {
  await startAdultScenario(session, serverControl);
}

/** The deterioration is pending (5 min without a shock) and the rhythm was changed by hand. */
async function preparePending(session: TestSession, serverControl: ServerControl): Promise<void> {
  await startAdultScenario(session, serverControl);
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "sinus" }),
  );
  await serverControl.advanceClock(210_000);
}

/** The ask mode of `post-rosc-adult` with both tasks of the first phase done: a proposal. */
async function prepareProposal(session: TestSession): Promise<void> {
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "post-rosc-adult" }),
  );
  await session.instructor.command({ type: "setTransitionMode", mode: "ask" });
  await session.instructor.command({ type: "startRun" });
  for (const criterionId of ["oxygen-target", "map-target"]) {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "markCriterion", criterionId, mark: "met" }),
    );
  }
}

/** The instructor ended the scenario: the patient is theirs, the run goes on. */
async function prepareEnded(session: TestSession, serverControl: ServerControl): Promise<void> {
  await startAdultScenario(session, serverControl);
  await session.instructor.command({ type: "endScenario" });
}

/** The rhythm was changed by hand and nothing is pending: the bar of the manual change. */
async function prepareOverride(session: TestSession, serverControl: ServerControl): Promise<void> {
  await startAdultScenario(session, serverControl);
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "sinus" }),
  );
}

/** A state of the scenario on the run screen that the baselines show. */
interface ScenarioScreenState {
  readonly slug: "normal" | "pending" | "proposal" | "override" | "ended" | "tasks" | "jump";
  /** The requirement IDs the test name starts with. */
  readonly ids: string;
  readonly prepare: (session: TestSession, serverControl: ServerControl) => Promise<void>;
  /** The sizes it is captured at; some states only at 1180 x 820. */
  readonly sizes: readonly AppScreenshotSize[];
  /** What must show before the capture, and a step that opens a dialog. */
  readonly expectShown: (run: RunPage) => Promise<void>;
}

const COMPACT_ONLY: readonly AppScreenshotSize[] = [APP_SCREENSHOT_SIZES.compact];

const SCENARIO_STATES: readonly ScenarioScreenState[] = [
  {
    slug: "normal",
    ids: "MX-10 MX-12 MX-13",
    prepare: prepareNormal,
    sizes: SIZES,
    expectShown: async (run): Promise<void> => {
      await expect(run.phaseCard(/^1\. /u)).toHaveAttribute("aria-current", "step");
      await expect(run.transitionBar()).toHaveCount(0);
      await expect(run.overrideBar()).toHaveCount(0);
    },
  },
  {
    slug: "pending",
    ids: "MX-15",
    prepare: preparePending,
    sizes: SIZES,
    expectShown: async (run): Promise<void> => {
      await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
      await expect(run.overrideBar()).toHaveCount(0);
    },
  },
  {
    slug: "proposal",
    ids: "MX-15",
    prepare: prepareProposal,
    sizes: SIZES,
    expectShown: async (run): Promise<void> => {
      await expect(run.transitionBar()).toHaveAttribute("data-kind", "proposal");
    },
  },
  {
    slug: "override",
    ids: "MX-16",
    prepare: prepareOverride,
    sizes: COMPACT_ONLY,
    expectShown: async (run): Promise<void> => {
      await expect(run.overrideBar()).toContainText("Ručně upraveno: rytmus");
      await expect(run.transitionBar()).toHaveCount(0);
    },
  },
  {
    slug: "ended",
    ids: "MX-13",
    prepare: prepareEnded,
    sizes: SIZES,
    expectShown: async (run): Promise<void> => {
      await expect(run.phaseCard(/^2\. /u)).toBeDisabled();
      await expect(run.overrideBar()).toHaveCount(0);
    },
  },
  {
    slug: "tasks",
    ids: "MX-20 MX-21",
    prepare: prepareNormal,
    sizes: COMPACT_ONLY,
    expectShown: async (run): Promise<void> => {
      await run.openTasks();
      await expect(run.tasksPanel().getByText(/^splněno \d+\/\d+ · pozdě \d+$/u)).toBeVisible();
    },
  },
  {
    slug: "jump",
    ids: "MX-14",
    prepare: prepareNormal,
    sizes: COMPACT_ONLY,
    expectShown: async (run): Promise<void> => {
      await run.phaseCard(/^3\. /u).click();
      await expect(run.jumpDialog()).toBeVisible();
      await expect(run.jumpDialog()).toContainText("NASTAVÍ SE");
    },
  },
];

for (const state of SCENARIO_STATES) {
  for (const theme of THEMES) {
    for (const size of state.sizes) {
      const label = `${theme} ${String(size.width)}x${String(size.height)}`;
      test(`${state.ids} the scenario on the run screen matches the baseline: ${state.slug} (${label})`, async ({
        page,
        session,
        serverControl,
      }) => {
        test.setTimeout(120_000);
        await state.prepare(session, serverControl);
        const panel = new ControlPanelPage(page);
        await panel.useCzech();
        await new ThemePage(page).useStored(theme);
        await page.setViewportSize(size);
        await panel.openFrozen(session.sessionId, session.instructorToken);
        const run = new RunPage(page);
        // The strip with the button "Tasks m/n" stands under the header at every width; there is no
        // right column.
        await expect(run.phaseStrip()).toBeVisible();
        await expect(run.tasksButton()).toBeVisible();
        await state.expectShown(run);
        await expectAppScreenshot(page, `control-scenario-${state.slug}-${theme}`, size);
      });
    }
  }
}

test("the run screen in Ukrainian matches the baseline (light 1180x820)", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(60_000);
  const panel = new ControlPanelPage(page);
  await panel.useUkrainian();
  await new ThemePage(page).useStored("light");
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(page.getByRole("region", { name: "Пацієнт", exact: true })).toBeVisible();
  await expectAppScreenshot(page, "control-patient-uk-light", APP_SCREENSHOT_SIZES.compact);
});

test("MX-93 run-low-height baseline: the run screen at 1180 x 640, the faders at their 80 px floor, the vitals section scrolling and nothing overlapping (light, Czech)", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(60_000);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await new ThemePage(page).useStored("light");
  const size = { width: 1180, height: 640 } as const;
  await page.setViewportSize(size);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  const track = await patient.slider("SpO2 %").boundingBox();
  expect(track?.height ?? 0).toBeGreaterThanOrEqual(80);
  expect(track?.height ?? 0).toBeLessThan(100);
  expect(await patient.deskScrolls()).toBe(true);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "run-low-height", size);
});
