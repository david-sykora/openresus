import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PacingDialogPage } from "../pages/pacing-card.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { RunPage } from "../pages/run.page.js";
import { UkrainianPage } from "../pages/ukrainian.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import {
  boxOf,
  cutWithoutName,
  documentScrolls,
  smallTargets,
  textOverlaps,
  wrappedTexts,
} from "../support/layout-checks.js";
import { startPacer, startPacingScene } from "../support/pacing-steps.js";
import {
  BOARD_SIZES,
  joinBoardMonitor,
  openBoardMain,
  openBoardPanel,
  openBoardScreen,
  runBoardScenario,
} from "../support/run-screen-board.js";

import type { BoardLook, BoardSize } from "../support/run-screen-board.js";
import type { Locator, Page } from "@playwright/test";

/**
 * The layout guards of the finished run screen at every width (MX-104, MX-105): phase 6 of
 * `als-adult` with the bar of two drafts, the longest state of the desk, in three languages at six
 * sizes. The five widths of the layout (390, 820, 1180, 1440 and 1920 px) and the low window of
 * 1180 x 640 are those of MX-93; the rhythm column of 300 and 360 px and the missing third column
 * are guarded by MX-92 in `control-shell.spec.ts`.
 */
const SIZES: readonly BoardSize[] = [
  BOARD_SIZES.phone,
  BOARD_SIZES.portrait,
  BOARD_SIZES.tablet,
  { width: 1440, height: 900 },
  BOARD_SIZES.wide,
  { width: 1180, height: 640 },
];

/** The looks the sizes are guarded in: three languages in the light theme and Czech in the dark theme (MX-104). */
const LOOKS: readonly BoardLook[] = [
  { theme: "light", language: "en" },
  { theme: "light", language: "cs" },
  { theme: "light", language: "uk" },
  { theme: "dark", language: "cs" },
];

/**
 * From `--split` and 820 px of height the whole desk with two drafts stands in the window without
 * scrolling: the faders stay at 80 px or more and the − and + row is whole. This holds in Ukrainian
 * too: the short name of the mode "Prepare and send" lets the header stand on one row at 1180 px.
 */
function deskFits(size: BoardSize): boolean {
  return size.width >= 1100 && size.height >= 820;
}

/** The header is 60 px (`--header-height`) and the dock 108 px (6.75 rem, `--bar-height`). */
const HEADER_PX = 60;
const DOCK_PX = 108;

/** The texts that are cut with an ellipsis and never wrapped: the chips, the phase cards and the sensor labels. */
const NEVER_WRAPPED =
  "[data-region='header'] button, [data-region='phases'] li button, [role='switch']";

for (const look of LOOKS) {
  const { language } = look;
  for (const size of SIZES) {
    const label = `${language} ${look.theme} ${String(size.width)} x ${String(size.height)}`;
    test(`MX-104 the run screen keeps its sizes and cuts its texts with an ellipsis, never wraps or overlaps them (${label})`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      const patient = await openBoardMain(page, session, serverControl, size, look);
      const panel = new ControlPanelPage(page);
      expect(await documentScrolls(page), `${label}: the document scrolls`).toBe(false);
      expect((await boxOf(panel.header())).height, label).toBeCloseTo(HEADER_PX, 0);
      expect((await boxOf(panel.dock())).height, label).toBeCloseTo(DOCK_PX, 0);

      if (deskFits(size)) {
        expect(await patient.deskScrolls(), `${label}: the vitals section scrolls`).toBe(false);
      }

      // The fader of every channel keeps a track of 80 px or more in its direction, vertical or horizontal.
      for (const slider of await patient.vitalsCard().getByRole("slider").all()) {
        const box = await boxOf(slider);
        expect(Math.max(box.width, box.height), `${label}: a fader track`).toBeGreaterThanOrEqual(
          79.5,
        );
      }

      const regions = [
        panel.header(),
        page.locator("[data-region='phases']"),
        panel.content(),
        panel.dock(),
      ];
      for (const region of regions) {
        expect(await textOverlaps(region), `${label}: overlapping texts`).toEqual([]);
        expect(await smallTargets(region), `${label}: targets under 44 px`).toEqual([]);
        expect(await cutWithoutName(region), `${label}: a cut text without its name`).toEqual([]);
      }
      expect(
        await wrappedTexts(page.locator("body"), NEVER_WRAPPED),
        `${label}: wrapped texts`,
      ).toEqual([]);
    });
  }
}

for (const width of [360, 1180]) {
  for (const language of ["en", "uk"] as const) {
    test(`MX-105 the ${language === "uk" ? "Ukrainian" : "English"} run screen is not cut off at ${String(width)} px`, async ({
      page,
      session,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      await openBoardMain(
        page,
        session,
        serverControl,
        { width, height: 820 },
        {
          theme: "light",
          language,
        },
      );
      expect(await new UkrainianPage(page).cutOff()).toEqual([]);
    });
  }
}

/** One dialog, panel or menu of the run screen (MX-101) that axe checks. */
interface RunSurface {
  /** The name of the surface in the messages of the test. */
  readonly name: string;
  /** Opens it from the run screen of phase 6. */
  readonly open: () => Promise<void>;
}

/**
 * What proves that a surface is open: a menu, a frame over the content, or a dialog or panel. A
 * surface that stands over another one (the fail dialog over the NIBP dialog, the procedures over
 * the event sheet, the time field and the form of another drug inside the event sheet and the
 * catalogue) is found by its own name, so its parent being open is not enough.
 */
function shownBy(name: string, page: Page, panel: ControlPanelPage): Locator {
  switch (name) {
    case "more":
      return page.getByRole("menu");
    case "debrief":
    case "settings":
      return panel.frame();
    case "failNow":
      return page.getByRole("dialog", { name: /^(Fail now|Selhat teď)$/u });
    case "moreDrugs":
      return page.getByRole("dialog", { name: /^(More drugs|Další léky)$/u });
    case "moreProc":
      return page.getByRole("dialog", { name: /^(More procedures|Další výkon)$/u });
    case "eventTime":
      return page.getByRole("textbox", { name: /^(Run time \(m:ss\)|Čas běhu \(m:ss\))$/u });
    case "customDrug":
      return page.getByRole("textbox", { name: /^(Drug name|Název léku)$/u });
    default:
      return page.getByRole("dialog").last();
  }
}

/** The surfaces at phase 6 that need no device state of their own. */
function runSurfaces(
  page: Page,
  device: MonitorL15Page,
  panel: ControlPanelPage,
): readonly RunSurface[] {
  const patient = new PatientTabPage(page);
  const run = new RunPage(page);
  const sheet = new EventSheetPage(page);
  const menu = async (name: RegExp): Promise<void> => {
    await panel.more().click();
    await page.getByRole("menuitem", { name }).click();
  };
  const entry = async (systolic: string, diastolic: string): Promise<void> => {
    await patient.valueButton("NIBP").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").nth(0).fill(systolic);
    await dialog.getByRole("textbox").nth(1).fill(diastolic);
  };
  const apply = async (): Promise<void> => {
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^(Apply|Použít|Застосувати)$/u })
      .click();
  };
  const catalogue = async (): Promise<void> => {
    await sheet.open();
    await sheet
      .dialog()
      .getByRole("button", { name: /^(Search the catalogue…|Vyhledat v katalogu…)$/u })
      .click();
  };
  const prepared = async (): Promise<void> => {
    await patient.chooseMode("prepare");
    await patient.draftBy("HR", "120");
  };
  return [
    {
      name: "rhythms",
      open: async (): Promise<void> => {
        await patient.openRhythms();
        await patient.allRhythmsButton().click();
      },
    },
    {
      name: "ENTRYERR",
      open: async (): Promise<void> => {
        await patient.chooseMode("now");
        await entry("60", "90");
        await apply();
      },
    },
    {
      name: "ENTRY",
      open: async (): Promise<void> => {
        await prepared();
        await patient.valueButton("NIBP").click();
      },
    },
    {
      name: "changeTime",
      open: async (): Promise<void> => {
        const select = patient.changeTimeSelect();
        await select.selectOption({ index: (await select.locator("option").count()) - 1 });
      },
    },
    {
      name: "switchMode",
      open: async (): Promise<void> => {
        await prepared();
        await patient.modeOption("now").click();
      },
    },
    {
      name: "jump",
      open: async (): Promise<void> => {
        await run.phaseCard(/^7\. /u).click();
      },
    },
    {
      name: "tasks",
      open: async (): Promise<void> => {
        await run.openTasks();
      },
    },
    {
      name: "endScenario",
      open: async (): Promise<void> => {
        await run.openTasks();
        await run.panelButton(/^(End scenario|Ukončit scénář|Завершити сценарій)$/u).click();
      },
    },
    {
      name: "ecg",
      open: async (): Promise<void> => {
        await patient.advancedIcon("ecg").click();
      },
    },
    {
      name: "pads",
      open: async (): Promise<void> => {
        await patient.advancedIcon("pads").click();
      },
    },
    {
      name: "nibp",
      open: async (): Promise<void> => {
        await patient.advancedIcon("nibp").click();
      },
    },
    {
      name: "failNow",
      open: async (): Promise<void> => {
        await device.press("NIBP");
        await patient.advancedIcon("nibp").click();
        await page
          .getByRole("button", { name: /^(Fail now|Selhat teď|Завершити помилкою)$/u })
          .click();
      },
    },
    {
      name: "event",
      open: async (): Promise<void> => {
        await sheet.open();
      },
    },
    {
      name: "eventTime",
      open: async (): Promise<void> => {
        await sheet.open();
        await sheet.time(/^(other…|jiný…|інший…)$/u).click();
      },
    },
    { name: "moreDrugs", open: catalogue },
    {
      name: "customDrug",
      open: async (): Promise<void> => {
        await catalogue();
        await page
          .getByRole("dialog")
          .getByRole("button", { name: /(other drug|jiný lék|інший препарат)…$/iu })
          .click();
      },
    },
    {
      name: "moreProc",
      open: async (): Promise<void> => {
        await sheet.open();
        await sheet.tile(/^(More procedures…|Další výkon…|Інша процедура…)$/u).click();
      },
    },
    {
      name: "monitor",
      open: async (): Promise<void> => {
        await new DeviceTabPage(page).openPanel();
      },
    },
    {
      name: "addMonitor",
      open: async (): Promise<void> => {
        const tab = new DeviceTabPage(page);
        await tab.openPanel();
        await tab.addMonitor().click();
      },
    },
    {
      name: "settings",
      open: async (): Promise<void> => {
        await new DeviceTabPage(page).openPanel();
        await new DeviceSettingsPage(page).open();
      },
    },
    {
      name: "more",
      open: async (): Promise<void> => {
        await panel.more().click();
      },
    },
    {
      name: "debrief",
      open: async (): Promise<void> => {
        await panel.openDebriefing();
      },
    },
    {
      name: "units",
      open: async (): Promise<void> => {
        await menu(/^(Units|Jednotky|Одиниці)$/u);
      },
    },
    {
      name: "qr",
      open: async (): Promise<void> => {
        await panel.codeChip().click();
      },
    },
    {
      name: "language",
      open: async (): Promise<void> => {
        await menu(/^(Language|Jazyk|Мова)$/u);
      },
    },
    {
      name: "endRun",
      open: async (): Promise<void> => {
        await menu(/^(End run|Ukončit běh|Завершити прогін)$/u);
      },
    },
    {
      name: "endSession",
      open: async (): Promise<void> => {
        await menu(/^(End training|Ukončit trénink|Завершити тренування)$/u);
      },
    },
  ];
}

for (const scheme of ["light", "dark"] as const) {
  test(`MX-105 every dialog, panel and menu of the run screen passes axe in the ${scheme} theme`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(300_000);
    // Reduced motion: no colour is measured while it moves between two states.
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const device = await joinBoardMonitor(page, session);
    await runBoardScenario(session, serverControl, "rosc");
    const panel = await openBoardPanel(
      page,
      session,
      BOARD_SIZES.tablet,
      { theme: scheme, language: "en" },
      false,
    );
    // The device page paused the clock of the browser context; the check of axe needs the timers of the page.
    await page.clock.resume();
    await expectNoAxeViolations(page);
    for (const surface of runSurfaces(page, device, panel)) {
      await surface.open();
      // A step that opens nothing would let axe check the bare screen: the surface itself must be on screen.
      await expect(shownBy(surface.name, page, panel), `${surface.name} is open`).toBeVisible();
      await page.mouse.move(2, 2);
      await expectNoAxeViolations(page).catch((error: unknown) => {
        throw new Error(
          `${surface.name}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
      // The menu is not a dialog: Escape closes it (and the topmost dialog) before the screen comes back.
      await page.keyboard.press("Escape");
      await panel.showScreen();
    }
  });
}

for (const size of [
  { width: 360, height: 760 },
  BOARD_SIZES.phone,
  BOARD_SIZES.portrait,
  BOARD_SIZES.tablet,
]) {
  test(`MX-104 MX-81 the run time of one hour or more is not cut with an ellipsis in the dock (${String(size.width)} px)`, async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    // 1 h 5 min 7 s of run time: the widest reading the card has to show in practice.
    await serverControl.advanceClock(3_907_000);
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(size);
    await panel.open(session.sessionId, session.instructorToken);
    const time = panel.timer().getByTestId("timer-time");
    await expect(time).toHaveText(/^1:05:0\d$/u);
    const widths = await time.evaluate((element) => [element.scrollWidth, element.clientWidth]);
    expect(widths[0], `the run time is cut (${widths.join(" > ")})`).toBeLessThanOrEqual(
      (widths[1] ?? 0) + 1,
    );
    const holder = await boxOf(panel.timer());
    const digits = await boxOf(time);
    expect(digits.x + digits.width).toBeLessThanOrEqual(holder.x + holder.width + 0.5);
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`MX-105 the Pacing dialog passes axe in the ${scheme} theme`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await startPacingScene(device, session.instructor);
    await startPacer(device, session.instructor, serverControl, 70);
    await openBoardPanel(
      page,
      session,
      BOARD_SIZES.tablet,
      { theme: scheme, language: "en" },
      false,
    );
    // The device page paused the clock of the browser context; the check of axe needs the timers of the page.
    await page.clock.resume();
    const pacing = new PacingDialogPage(page);
    await pacing.chip().click();
    await expect(pacing.dialog()).toBeVisible();
    await page.mouse.move(2, 2);
    await expectNoAxeViolations(page);
  });
}

for (const [language, state] of [
  ["en", "pending"],
  ["cs", "pending"],
  ["en", "now"],
] as const) {
  test(`MX-104 the vitals section does not scroll at 1180 x 820 with the bar of a pending transition or with no bar (${language} ${state})`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    const patient = await openBoardScreen(page, session, serverControl, state, BOARD_SIZES.tablet, {
      theme: "light",
      language,
    });
    expect(await patient.deskScrolls()).toBe(false);
    // The fader track stays above the 80 px floor and the − and + row of the first channel lies inside the window.
    expect(
      (await boxOf(patient.vitalsCard().getByRole("slider").first())).height,
    ).toBeGreaterThanOrEqual(79.5);
    const steps = await boxOf(patient.stepButton("SpO2", "increase"));
    expect(steps.y + steps.height).toBeLessThanOrEqual(BOARD_SIZES.tablet.height - 108);
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`MX-56 MX-105 the run screen with the bar of drafts passes axe in the ${scheme} theme`, async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await joinBoardMonitor(page, session);
    await runBoardScenario(session, serverControl, "rosc");
    await openBoardPanel(
      page,
      session,
      BOARD_SIZES.tablet,
      { theme: scheme, language: "en" },
      false,
    );
    // The device page paused the clock of the browser context; the check of axe needs the timers of the page.
    await page.clock.resume();
    const patient = new PatientTabPage(page);
    await patient.chooseMode("prepare");
    await patient.draftBy("HR", "120");
    await expect(patient.draftBar()).toBeVisible();
    await page.mouse.move(2, 2);
    await expectNoAxeViolations(page);
  });
}
