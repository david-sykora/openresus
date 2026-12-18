import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page, ViewportSize } from "@playwright/test";

const PHONE = { width: 390, height: 844 } as const;
const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** One minute of run time has passed when the panel joins. */
const RUN_TIME_AT_JOIN_MS = 60_000;

/** The box of an element in CSS px. */
async function widthOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box?.width ?? 0;
}

/** The time that the analysis row shows, in seconds (the row shows it in every phase but `off`). */
function shownSeconds(text: string): number {
  const match = /(\d+):(\d{2})/u.exec(text);
  return match === null ? Number.NaN : Number(match[1]) * 60 + Number(match[2]);
}

/** The phase of the analysis row for that time: warn from 1:45, due from 2:00. */
function phaseAt(seconds: number): string {
  if (seconds >= 120) {
    return "due";
  }
  return seconds >= 105 ? "warn" : "counting";
}

/** Starts the run, lets a minute pass and opens the panel with its clock paused. */
async function openRunning(
  page: Page,
  session: TestSession,
  serverControl: ServerControl,
  size: ViewportSize = COMPACT,
): Promise<ControlPanelPage> {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(RUN_TIME_AT_JOIN_MS);
  await page.setViewportSize(size);
  const panel = new ControlPanelPage(page);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  return panel;
}

/** The part of a bounding box that the checks read. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The bounding box of a locator that is on the page. */
async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box");
  }
  return box;
}

/** The label of the event button stays on one line and the pause button is inside the timer slot. */
async function expectOneLinePerSlot(page: Page, panel: ControlPanelPage): Promise<void> {
  const opener = await new EventSheetPage(page).opener().boundingBox();
  expect(opener?.height ?? 0).toBeLessThanOrEqual(56);
  const timer = await boxOf(panel.timer());
  const pause = await boxOf(panel.timerButton(/^Pause run$/u));
  expect(pause.y).toBeGreaterThanOrEqual(timer.y);
  expect(pause.y + pause.height).toBeLessThanOrEqual(timer.y + timer.height);
}

/** What the phone check found: the elements of the dock that are cut or leave their slot. */
async function cutElementsOf(panel: ControlPanelPage): Promise<readonly string[]> {
  return panel.dock().evaluate((dock): string[] => {
    const inside = (inner: DOMRect, outer: DOMRect): boolean =>
      inner.left >= outer.left - 1 &&
      inner.right <= outer.right + 1 &&
      inner.top >= outer.top - 1 &&
      inner.bottom <= outer.bottom + 1;
    const problems: string[] = [];
    const dockBox = dock.getBoundingClientRect();
    for (const slot of dock.querySelectorAll("button, [role='group']")) {
      const slotBox = slot.getBoundingClientRect();
      const label = slot.textContent.slice(0, 24);
      if (!inside(slotBox, dockBox)) {
        problems.push(`slot outside the dock: ${label}`);
      }
      for (const part of slot.querySelectorAll("*")) {
        const box = part.getBoundingClientRect();
        const cutOff =
          part instanceof HTMLElement &&
          part.clientWidth > 0 &&
          (part.scrollWidth > part.clientWidth + 1 || part.scrollHeight > part.clientHeight + 1);
        if (box.width > 0 && (!inside(box, slotBox) || cutOff)) {
          problems.push(
            `${part.tagName.toLowerCase()} cut in "${label}": ${part.textContent.slice(0, 24)}`,
          );
        }
      }
    }
    return problems;
  });
}

/** The room around the text of a button, in px, and whether the button clips it. */
interface LabelRoom {
  readonly left: number;
  readonly right: number;
  readonly clipped: boolean;
}

/**
 * The text of a button has at least 6 px between it and each edge of the button and is not wider
 * than the button's content box.
 */
async function expectLabelHasRoom(button: Locator): Promise<void> {
  const room = await button.evaluate((element): LabelRoom => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return {
      left: text.left - box.left,
      right: box.right - text.right,
      clipped: element.scrollWidth > element.clientWidth,
    };
  });
  expect(room.clipped).toBe(false);
  expect(room.left).toBeGreaterThanOrEqual(6);
  expect(room.right).toBeGreaterThanOrEqual(6);
}

/** The widths of the dock checks: phone, compact and full density. */
const DOCK_WIDTHS = [
  ["390", PHONE],
  ["1180", COMPACT],
  ["1920", LARGE],
] as const;

/** The size of every place of the dock, to compare states. */
interface PlaceBoxes {
  readonly cpr: string;
  readonly time: string;
  readonly event: string;
}

/** The rounded boxes of the three places of the dock: CPR, the time card and "+ Record an event". */
async function placesOf(page: Page, panel: ControlPanelPage): Promise<PlaceBoxes> {
  const round = async (locator: Locator): Promise<string> => {
    const box = await boxOf(locator);
    return [box.x, box.y, box.width, box.height].map((value) => Math.round(value)).join(",");
  };
  const cpr = await round(panel.cpr());
  const event = await round(new EventSheetPage(page).opener());
  // From 700 px the time card is one box; below it the analysis tile and the run side are two.
  const wide = (page.viewportSize()?.width ?? 0) >= 700;
  const time = wide
    ? await round(panel.timeCard())
    : `${await round(panel.analysis())}|${await round(panel.timer())}`;
  return { cpr, time, event };
}

/** MX-81: the run button is 44 x 44 px and inside the run side, and nothing of the time card overflows. */
async function expectTimeCardFits(panel: ControlPanelPage): Promise<void> {
  const button = await boxOf(panel.timerButton(/^(Start|Pause|Resume) run$/u));
  expect(Math.round(button.width)).toBe(44);
  expect(Math.round(button.height)).toBe(44);
  const side = await boxOf(panel.timer());
  expect(button.x).toBeGreaterThanOrEqual(side.x - 0.5);
  expect(button.x + button.width).toBeLessThanOrEqual(side.x + side.width + 0.5);
  expect(button.y).toBeGreaterThanOrEqual(side.y - 0.5);
  expect(button.y + button.height).toBeLessThanOrEqual(side.y + side.height + 0.5);
  expect(await cutElementsOf(panel)).toEqual([]);
}

test.describe("control panel dock", () => {
  for (const [name, size] of DOCK_WIDTHS) {
    test(`RS-04 MX-80 keeps the dock 108 px high at ${name} px and its three places in the order CPR, time card, + Record an event`, async ({
      page,
      session,
      serverControl,
    }) => {
      const panel = await openRunning(page, session, serverControl, size);
      expect((await boxOf(panel.dock())).height).toBeCloseTo(108, 0);
      const [cpr, event] = await Promise.all([
        boxOf(panel.cpr()),
        boxOf(new EventSheetPage(page).opener()),
      ]);
      const time = await boxOf(panel.analysis());
      expect(cpr.x).toBeLessThan(time.x);
      expect(time.x).toBeLessThan(event.x);
    });
  }

  test("MX-81 makes the time card one 312 px card from 700 px and two cards below it", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await openRunning(page, session, serverControl, COMPACT);
    expect(await widthOf(panel.timeCard())).toBeCloseTo(312, 0);
    const analysis = await boxOf(panel.analysis());
    const side = await boxOf(panel.timer());
    const card = await boxOf(panel.timeCard());
    expect(analysis.x).toBeGreaterThanOrEqual(card.x);
    expect(side.x + side.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    expect(analysis.x + analysis.width).toBeLessThanOrEqual(side.x + 0.5);
    await page.setViewportSize(PHONE);
    const phoneAnalysis = await boxOf(panel.analysis());
    const phoneSide = await boxOf(panel.timer());
    expect(Math.round(phoneAnalysis.width)).toBe(84);
    expect(Math.round(phoneSide.width)).toBe(96);
    expect(phoneAnalysis.x + phoneAnalysis.width).toBeLessThanOrEqual(phoneSide.x);
  });

  for (const [name, size] of DOCK_WIDTHS) {
    test(`MX-80 never moves a place of the dock at ${name} px between preparation, running, paused, CPR on and an analysis that is due`, async ({
      page,
      session,
      serverControl,
    }) => {
      await page.setViewportSize(size);
      const panel = new ControlPanelPage(page);
      await panel.openFrozen(session.sessionId, session.instructorToken);
      await expect(panel.timer()).toHaveAttribute("data-state", "ready");
      const before = await placesOf(page, panel);
      await expectTimeCardFits(panel);
      await session.instructor.command({ type: "startRun" });
      await expect(panel.timer()).toHaveAttribute("data-state", "running");
      expect(await placesOf(page, panel)).toEqual(before);
      await session.instructor.command({ type: "pauseRun" });
      await expect(panel.timer()).toHaveAttribute("data-state", "paused");
      expect(await placesOf(page, panel)).toEqual(before);
      await expectTimeCardFits(panel);
      await session.instructor.command({ type: "resumeRun" });
      await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
      await serverControl.advanceClock(PATIENT_TICK_MS);
      await expect(panel.cpr()).toHaveAttribute("data-state", "on");
      expect(await placesOf(page, panel)).toEqual(before);
      await serverControl.advanceClock(125_000);
      await page.clock.runFor(125_000);
      await expect(panel.analysis()).toHaveAttribute("data-phase", "due");
      expect(await placesOf(page, panel)).toEqual(before);
      await expectTimeCardFits(panel);
    });
  }

  for (const [name, size] of DOCK_WIDTHS) {
    test(`MX-81 keeps the run button 44 px and inside its card at ${name} px while the analysis warns and is due`, async ({
      page,
      session,
      serverControl,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
      await serverControl.advanceClock(105_000);
      await page.setViewportSize(size);
      const panel = new ControlPanelPage(page);
      await panel.openFrozen(session.sessionId, session.instructorToken);
      await panel.readClockAfterJoin();
      await expect(panel.analysis()).toHaveAttribute("data-phase", "warn");
      await expectTimeCardFits(panel);
      await page.clock.runFor(15_000);
      await expect(panel.analysis()).toHaveAttribute("data-phase", "due");
      await expectTimeCardFits(panel);
    });
  }

  test("MX-81 MX-85 dims the time card with the dock and disables its two buttons while the connection is down", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({ type: "pauseRun" });
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
    await page.context().setOffline(true);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "false");
    await expect(panel.timerButton(/^Resume run$/u)).toBeDisabled();
    await expect(panel.analysis()).toBeDisabled();
    await expectTimeCardFits(panel);
  });

  test("MX-80 reads '+ Event' below 700 px and '+ Record an event' from it, and shows the hint from 1100 px only", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await openRunning(page, session, serverControl, PHONE);
    const hint = panel.dock().getByText("drug · call · procedure");
    const opener = new EventSheetPage(page).opener();
    await expect(opener).toHaveText("+ Event");
    await expect(hint).toBeHidden();
    await expectOneLinePerSlot(page, panel);
    await page.setViewportSize({ width: 699, height: 820 });
    await expect(opener).toHaveText("+ Event");
    await page.setViewportSize({ width: 700, height: 820 });
    await expect(opener).toHaveText("+ Record an event");
    await expect(hint).toBeHidden();
    await page.setViewportSize({ width: 1099, height: 820 });
    await expect(hint).toBeHidden();
    await page.setViewportSize({ width: 1100, height: 820 });
    await expect(hint).toBeVisible();
    await expect(page.getByRole("button", { name: /Undo|Zpět/u })).toHaveCount(0);
  });

  for (const language of ["en", "cs", "uk"] as const) {
    test(`MX-80 MX-81 at 390 px in ${language} nothing of the dock is cut and the label of the event button has room on both sides`, async ({
      page,
      session,
      serverControl,
    }) => {
      await session.instructor.command({ type: "startRun" });
      await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
      await serverControl.advanceClock(20_000);
      await page.setViewportSize(PHONE);
      const panel = new ControlPanelPage(page);
      if (language === "cs") {
        await panel.useCzech();
      } else if (language === "uk") {
        await panel.useUkrainian();
      }
      await panel.openFrozen(session.sessionId, session.instructorToken);
      await panel.readClockAfterJoin();
      await expect(panel.cpr()).toHaveAttribute("data-state", "on");
      expect(await cutElementsOf(panel)).toEqual([]);
      await expectLabelHasRoom(new EventSheetPage(page).opener());
      await serverControl.advanceClock(100_000);
      await page.clock.runFor(100_000);
      await expect(panel.analysis()).toHaveAttribute("data-phase", "due");
      expect(await cutElementsOf(panel)).toEqual([]);
      await session.instructor.command({ type: "pauseRun" });
      await expect(panel.timer()).toHaveAttribute("data-state", "paused");
      expect(await cutElementsOf(panel)).toEqual([]);
    });
  }

  test("MX-80 MX-81 at 390 px the on state, the warning and analysis now stay whole inside their places", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
    await serverControl.advanceClock(20_000);
    await page.setViewportSize(PHONE);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    await expect(panel.cpr()).toHaveAttribute("data-state", "on");
    await expect(panel.analysis()).toContainText("since analysis");
    expect(await cutElementsOf(panel)).toEqual([]);
    await serverControl.advanceClock(85_000);
    const later = await page.context().newPage();
    await later.setViewportSize(PHONE);
    const laterPanel = new ControlPanelPage(later);
    await laterPanel.openFrozen(session.sessionId, session.instructorToken);
    await laterPanel.readClockAfterJoin();
    await expect(laterPanel.analysis()).toHaveAttribute("data-phase", "warn");
    expect(await cutElementsOf(laterPanel)).toEqual([]);
    await later.clock.runFor(15_000);
    await expect(laterPanel.analysis()).toHaveAttribute("data-phase", "due");
    await expect(laterPanel.analysis()).toContainText("analyse now");
    expect(await cutElementsOf(laterPanel)).toEqual([]);
  });

  test("MX-80 shows the CPR slot off, in need for a rhythm without a pulse, and on with the CPR duration", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "vf-coarse" }),
    );
    const panel = await openRunning(page, session, serverControl);
    const cpr = panel.cpr();
    await expect(cpr).toHaveAttribute("data-state", "need");
    await expect(cpr).toContainText("no pulse · not running");
    await cpr.click();
    await expect(cpr).toHaveAttribute("aria-pressed", "true");
    // The slot stays pending until the tick after the command: a tick that runs before the command
    // has reached the server would leave it pending, so the server is asked first.
    await expect.poll(() => session.instructor.eventsOfType("setFlags")).toHaveLength(1);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(cpr).toHaveAttribute("data-state", "on");
    await expect(cpr).toContainText("running · tap to stop");
    await expect(cpr.getByTestId("cpr-duration")).toBeVisible();
    await cpr.click();
    await expect.poll(() => session.instructor.eventsOfType("setFlags")).toHaveLength(2);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(cpr).toHaveAttribute("data-state", "need");
  });

  test("MX-81 starts the run from preparation with the run side", async ({ page, session }) => {
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.timer().getByTestId("timer-caption")).toHaveText("ready");
    await expect(panel.timer().getByTestId("timer-time")).toHaveText("0:00");
    await panel.timerButton(/^Start run$/u).click();
    await expect.poll(() => session.instructor.eventsOfType("startRun")).toHaveLength(1);
    await expect(panel.timer().getByTestId("timer-caption")).toHaveText("run");
  });

  test("MX-81 pauses and resumes the run: the paused time is left out of the run time", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await openRunning(page, session, serverControl);
    // The timer reads the session time once when it is drawn and then once a second of page time,
    // and a paused page clock can leave the first reading at 0:00 (see readClockAfterJoin), so the
    // minute of the join is read where the server has stamped it: in the paused timer. The
    // running timer is read at the end, after the clock has moved.
    await panel.timerButton(/^Pause run$/u).click();
    await expect.poll(() => session.instructor.eventsOfType("runPaused")).toHaveLength(1);
    const caption = panel.timer().getByTestId("timer-caption");
    await expect(caption).toHaveText("paused");
    await expect(panel.timer()).toHaveAttribute("data-state", "paused");
    await expect(panel.timer().getByTestId("timer-time")).toHaveText("1:00");
    const frozen = await panel.timer().getByTestId("timer-time").textContent();
    await serverControl.advanceClock(30_000);
    await page.clock.runFor(30_000);
    await expect(panel.timer().getByTestId("timer-time")).toHaveText(frozen ?? "");
    await panel.timerButton(/^Resume run$/u).click();
    await expect.poll(() => session.instructor.eventsOfType("runResumed")).toHaveLength(1);
    await expect(caption).toHaveText("run");
    await expect(panel.timer().getByTestId("timer-time")).toHaveText("1:00");
  });

  test("MX-81 counts from the CPR start, warns from 1:45 and is due from 2:00 with the server", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
    await serverControl.advanceClock(100_000);
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.openFrozen(session.sessionId, session.instructorToken);
    await panel.readClockAfterJoin();
    const analysis = panel.analysis();
    // The dock moves one second of page time at a time, so every second of the minute before and
    // after both boundaries is read once. The phase must change exactly where the shown time
    // reaches 1:45 and 2:00, whatever fraction of a second the clock offset has (an offset that the
    // page measures a second early or late shifts every reading alike). The row is off until the
    // flag and the log of the CPR start have reached the panel. It must also be counting before the
    // first reading: a reading between the first draw of the row and the arrival of the log of the
    // CPR start can see `off`.
    await expect(analysis).toHaveAttribute("data-phase", "counting");
    const readings = new Set<string>();
    for (let step = 0; step < 24; step += 1) {
      const phase = await analysis.getAttribute("data-phase");
      const text = (await analysis.textContent()) ?? "";
      const seconds = shownSeconds(text);
      expect(phase, `after ${String(step)} s of page time`).toBe(phaseAt(seconds));
      // The row counts from the CPR start until it is due, then it asks for the analysis.
      expect(text, `after ${String(step)} s of page time`).toContain(
        phase === "due" ? "analyse now" : "since analysis",
      );
      readings.add(`${phase ?? "?"}@${String(seconds)}`);
      await page.clock.runFor(1000);
    }
    expect([...readings]).toEqual(
      expect.arrayContaining(["counting@104", "warn@105", "warn@119", "due@120"]),
    );
    await expect(analysis).toContainText("analyse now");
    await analysis.click();
    await expect.poll(() => session.instructor.eventsOfType("rhythmAnalysed")).toHaveLength(1);
    await expect(analysis).toHaveAttribute("data-phase", "counting");
    await expect(analysis).toContainText("since analysis");
  });

  test("MX-81 is muted and reads –:–– with the caption since last analysis while CPR is off, and a tap still records an analysis", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await openRunning(page, session, serverControl);
    const analysis = panel.analysis();
    await expect(analysis).toHaveAttribute("data-phase", "off");
    await expect(analysis).toContainText("since last analysis");
    await expect(analysis).toContainText("–:––");
    await analysis.click();
    await expect.poll(() => session.instructor.eventsOfType("rhythmAnalysed")).toHaveLength(1);
  });

  test("MX-81 gives the analysis tile one height in every phase and a bar in the accent, warn and danger colour", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({ type: "setFlags", flags: { cprInProgress: true } });
    const heights = new Set<number>();
    const colours = new Map<string, string>();
    // A panel opened at each time reads its phase at once: 0:20, 1:45, 2:00, and CPR off.
    for (const [phase, advanceMs] of [
      ["counting", 20_000],
      ["warn", 85_000],
      ["due", 15_000],
      ["off", 0],
    ] as const) {
      if (advanceMs > 0) {
        await serverControl.advanceClock(advanceMs);
      }
      if (phase === "off") {
        await session.instructor.command({ type: "setFlags", flags: { cprInProgress: false } });
      }
      const opened = await page.context().newPage();
      await opened.setViewportSize(COMPACT);
      const panel = new ControlPanelPage(opened);
      await panel.openFrozen(session.sessionId, session.instructorToken);
      await panel.readClockAfterJoin();
      await expect(panel.analysis()).toHaveAttribute("data-phase", phase);
      colours.set(
        phase,
        await panel
          .analysis()
          .getByTestId("analysis-bar")
          .evaluate((element): string => getComputedStyle(element).backgroundColor),
      );
      heights.add(Math.round((await panel.analysis().boundingBox())?.height ?? 0));
      await opened.close();
    }
    expect(heights.size).toBe(1);
    expect(new Set([colours.get("counting"), colours.get("warn"), colours.get("due")]).size).toBe(
      3,
    );
    expect(colours.get("off")).toBe(colours.get("counting"));
  });

  test("MX-80 MX-25 opens the event dialog from the dock and the chronology of the debriefing shows the entry", async ({
    page,
    session,
    serverControl,
  }) => {
    await openRunning(page, session, serverControl);
    const sheet = new EventSheetPage(page);
    await sheet.open();
    await sheet.dose("Adrenaline 1 mg").click();
    await expect.poll(() => session.instructor.eventsOfType("recordEvent")).toHaveLength(1);
    await expect(sheet.dialog()).toBeHidden();
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(debriefing.entry("Adrenaline")).toBeVisible();
  });

  test("MX-80 MX-83 the dock is dimmed while the connection is down and hidden after the run ended, when the bar says so", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
    await page.context().setOffline(true);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "false");
    await page.context().setOffline(false);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
    await session.instructor.command({ type: "endRun" });
    await expect(panel.dock()).toBeHidden();
    await expect(panel.endedBar()).toContainText(/Run ended · \d+:\d\d · the training stays open/u);
    await expect(panel.header()).not.toContainText("Run ended");
  });
});
