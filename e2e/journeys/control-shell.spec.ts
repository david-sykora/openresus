import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { NoticeScreen } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { InstructorConnection, PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { startPacer, startPacingScene } from "../support/pacing-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { NoticeKind } from "../pages/run.page.js";
import type { Locator, Page } from "@playwright/test";

/** A window size in CSS px. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/** A box in CSS px. */
interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const PHONE = { width: 390, height: 844 } as const;
const TABLET = { width: 800, height: 900 } as const;
const PORTRAIT = { width: 820, height: 1180 } as const;
const COMPACT = { width: 1180, height: 820 } as const;
const WIDE = { width: 1440, height: 900 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** The five sizes of the finished screen: phone, portrait tablet, landscape tablet, wide and large. */
const FIVE_SIZES = [PHONE, PORTRAIT, COMPACT, WIDE, LARGE] as const;

/** The gap of the layout description: 16 px, 20 px from `--wide` (MX-91). */
const GAP_PX = { compact: 16, wide: 20 } as const;

/** Expects the open menu to lie completely inside the window (FX-01). */
async function expectMenuInsideWindow(page: Page): Promise<void> {
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  await expect
    .poll(async () => {
      const box = await menu.boundingBox();
      if (box === null || viewport === null) {
        return false;
      }
      return (
        box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= viewport.width &&
        box.y + box.height <= viewport.height
      );
    })
    .toBe(true);
}

/** The least width the title block keeps: 5 rem. */
const TITLE_MIN_PX = 80;

/** The parts of the run screen whose places the width decides, read in one go. */
interface RunLayout {
  readonly card: PageBox;
  readonly desk: PageBox;
  readonly contentScrolls: boolean;
}

/** The current of the pacer that the header test uses; the chip shows from any current. */
const PACING_CURRENT_MA = 70;

/** Expects a box to lie inside the header and the window. */
function expectInside(box: PageBox, header: PageBox, width: number, label: string): void {
  expect(box.y, label).toBeGreaterThanOrEqual(header.y);
  expect(box.y + box.height, label).toBeLessThanOrEqual(header.y + header.height);
  expect(box.x, label).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, label).toBeLessThanOrEqual(width + 0.5);
}

/** Expects the boxes to stand side by side; the first two (the title and the patient line) share a column. */
function expectSideBySide(boxes: readonly PageBox[], label: string): void {
  for (const [index, box] of boxes.entries()) {
    for (const [other, next] of boxes.entries()) {
      if (other <= index || (index === 0 && other === 1)) {
        continue;
      }
      const apart = box.x + box.width <= next.x + 0.5 || next.x + next.width <= box.x + 0.5;
      expect(apart, `${label}: ${JSON.stringify([box, next])}`).toBe(true);
    }
  }
}

/** Expects the label of the monitor chip, and from 700 px of the code chip, not to be cut off. */
async function expectChipsWhole(
  panel: ControlPanelPage,
  label: string,
  width: number,
): Promise<void> {
  const whole = [panel.monitorChip(), ...(width >= 700 ? [panel.codeChip()] : [])];
  for (const chip of whole) {
    const cut = await chip
      .locator("> span:not([aria-hidden])")
      .evaluate((element) => element.scrollWidth > element.clientWidth);
    expect(cut, `${label}: a chip label is cut off`).toBe(false);
  }
}

/**
 * Expects the header of the run screen to be one 60 px line whose parts do not overlap, stay inside it
 * and are not cut off where their words must show: the monitor chip at every width ("Monitor" below
 * 700 px, the full words from it), the code chip from 700 px, and the title block keeps 5 rem. The
 * pacing chip may be cut with an ellipsis, it is the one that gives way.
 */
async function expectHeaderFits(
  panel: ControlPanelPage,
  label: string,
  width: number,
): Promise<void> {
  await expect(panel.monitorChip(), label).toBeVisible();
  const header = await boxOf(panel.header());
  expect(header.height, label).toBeCloseTo(60, 0);
  const pacing = panel.header().getByRole("button", { name: /^(Pacing|Stimulace|Стимуляція)/u });
  await expect(pacing, label).toBeVisible();
  const parts = [
    panel.title(),
    panel.header().locator("p").first(),
    pacing,
    panel.monitorChip(),
    panel.more(),
  ];
  if (width >= 700) {
    parts.push(panel.codeChip());
  }
  const boxes: PageBox[] = [];
  for (const part of parts) {
    const box = await boxOf(part);
    expectInside(box, header, width, label);
    boxes.push(box);
  }
  expectSideBySide(boxes, label);
  expect(boxes[0]?.width ?? 0, label).toBeGreaterThanOrEqual(TITLE_MIN_PX - 1);
  await expectChipsWhole(panel, label, width);
}

/** What the header guard needs of the session that the test created. */
interface CreatedSession {
  readonly sessionId: string;
  readonly instructorToken: string;
}

/** A label of the longest allowed length (`MAX_DEVICE_LABEL_LENGTH`, 40 characters). */
const LONG_LABEL = "Resuscitation room, bed 4, left monitor.";

/**
 * Expects a 40-character instructor label on the controlled monitor, in the long state ("<label> ·
 * disconnected · +1") with the pacing chip, to be cut inside its chip at 700 px: "More" and the
 * code chip stay inside the window and the header does not grow wider than it (MX-72).
 */
async function expectLongLabelFits(
  page: Page,
  panel: ControlPanelPage,
  instructor: InstructorConnection,
  created: CreatedSession,
): Promise<void> {
  const target = instructor.joinedDevices().find((device) => device.deviceId === "monitor-c3");
  expect(target).toBeDefined();
  if (target === undefined) {
    return;
  }
  await instructor.command(
    InstructorCommandSchema.parse({
      type: "setDeviceLabel",
      deviceInstanceId: target.deviceInstanceId,
      label: LONG_LABEL,
    }),
  );
  for (const width of [700, 800]) {
    await page.setViewportSize({ width, height: 820 });
    await panel.open(created.sessionId, created.instructorToken);
    await expect(panel.monitorChip()).toContainText(LONG_LABEL.slice(0, 12));
    const label = `long label ${String(width)} px`;
    const header = await boxOf(panel.header());
    for (const part of [panel.monitorChip(), panel.codeChip(), panel.more()]) {
      expectInside(await boxOf(part), header, width, label);
    }
    const wider = await panel
      .header()
      .evaluate((element) => element.scrollWidth > element.clientWidth);
    expect(wider, `${label}: the header is wider than the window`).toBe(false);
  }
}

/** The box of one text of an element on the page. */
interface TextBox {
  readonly text: string;
  readonly rect: DOMRect;
}

/**
 * The pairs of texts inside an element whose boxes overlap by more than 1 px in both directions
 * (MX-93: nothing overlaps). Every text node of the element is one box; a text that is hidden for the
 * eye (a description only for assistive technology) takes no room and is left out.
 */
async function textOverlaps(element: Locator): Promise<readonly string[]> {
  return element.evaluate((root) => {
    const boxOf = (node: Node): TextBox | undefined => {
      const text = (node.textContent ?? "").trim();
      const holder = node.parentElement;
      if (text === "" || holder === null || getComputedStyle(holder).clipPath !== "none") {
        return undefined;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 ? { text, rect } : undefined;
    };
    const overlap = (first: DOMRect, second: DOMRect): boolean =>
      Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1 &&
      Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1;
    const boxes: TextBox[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const box = boxOf(node);
      if (box !== undefined) {
        boxes.push(box);
      }
    }
    return boxes.flatMap((first, index) =>
      boxes
        .slice(index + 1)
        .filter((second) => overlap(first.rect, second.rect))
        .map((second) => `${first.text} / ${second.text}`),
    );
  });
}

/** Whether the document scrolls in either direction. */
async function documentScrolls(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const element = document.scrollingElement;
    return element === null
      ? true
      : element.scrollHeight !== window.innerHeight || element.scrollWidth !== window.innerWidth;
  });
}

/** Opens one entry of the "More" menu. */
async function openMenuItem(page: Page, name: RegExp): Promise<void> {
  await page.getByRole("button", { name: /More|Více/u }).click();
  await page.getByRole("menuitem", { name }).click();
}

/** Clicks on the scrim next to the surface: the top-left corner of the window. */
async function clickOutside(page: Page): Promise<void> {
  await page.mouse.click(4, 4);
}

async function startedPanel(
  page: Page,
  session: TestSession,
  size: WindowSize,
): Promise<ControlPanelPage> {
  await page.setViewportSize(size);
  const panel = new ControlPanelPage(page);
  await panel.open(session.sessionId, session.instructorToken);
  return panel;
}

/** The distance in px from the end of one box to the start of the next, measured on the page. */
async function boxOf(locator: Locator): Promise<PageBox> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
}

/**
 * The rhythm card, the desk and the content of the run screen, read together in one evaluation, so
 * the boxes always belong to the same layout. `undefined` while one of them is not on the page.
 */
async function readRunLayout(
  panel: ControlPanelPage,
  patient: PatientTabPage,
): Promise<RunLayout | undefined> {
  // The content holds the other two, and the rhythm card stands before the desk in the document.
  const parts = await panel
    .content()
    .or(patient.rhythmCard())
    .or(patient.vitalsCard())
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return {
          box: { x, y, width, height },
          scrolls: element.scrollHeight > element.clientHeight,
        };
      }),
    );
  const [content, card, desk, ...others] = parts;
  if (content === undefined || card === undefined || desk === undefined || others.length > 0) {
    return undefined;
  }
  return { card: card.box, desk: desk.box, contentScrolls: content.scrolls };
}

/** The layout of the run screen once three reads in a row agree. */
async function settledRunLayout(
  panel: ControlPanelPage,
  patient: PatientTabPage,
): Promise<RunLayout> {
  let settled: RunLayout | undefined;
  let lastRead = "";
  let sameReads = 0;
  await expect
    .poll(
      async (): Promise<number> => {
        settled = await readRunLayout(panel, patient);
        const read = JSON.stringify(settled);
        sameReads = settled !== undefined && read === lastRead ? sameReads + 1 : 0;
        lastRead = read;
        return sameReads;
      },
      { message: "The layout of the run screen does not settle", intervals: [100] },
    )
    .toBeGreaterThanOrEqual(2);
  if (settled === undefined) {
    throw new Error("The run screen has no settled layout");
  }
  return settled;
}

test.describe("control panel shell", () => {
  test("CP-01 keeps the token out of the address and survives a reload", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(page.getByRole("button", { name: "Start run" })).toBeVisible();
    await expect(panel.header().getByText(session.sessionCode)).toBeVisible();
    expect(page.url().includes("#")).toBe(false);
    expect(page.url().includes(session.instructorToken)).toBe(false);
    await page.reload();
    await expect(page.getByRole("button", { name: "Start run" })).toBeVisible();
    expect(page.url().includes(session.instructorToken)).toBe(false);
  });

  test("MX-90 MX-72 marks the monitor chip, and no navigation entry, only while a device needs attention", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    // No instance yet: the waiting monitor needs the same attention marker.
    await expect(panel.monitorChip()).toHaveAttribute("data-attention", "");
    await expect(page.getByTestId("nav-attention")).toHaveCount(0);

    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await expect(panel.monitorChip()).not.toHaveAttribute("data-attention", "");
    await new DeviceTabPage(page).openPanel();
    await expect(page.getByText("MonitorL15").first()).toBeVisible();
    await expect(page.getByText("!")).toHaveCount(0);
    await page.keyboard.press("Escape");

    await devicePage.close();
    await expect(panel.monitorChip()).toHaveAttribute("data-attention", "");
  });

  test("shows CPR from the snapshot after the patient tick", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const cpr = panel.cpr();
    await expect(cpr).toContainText("not running");
    await cpr.click();
    await expect(cpr).toHaveAttribute("aria-pressed", "true");
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(cpr).toContainText("running · tap to stop");
    await expect(cpr).toHaveAttribute("aria-pressed", "true");
  });

  test("disables commands while the connection is down", async ({ page, session }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.cpr()).toBeEnabled();
    await page.context().setOffline(true);
    await expect(page.getByText("Connection lost – reconnecting…")).toBeVisible();
    await expect(panel.cpr()).toBeDisabled();
    await page.context().setOffline(false);
    await expect(page.getByText("Connection lost – reconnecting…")).toBeHidden();
    await expect(panel.cpr()).toBeEnabled();
  });

  test("MX-85 stands the bar under the strip while the connection is down, dims the content and the dock, describes every disabled control by it and keeps More, the panels and the dialogs open", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
    await expect(panel.offlineBar()).toHaveCount(0);
    // The panel is loaded on its first opening, which needs the network: open it once while it is there.
    await panel.monitorChip().click();
    const monitors = page.getByRole("dialog", { name: /^(Monitor|Монітор)$/u });
    await expect(monitors).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(monitors).toBeHidden();
    await page.context().setOffline(true);
    const bar = panel.offlineBar();
    await expect(bar).toHaveText("Connection lost – reconnecting…");
    await expect(bar).toHaveAttribute("role", "status");
    const header = await boxOf(panel.header());
    const barBox = await boxOf(bar);
    const content = await boxOf(panel.content());
    expect(barBox.y).toBeGreaterThanOrEqual(header.y + header.height - 0.5);
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(content.y + 0.5);
    await expect(panel.content()).toHaveAttribute("data-enabled", "false");
    await expect(panel.dock()).toHaveAttribute("data-enabled", "false");
    const barId = await bar.getAttribute("id");
    for (const control of [
      panel.cpr(),
      panel.timerButton(/^Pause run$/u),
      panel.analysis(),
      page.getByRole("button", { name: /^Increase HR$/u }),
    ]) {
      await expect(control).toBeDisabled();
      await expect(control).toHaveAttribute("aria-describedby", barId ?? "");
    }
    // The menu, its dialogs and the panels open and show their content.
    await openMenuItem(page, /^(Units|Jednotky|Одиниці)$/u);
    const units = page.getByRole("dialog", { name: /^(Units|Jednotky|Одиниці)$/u });
    await expect(units).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(units).toBeHidden();
    await panel.monitorChip().click();
    await expect(monitors).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(monitors).toBeHidden();
    await page.context().setOffline(false);
    await expect(panel.offlineBar()).toHaveCount(0);
    await expect(panel.content()).toHaveAttribute("data-enabled", "true");
    await expect(panel.cpr()).not.toHaveAttribute("aria-describedby", /./u);
  });

  test("MX-85 greys the content and the dock and shows the bar at 390 px, where the bar is the first bar", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, PHONE);
    await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
    await page.context().setOffline(true);
    await expect(panel.offlineBar()).toBeVisible();
    await expect(panel.dock()).toHaveAttribute("data-enabled", "false");
    const bar = await boxOf(panel.offlineBar());
    expect(bar.x).toBeGreaterThanOrEqual(0);
    expect(bar.x + bar.width).toBeLessThanOrEqual(PHONE.width + 0.5);
    await page.context().setOffline(false);
  });

  for (const scenario of [false, true]) {
    test(`MX-90 draws no navigation, no rail and no view switch at any width ${scenario ? "with" : "without"} a scenario`, async ({
      page,
      session,
    }) => {
      if (scenario) {
        await session.instructor.command(
          InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
        );
      }
      await session.instructor.command({ type: "startRun" });
      const panel = new ControlPanelPage(page);
      for (const size of FIVE_SIZES) {
        await page.setViewportSize(size);
        await panel.open(session.sessionId, session.instructorToken);
        await expect(panel.content()).toBeVisible();
        const label = `${String(size.width)} px`;
        await expect(page.getByRole("navigation"), label).toHaveCount(0);
        await expect(page.locator('[data-region="nav"]'), label).toHaveCount(0);
        for (const name of [/^(Patient|Pacient)$/u, /^Devices/u, /^(Scenario|Scénář)$/u]) {
          await expect(page.getByRole("button", { name }), label).toHaveCount(0);
        }
        await expect(
          page.getByRole("region", { name: /^(Patient|Pacient)$/u }),
          label,
        ).toBeVisible();
      }
    });
  }

  test("MX-90 neither reads nor writes openresus.controlPanel.tab.v1: the screen shows whatever it holds, and it is not written", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.addInitScript(() => {
      localStorage.setItem("openresus.controlPanel.tab.v1", "debriefing");
    });
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    await page.goto(`/control/${session.sessionId}#t=${session.instructorToken}`);
    await expect(panel.dock()).toBeVisible();
    await expect(page.getByRole("region", { name: /^(Patient|Pacient)$/u })).toBeVisible();
    await expect(panel.frame()).toHaveCount(0);
    await panel.openDebriefing();
    await panel.backToRun().click();
    expect(await page.evaluate(() => localStorage.getItem("openresus.controlPanel.tab.v1"))).toBe(
      "debriefing",
    );
  });

  test("MX-91 MX-24 the document never scrolls and the grid keeps the header and the dock in place at five sizes, in the screen and in the frame, with no right column", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    for (const size of FIVE_SIZES) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await expect(panel.dock()).toBeVisible();
      for (const framed of [false, true]) {
        if (framed) {
          await panel.openDebriefing();
        }
        const scrolls = await page.evaluate(() => {
          const element = document.scrollingElement;
          return element === null
            ? true
            : element.scrollHeight !== window.innerHeight ||
                element.scrollWidth !== window.innerWidth;
        });
        expect(scrolls, `${String(size.width)} px, framed ${String(framed)}`).toBe(false);
        const header = await boxOf(panel.header());
        expect(header.y).toBe(0);
        expect(header.height).toBeCloseTo(60, 0);
        const dock = await boxOf(panel.dock());
        expect(Math.abs(dock.y + dock.height - size.height)).toBeLessThanOrEqual(1);
        expect(dock.height).toBeCloseTo(108, 0);
        await expect(page.getByRole("complementary")).toHaveCount(0);
      }
    }
  });

  test("MX-91 the content has the same gap to the strip and to the window edge (16 px, 20 px from --wide) and runs to both edges of the window", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    for (const [size, gap] of [
      [COMPACT, GAP_PX.compact],
      [WIDE, GAP_PX.wide],
    ] as const) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      const area = await boxOf(panel.content());
      const rhythm = await boxOf(new PatientTabPage(page).rhythmCard());
      // The phase strip of the scenario stands between the header and the content (MX-10).
      const above = await boxOf(page.locator("[data-region='phases']"));
      expect(rhythm.y - (above.y + above.height)).toBeCloseTo(gap, 0);
      expect(rhythm.x).toBeCloseTo(gap, 0);
      expect(area.x).toBeCloseTo(0, 0);
      expect(area.x + area.width).toBeCloseTo(size.width, 0);
      await expect(page.getByRole("complementary")).toHaveCount(0);
    }
  });

  test("MX-10 MX-91 puts the phase strip directly under the header at every width and leaves no row without a scenario", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    const strip = page.locator("[data-region='phases']");
    for (const size of FIVE_SIZES) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await expect(strip).toBeVisible();
      const header = await boxOf(panel.header());
      const row = await boxOf(strip);
      const content = await boxOf(panel.content());
      expect(row.y).toBeCloseTo(header.y + header.height, 0);
      expect(row.x).toBeCloseTo(0, 0);
      expect(row.width).toBeGreaterThan(size.width - 2);
      expect(content.y).toBeGreaterThanOrEqual(row.y + row.height - 1);
    }
  });

  test("MX-10 shows no strip and no empty row without a scenario", async ({ page, session }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.dock()).toBeVisible();
    await expect(page.locator("[data-region='phases']")).toHaveCount(0);
    const header = await boxOf(panel.header());
    const content = await boxOf(panel.content());
    expect(content.y).toBeCloseTo(header.y + header.height, 0);
  });

  test("MX-92 gives the rhythm column 300 px beside the desk at 1180 px, 360 px at 1440 and 1920 px and no third column; across the width above the desk at 820 px; one column at 390 px", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    const patient = new PatientTabPage(page);
    for (const [size, columnPx] of [
      [COMPACT, 300],
      [WIDE, 360],
      [LARGE, 360],
    ] as const) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await expect(patient.perfusionYes()).toBeVisible();
      const { card: rhythm, desk } = await settledRunLayout(panel, patient);
      const label = `${String(size.width)} px`;
      expect(rhythm.width, label).toBeCloseTo(columnPx, 0);
      expect(desk.x, label).toBeGreaterThanOrEqual(rhythm.x + rhythm.width);
      // Nothing stands right of the desk but the margin of the content: no third column (MX-92).
      const gap = size.width >= 1360 ? GAP_PX.wide : GAP_PX.compact;
      expect(desk.x + desk.width, label).toBeCloseTo(size.width - gap, 0);
    }
    await page.setViewportSize(PORTRAIT);
    await panel.open(session.sessionId, session.instructorToken);
    const { card, desk: above } = await settledRunLayout(panel, patient);
    expect(above.y).toBeGreaterThanOrEqual(card.y + card.height - 1);
    expect(above.width).toBeGreaterThan(PORTRAIT.width - 40);
    for (const size of [PHONE, PORTRAIT]) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      expect((await boxOf(patient.rhythmCard())).x, `${String(size.width)} px`).toBeCloseTo(
        GAP_PX.compact,
        0,
      );
    }
  });

  test("MX-91 MX-92 TE-07 switches the layout exactly at 700, 1100 and 1360 px: the content scrolls or not, the desk stands under or beside the rhythm card, the column is 300 or 360 px", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    const patient = new PatientTabPage(page);
    /** width, content scrolls, desk beside the card, rhythm card width (0: not checked) */
    const edges = [
      [699, true, false, 0],
      [700, false, false, 0],
      [1099, false, false, 0],
      [1100, false, true, 300],
      [1359, false, true, 300],
      [1360, false, true, 360],
    ] as const;
    for (const [width, scrolls, beside, columnPx] of edges) {
      await page.setViewportSize({ width, height: 900 });
      await panel.open(session.sessionId, session.instructorToken);
      await expect(patient.perfusionYes()).toBeVisible();
      const label = `${String(width)} px`;
      const { card, desk, contentScrolls } = await settledRunLayout(panel, patient);
      if (beside) {
        expect(desk.x, label).toBeGreaterThanOrEqual(card.x + card.width);
        expect(card.width, label).toBeCloseTo(columnPx, 0);
      } else {
        expect(desk.y, label).toBeGreaterThanOrEqual(card.y + card.height - 1);
      }
      expect(contentScrolls, label).toBe(scrolls);
      expect(await documentScrolls(page), label).toBe(false);
    }
  });

  test("MX-91 MX-92 scrolls the content below 700 px and not from it: the rhythm column and the desk scroll by themselves", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(PHONE);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(new PatientTabPage(page).perfusionYes()).toBeVisible();
    expect(
      await panel.content().evaluate((element) => element.scrollHeight > element.clientHeight),
    ).toBe(true);
    await page.setViewportSize(PORTRAIT);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(new PatientTabPage(page).perfusionYes()).toBeVisible();
    expect(
      await panel.content().evaluate((element) => element.scrollHeight > element.clientHeight),
    ).toBe(false);
  });

  test("MX-93 at 1180 x 640 and 820 x 600 the faders keep 80 px, the vitals section scrolls and no text overlaps; at 1180 x 820 the faders are tall", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    const patient = new PatientTabPage(page);
    for (const size of [
      { width: 1180, height: 640 },
      { width: 820, height: 600 },
    ]) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await expect(patient.perfusionYes()).toBeVisible();
      const label = `${String(size.width)} x ${String(size.height)}`;
      for (const name of ["HR /min", "SpO2 %", "Systolic mmHg", "Diastolic mmHg", "Temp °C"]) {
        expect(
          (await boxOf(patient.slider(name))).height,
          `${label} ${name}`,
        ).toBeGreaterThanOrEqual(79.5);
      }
      expect(await documentScrolls(page), label).toBe(false);
      expect(await patient.deskScrolls(), label).toBe(true);
      for (const channel of await patient.vitalsCard().locator('[role="group"][data-key]').all()) {
        expect(await textOverlaps(channel), label).toEqual([]);
      }
    }
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(patient.perfusionYes()).toBeVisible();
    expect((await boxOf(patient.slider("HR /min"))).height).toBeGreaterThan(220);
    expect(await patient.deskScrolls()).toBe(false);
    for (const channel of await patient.vitalsCard().locator('[role="group"][data-key]').all()) {
      expect(await textOverlaps(channel)).toEqual([]);
    }
  });

  test("MX-94 the frame covers the strip and the bar down to the dock, keeps the dock active and the header usable, and 'Back to the run' shows the screen", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    for (const size of FIVE_SIZES) {
      const panel = await startedPanel(page, session, size);
      await expect(page.locator("[data-region='phases']")).toBeVisible();
      await panel.openDebriefing();
      const label = `${String(size.width)} px`;
      await expect(panel.frameTitle(), label).toHaveText("Debriefing");
      await expect(page.locator("[data-region='phases']"), label).toBeHidden();
      const frame = await boxOf(panel.frame());
      const header = await boxOf(panel.header());
      const dock = await boxOf(panel.dock());
      expect(frame.y, label).toBeCloseTo(header.y + header.height, 0);
      expect(frame.y + frame.height, label).toBeCloseTo(dock.y, 0);
      expect(frame.width, label).toBeCloseTo(size.width, 0);
      await expect(page.getByText("run continues · bottom bar stays active"), label).toBeVisible();
      // The dock stays active and the header usable.
      await panel.cpr().click();
      await expect(panel.cpr(), label).toHaveAttribute("aria-pressed", "true");
      await panel.cpr().click();
      await expect(panel.cpr(), label).toHaveAttribute("aria-pressed", "false");
      await panel.more().click();
      await expect(page.getByRole("menu"), label).toBeVisible();
      await page.keyboard.press("Escape");
      await panel.backToRun().click();
      await expect(panel.frame(), label).toHaveCount(0);
      await expect(page.locator("[data-region='phases']"), label).toBeVisible();
      await expect(panel.content(), label).toBeVisible();
    }
  });

  test("MX-71 draws the header 60 px high on one line at 360, 390, 800, 1180 and 1920 px, with nothing wrapped or overlapping, and no logo, app name, theme toggle or patient state button", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    for (const width of [360, 390, 800, 1180, 1920]) {
      await page.setViewportSize({ width, height: 820 });
      await panel.open(session.sessionId, session.instructorToken);
      await expect(panel.monitorChip()).toBeVisible();
      const header = await boxOf(panel.header());
      expect(header.height, `${String(width)} px`).toBeCloseTo(60, 0);
      expect(header.width).toBeCloseTo(width, 0);
      // Every part of the header is one box on one line inside it, and no two boxes overlap.
      const parts = [panel.title(), panel.monitorChip(), panel.more()];
      if (width >= 700) {
        parts.push(panel.codeChip());
      }
      const boxes: PageBox[] = [];
      for (const part of parts) {
        const box = await boxOf(part);
        expect(box.y, `${String(width)} px`).toBeGreaterThanOrEqual(header.y);
        expect(box.y + box.height).toBeLessThanOrEqual(header.y + header.height);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        boxes.push(box);
      }
      for (const [index, box] of boxes.entries()) {
        for (const other of boxes.slice(index + 1)) {
          const apart = box.x + box.width <= other.x + 0.5 || other.x + other.width <= box.x + 0.5;
          expect(apart, `${String(width)} px: ${JSON.stringify([box, other])}`).toBe(true);
        }
      }
      // The title keeps a few words on a phone; that no label is cut off is guarded in three languages by the test with the pacing chip.
      expect(boxes[0]?.width ?? 0).toBeGreaterThan(60);
      await expect(panel.title()).toHaveText(/\S/u);
      await expect(panel.header().locator("svg[data-icon='logo']")).toHaveCount(0);
      await expect(panel.header().getByText("OpenResus")).toHaveCount(0);
      await expect(
        panel.header().getByRole("button", { name: /Switch to (dark|light) mode/u }),
      ).toHaveCount(0);
      await expect(panel.header().getByText(/HR \d+ · BP/u)).toHaveCount(0);
      await expect(panel.codeChip()).toBeVisible({ visible: width >= 700 });
      const hairline = await panel
        .header()
        .evaluate((element) => getComputedStyle(element).borderBottomWidth);
      expect(hairline).toBe("1px");
    }
  });

  test("MX-71 MX-72 the header keeps its parts apart and whole in en, cs and uk at five widths with a lost monitor, a second monitor, the pacing chip and the patient line", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(300_000);
    const created = await serverControl.createSession(["monitor-l15", "monitor-c3"]);
    const instructor = await InstructorConnection.join(created, serverControl);
    try {
      await instructor.command(
        InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
      );
      await instructor.command({ type: "startRun" });
      const l15Page = await page.context().newPage();
      await pinDeviceClient(l15Page);
      const l15 = new MonitorL15Page(l15Page);
      await l15.open(created.sessionCode);
      await startPacingScene(l15, instructor);
      await startPacer(l15, instructor, serverControl, PACING_CURRENT_MA);
      const c3Page = await page.context().newPage();
      await pinDeviceClient(c3Page);
      await new MonitorC3Page(c3Page).open(created.sessionCode);
      const panel = new ControlPanelPage(page);
      await page.setViewportSize(COMPACT);
      await panel.open(created.sessionId, created.instructorToken);
      const devices = new DeviceTabPage(page);
      await devices.openPanel();
      await devices
        .row(/^MonitorC3/u)
        .getByRole("button", { name: /^(Control|Ovládat|Керувати)/u })
        .click();
      await expect(devices.controlledRow()).toContainText("MonitorC3");
      await page.keyboard.press("Escape");
      await c3Page.close();
      await expect(panel.monitorChip()).toContainText(/disconnected/u);
      for (const language of ["en", "cs", "uk"] as const) {
        await page.evaluate((value) => {
          localStorage.setItem("openresus.locale", value);
        }, language);
        for (const width of [360, 390, 800, 1180, 1920]) {
          await page.setViewportSize({ width, height: 820 });
          await panel.open(created.sessionId, created.instructorToken);
          await expectHeaderFits(panel, `${language} ${String(width)} px`, width);
        }
      }
      await expectLongLabelFits(page, panel, instructor, created);
    } finally {
      instructor.close();
    }
  });

  test("MX-71 names the scenario and the patient, and says 'Free run' without a scenario", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, COMPACT);
    await expect(panel.title()).toHaveText(/^(Free run|Volný běh)$/u);
    await expect(panel.header()).toContainText(
      /no scenario · you control the patient|bez scénáře · pacienta řídíte vy/u,
    );
  });

  test("MX-72 draws the chips at least 44 px high on a phone and a tablet, with the code chip only from 700 px", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    for (const size of [PHONE, TABLET, COMPACT, LARGE]) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      for (const chip of [panel.monitorChip(), panel.more()]) {
        const box = await boxOf(chip);
        expect(box.height, `${String(size.width)} px`).toBeGreaterThanOrEqual(44);
      }
      if (size.width >= 700) {
        const code = await boxOf(panel.codeChip());
        expect(code.height).toBeGreaterThanOrEqual(44);
        // UI-33: the code is in the mono face with a letter spacing of 0.1 em (the chip text is 15 px).
        await expect(panel.codeChip().locator("span")).toHaveCSS("letter-spacing", "1.5px");
        await expect(panel.codeChip().locator("span")).toHaveCSS("font-family", /mono/iu);
        await expect(panel.codeChip()).toHaveText(session.sessionCode);
      } else {
        await expect(panel.codeChip()).toBeHidden();
        await expect(panel.header().getByText(session.sessionCode)).toBeHidden();
        await expect(panel.monitorChip()).toContainText(/^(Monitor|Монітор)$/u);
      }
    }
  });

  test("MX-72 reads 'No monitor' without a device and opens the panel with '+ Add a monitor'", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, COMPACT);
    await expect(panel.monitorChip()).toHaveText(/^(No monitor|Žádný monitor)$/u);
    // No device needs attention like a lost one: the danger border and dot.
    await expect(panel.monitorChip()).toHaveAttribute("data-attention", "");
    await expect(panel.monitorChip()).toHaveCSS("border-top-width", "2px");
    await panel.monitorChip().click();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("button", { name: /^\+ (Add a monitor|Přidat monitor)$/u }),
    ).toBeVisible();
  });

  test("MX-72 puts the danger border and dot on the chip while the controlled monitor is lost and counts the other monitors", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
    const panel = await startedPanel(page, session, COMPACT);
    await expect(panel.monitorChip()).toContainText(/MonitorL15 · (connected|on|off)/u);
    await expect(panel.monitorChip()).not.toHaveAttribute("data-attention", "");
    await devicePage.close();
    await expect(panel.monitorChip()).toContainText(/MonitorL15 · disconnected/u);
    await expect(panel.monitorChip()).toHaveAttribute("data-attention", "");
    await expect(panel.monitorChip()).toHaveCSS("border-top-width", "2px");
    await expect(panel.monitorChip()).toHaveCSS("border-top-color", /^rgb\(/u);
  });

  test("MX-73 the code chip opens the QR dialog with the QR code, and the dialog closes with a click outside, Escape and ×", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, COMPACT);
    await panel.codeChip().click();
    const dialog = page.getByRole("dialog", { name: /^(Connection QR|QR připojení)$/u });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(session.sessionCode);
    await expect(dialog.getByRole("img", { name: /^(QR code|QR kód)/u })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await panel.codeChip().click();
    await dialog.getByRole("button", { name: /Close|Zavřít/u }).click();
    await expect(dialog).toBeHidden();
  });

  test("CR-05 closes every dialog and sheet with a click outside, Escape and ×", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await startedPanel(page, session, COMPACT);
    for (const item of [
      /Connection QR|QR připojení/u,
      /Language|Jazyk/u,
      /Units|Jednotky/u,
      /About|O aplikaci/u,
      /End run|Ukončit běh/u,
      /End training|Ukončit trénink/u,
    ]) {
      await openMenuItem(page, item);
      await expect(page.getByRole("dialog")).toBeVisible();
      await clickOutside(page);
      await expect(page.getByRole("dialog")).toBeHidden();
    }
    await openMenuItem(page, /About|O aplikaci/u);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await openMenuItem(page, /About|O aplikaci/u);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Close|Zavřít/u })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();

    const sheet = new EventSheetPage(page);
    await sheet.open();
    await clickOutside(page);
    await expect(sheet.dialog()).toBeHidden();

    await new PatientTabPage(page).openRhythms();
    await page.getByRole("button", { name: /All rhythms|Všechny rytmy/u }).click();
    const rhythms = page.getByRole("dialog", { name: /All rhythms|Všechny rytmy/u });
    await expect(rhythms).toBeVisible();
    await clickOutside(page);
    await expect(rhythms).toBeHidden();

    await page.getByRole("button", { name: /^(Enter|Zadat|Ввести) SpO2,/u }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await clickOutside(page);
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("CR-05 MX-94 covers the whole window and makes the header, the content, the frame and the dock inert", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, COMPACT);
    await openMenuItem(page, /About|O aplikaci/u);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const scrim = dialog.locator("xpath=..");
    const box = await boxOf(scrim);
    expect(box).toMatchObject({ x: 0, y: 0, width: COMPACT.width, height: COMPACT.height });
    for (const region of [panel.header(), panel.content(), panel.dock()]) {
      await expect(region).toHaveAttribute("inert", "");
    }
    await page.keyboard.press("Escape");
    for (const region of [panel.header(), panel.content(), panel.dock()]) {
      await expect(region).not.toHaveAttribute("inert", "");
    }
    await panel.openDebriefing();
    await openMenuItem(page, /About|O aplikaci/u);
    for (const region of [panel.header(), panel.frame(), panel.dock()]) {
      await expect(region).toHaveAttribute("inert", "");
    }
    await page.keyboard.press("Escape");
    await expect(panel.frame()).not.toHaveAttribute("inert", "");
  });

  test("MX-82 CR-05 places the event dialog from the bottom below 700 px, centred and 900 px wide from it at every width, in two columns from 700 px", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    const sheet = new EventSheetPage(page);
    await page.setViewportSize(PHONE);
    await panel.open(session.sessionId, session.instructorToken);
    await sheet.open();
    let box = await boxOf(sheet.dialog());
    expect(box.x).toBeCloseTo(0, 0);
    expect(box.width).toBeCloseTo(PHONE.width, 0);
    expect(Math.abs(box.y + box.height - PHONE.height)).toBeLessThanOrEqual(1);
    expect(box.height).toBeLessThanOrEqual(PHONE.height * 0.88 + 1);
    const drugs = await boxOf(sheet.dialog().getByRole("heading", { name: /^(Drugs|Léky)$/u }));
    const calls = await boxOf(sheet.dialog().getByRole("heading", { name: /^(Calls|Volání)$/u }));
    expect(calls.y).toBeGreaterThan(drugs.y);
    expect(Math.abs(calls.x - drugs.x)).toBeLessThanOrEqual(1);
    await sheet.closeButton().click();

    for (const size of [TABLET, COMPACT, LARGE]) {
      await page.setViewportSize(size);
      await sheet.open();
      box = await boxOf(sheet.dialog());
      expect(box.width).toBeCloseTo(Math.min(900, size.width - 48), 0);
      expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y + box.height / 2 - size.height / 2)).toBeLessThanOrEqual(2);
      expect(box.height).toBeLessThanOrEqual(size.height - 48 + 1);
      const left = await boxOf(sheet.dialog().getByRole("heading", { name: /^(Drugs|Léky)$/u }));
      const right = await boxOf(sheet.dialog().getByRole("heading", { name: /^(Calls|Volání)$/u }));
      expect(right.x).toBeGreaterThan(left.x + 100);
      // The row of the drugs is taller (it holds the route), so the headings differ by less than a row.
      expect(Math.abs(right.y - left.y)).toBeLessThanOrEqual(16);
      await sheet.closeButton().click();
    }
  });

  test("CR-05 Tab cycles through the dialog only, and Escape returns focus to the opener", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await startedPanel(page, session, COMPACT);
    const more = page.getByRole("button", { name: /More|Více/u });
    await openMenuItem(page, /About|O aplikaci/u);
    const about = page.getByRole("dialog", { name: /About|O aplikaci/u });
    await expect(about.locator(":focus")).toHaveCount(1);
    for (let step = 0; step < 8; step += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => document.activeElement?.closest("dialog") !== null);
      expect(inside).toBe(true);
    }
    await about.getByRole("button", { name: /Close|Zavřít/u }).focus();
    await page.keyboard.press("Escape");
    await expect(about).toBeHidden();
    await expect(more).toBeFocused();
  });

  test("FX-01 CR-28 MX-71 the More menu lies inside the window, hugs the right edge and offers the theme switch and the language at every width", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    const more = page.getByRole("button", { name: /More|Více/u });
    for (const size of [PHONE, COMPACT, LARGE]) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await more.click();
      await expectMenuInsideWindow(page);
      const theme = page.getByRole("menuitem", { name: /(Dark|Light) theme|(Tmavé|Světlé) téma/u });
      await expect(theme).toBeVisible();
      await expect(page.getByRole("menuitem", { name: /^(Language|Jazyk|Мова)$/u })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
    }
    const headerBox = await boxOf(panel.header());
    const moreBox = await boxOf(more);
    const clearance = headerBox.x + headerBox.width - (moreBox.x + moreBox.width);
    expect(clearance).toBeGreaterThanOrEqual(0);
    expect(clearance).toBeLessThanOrEqual(24);
  });

  test("MX-86 lists QR, Debriefing, Language, Units, the theme and About, then End run and End training in the danger tone, and keeps the menu inside the window at 390 and 1180 px", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    for (const size of [PHONE, COMPACT]) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await panel.more().click();
      await expectMenuInsideWindow(page);
      await expect(page.getByRole("menuitem")).toHaveText([
        /^(Connection QR|QR připojení)$/u,
        /^(Debriefing)$/u,
        /^(Language|Jazyk)$/u,
        /^(Units|Jednotky)$/u,
        /(Dark|Light) theme|(Tmavé|Světlé) téma/u,
        /^(About|O aplikaci)$/u,
        /^(End run|Ukončit běh)$/u,
        /^(End training|Ukončit trénink)$/u,
      ]);
      await expect(page.getByRole("separator")).toHaveCount(1);
      for (const name of [/^(End run|Ukončit běh)$/u, /^(End training|Ukončit trénink)$/u]) {
        await expect(page.getByRole("menuitem", { name })).toHaveAttribute("data-tone", "danger");
      }
      await page.keyboard.press("Escape");
    }
  });

  test("MX-86 opens the confirmation of End run and of End training, and closes it again without ending anything", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, COMPACT);
    await openMenuItem(page, /^(End run|Ukončit běh)$/u);
    const endRun = page.getByRole("dialog", { name: /^(End the run\?|Ukončit běh\?)$/u });
    await expect(endRun).toBeVisible();
    await expect(endRun.getByRole("button", { name: /^(End|Ukončit)$/u })).toBeVisible();
    await page.keyboard.press("Escape");
    await openMenuItem(page, /^(End training|Ukončit trénink)$/u);
    const endSession = page.getByRole("dialog", {
      name: /^(End the training\?|Ukončit trénink\?)$/u,
    });
    await expect(endSession).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel.dock()).toBeVisible();
    expect(session.instructor.eventsOfType("endRun")).toHaveLength(0);
  });

  test("MX-83 MX-94 after End run the debriefing opens by itself in the frame, 'Back to the run' shows the ended screen with its bar and the dock is gone; a panel opened later shows only the bar", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await serverControl.advanceClock(60_000);
    const panel = await startedPanel(page, session, COMPACT);
    await openMenuItem(page, /^(End run|Ukončit běh)$/u);
    await page
      .getByRole("dialog", { name: /^(End the run\?|Ukončit běh\?)$/u })
      .getByRole("button", { name: /^(End|Ukončit)$/u })
      .click();
    await expect.poll(() => session.instructor.eventsOfType("endRun")).toHaveLength(1);
    await expect(page.getByRole("region", { name: /^Debriefing$/u })).toBeVisible();
    await expect(panel.frameTitle()).toHaveText("Debriefing");
    await expect(panel.dock()).toBeHidden();
    await panel.backToRun().click();
    await expect(panel.frame()).toHaveCount(0);
    const bar = panel.endedBar();
    await expect(bar).toContainText(/Run ended · \d+:\d\d · the training stays open/u);
    await expect(panel.header()).not.toContainText("Run ended");
    // The bar stands first under the header and its button shows the debriefing in the frame again.
    const barBox = await boxOf(bar);
    const header = await boxOf(panel.header());
    expect(barBox.y).toBeGreaterThanOrEqual(header.y + header.height - 0.5);
    await expect(page.getByRole("region", { name: /^(Patient|Pacient)$/u })).toBeVisible();
    await bar.getByRole("button", { name: /^(Open debriefing|Otevřít debriefing)$/u }).click();
    await expect(page.getByRole("region", { name: /^Debriefing$/u })).toBeVisible();
    await expect(bar).toBeHidden();
    // A panel that loads after the end shows the bar and does not open the debriefing.
    await page.reload();
    await expect(panel.endedBar()).toBeVisible();
    await expect(page.getByRole("region", { name: /^(Patient|Pacient)$/u })).toBeVisible();
    await expect(panel.frame()).toHaveCount(0);
    await expect(panel.dock()).toBeHidden();
  });

  test("MX-84 shows the danger toast 'The training refused the change.' when the server refuses End run, keeps the view and closes the toast with ×", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = await startedPanel(page, session, COMPACT);
    await openMenuItem(page, /^(End run|Ukončit běh)$/u);
    const confirm = page
      .getByRole("dialog", { name: /^(End the run\?|Ukončit běh\?)$/u })
      .getByRole("button", { name: /^(End|Ukončit)$/u });
    // The run ends from another panel while the confirmation is open, so this command is refused.
    await session.instructor.command({ type: "endRun" });
    await confirm.click();
    const toast = panel.toast();
    await expect(toast).toContainText("The training refused the change.");
    await expect(toast).toHaveAttribute("data-tone", "danger");
    await expect(page.getByRole("region", { name: /^(Patient|Pacient)$/u })).toBeVisible();
    await page.getByRole("button", { name: /^Close message$/u }).click();
    await expect(toast).toHaveCount(0);
  });

  test("CR-28 MX-71 the theme switch of the menu changes the theme at every width", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    for (const size of [PHONE, TABLET, COMPACT, LARGE]) {
      await startedPanel(page, session, size);
      const before = await page.evaluate(() => document.documentElement.dataset["theme"]);
      await openMenuItem(page, /(Dark|Light) theme|(Tmavé|Světlé) téma/u);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset["theme"]))
        .not.toBe(before);
    }
  });

  test("MX-90 the screen, the frame and the two panels have no WCAG 2.2 AA violations in the light and the dark theme at both layouts", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    for (const scheme of ["light", "dark"] as const) {
      // Reduced motion: no colour is measured while it moves between two states.
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      for (const size of [PHONE, COMPACT]) {
        await page.setViewportSize(size);
        await panel.open(session.sessionId, session.instructorToken);
        await expect(panel.content()).toBeVisible();
        // The pointer rests off the controls, so no hover colour is measured.
        await page.mouse.move(2, 2);
        await expectNoAxeViolations(page);
        await new DeviceTabPage(page).openPanel();
        await page.mouse.move(2, 2);
        await expectNoAxeViolations(page);
        await page.keyboard.press("Escape");
        await new ScenarioViewPage(page).openPanel();
        await page.mouse.move(2, 2);
        await expectNoAxeViolations(page);
        await page.keyboard.press("Escape");
        await panel.openDebriefing();
        await page.mouse.move(2, 2);
        await expectNoAxeViolations(page);
        await panel.backToRun().click();
      }
    }
  });

  test("preparation run screen and all-rhythms sheet pass axe; start run after vital and CPR", async ({
    page,
    session,
    serverControl,
  }) => {
    const panel = await startedPanel(page, session, COMPACT);
    await expect(page.getByRole("button", { name: "Start run" })).toBeVisible();
    await expectNoAxeViolations(page);
    await new PatientTabPage(page).openRhythms();
    await page.getByRole("button", { name: /All rhythms|Všechny rytmy/u }).click();
    await expect(page.getByRole("dialog", { name: /All rhythms|Všechny rytmy/u })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^(Increase|Zvýšit|Збільшити) SpO2$/u }).click();
    await panel.cpr().click();
    await page.getByRole("button", { name: "Start run" }).click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(page.getByRole("button", { name: "Start run" })).toHaveCount(0);
    await expect(panel.timerButton(/^Pause run$/u)).toBeVisible();
  });

  for (const kind of ["connecting", "refused", "missing", "ended"] as const) {
    test(`RS-03 the ${kind} notice is centred, has its mark, title and one line, and passes axe at 1180 and 390 px`, async ({
      page,
      session,
    }) => {
      const notice = new NoticeScreen(page);
      await notice.open(
        kind,
        { sessionId: session.sessionId, token: session.instructorToken },
        () => session.instructor.command({ type: "endSession" }).then(() => undefined),
      );
      await expect(notice.root()).toBeVisible();
      for (const size of [COMPACT, PHONE]) {
        await page.setViewportSize(size);
        await expectNoticeLayout(notice, kind, size);
        await expectNoAxeViolations(page);
      }
    });
  }
});

/** RS-03: the notice stands in the middle of the window; its mark, title, line and link are in order. */
async function expectNoticeLayout(
  notice: NoticeScreen,
  kind: NoticeKind,
  size: WindowSize,
): Promise<void> {
  const content = await boxOf(notice.root().locator("div").first());
  expect(Math.abs(content.x + content.width / 2 - size.width / 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(content.y + content.height / 2 - size.height / 2)).toBeLessThanOrEqual(1);
  expect(content.width).toBeLessThanOrEqual(352 + 1);
  await expect(notice.root().locator("p")).toHaveCount(1);
  await expect(notice.root().locator("p")).toHaveCSS("text-align", "center");
  const title = await boxOf(notice.title());
  const hint = await boxOf(notice.root().locator("p"));
  expect(hint.y).toBeGreaterThan(title.y + title.height);
  if (kind === "connecting") {
    await expect(notice.home()).toHaveCount(0);
    return;
  }
  const badge = await boxOf(notice.root().locator("[data-kind]").first());
  expect(badge.width).toBeCloseTo(48, 0);
  expect(badge.height).toBeCloseTo(48, 0);
  const icon = await boxOf(notice.root().locator("svg"));
  expect(icon.width).toBeCloseTo(22, 0);
  expect(title.y).toBeGreaterThan(badge.y + badge.height);
  const home = await boxOf(notice.home());
  expect(home.height).toBeGreaterThanOrEqual(44);
  expect(home.y).toBeGreaterThan(hint.y + hint.height);
}
