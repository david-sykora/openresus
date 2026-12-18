import { InstructorCommandSchema } from "@openresus/protocol";

import { qrMatrix } from "../../apps/web/src/ui/qr-matrix.js";
import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { MonitorB8Page } from "../pages/monitor-b8.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { FIXED_SESSION_CODE } from "../support/fixed-secure-random.js";
import {
  cutWithoutName,
  smallTargets,
  textOverlaps,
  wrappedTexts,
} from "../support/layout-checks.js";
import { startSession } from "../support/monitor-b8-steps.js";
import { joinD3 } from "../support/monitor-d3-steps.js";
import { RATE_LIMIT_WINDOW_STEP_MS } from "../support/server-control.js";

import type { TestSession } from "../fixtures/test.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const NOTEBOOK = { width: 1280, height: 800 } as const;
const PHONE = { width: 390, height: 844 } as const;
const TALL_PHONE = { width: 390, height: 1200 } as const;
const WIDE = { width: 1920, height: 1080 } as const;
const NARROW = { width: 360, height: 740 } as const;

/** One theme as the browser is told to prefer it. */
const THEMES = ["light", "dark"] as const;

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The height of the plain header: `--header-height` (SX-02). */
const HEADER_HEIGHT_PX = 60;

/** The ink button is this high (SX-69, LK-02). */
const INK_HEIGHT_PX = 56;

/** The desktop column (SX-70), the mode choice from `--split` (SX-61), the transitions (SX-65) and the QR code (SX-59). */
const COLUMN_PX = 720;
const MODE_CHOICE_PX = 480;
const TRANSITIONS_PX = 320;
const DESK_QR_PX = 200;

/** The mode options (SX-61) and the options of the transitions (SX-65). */
const MODE_OPTION_PX = 52;
const TRANSITION_OPTION_PX = 48;

/** The gap between the loopback line and what follows it (SX-71). */
const LOOPBACK_GAP_PX = 12;

/** Position and size of an element in CSS pixels. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The bounding box of a visible element, or an error when it has none. */
async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box.");
  }
  return box;
}

/** The scroll sizes of the setup page, which scrolls inside the window and never the document (SX-71). */
interface PageScroll {
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly documentScrollHeight: number;
  readonly documentScrollWidth: number;
  readonly windowHeight: number;
  readonly windowWidth: number;
}

async function pageScroll(page: Page): Promise<PageScroll> {
  return page.locator("[data-region='setup']").evaluate((element): PageScroll => ({
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    documentScrollHeight: document.documentElement.scrollHeight,
    documentScrollWidth: document.documentElement.scrollWidth,
    windowHeight: window.innerHeight,
    windowWidth: window.innerWidth,
  }));
}

async function createFromLanding(page: Page, advance: () => Promise<void>): Promise<void> {
  await advance();
  const landing = new LandingPage(page);
  await landing.open();
  await page.getByRole("button", { name: "New training" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
}

async function joinByCode(page: Page): Promise<void> {
  await pinDeviceClient(page);
  const landing = new LandingPage(page);
  await landing.open();
  await page.getByLabel("Training code").fill(` ${FIXED_SESSION_CODE.toLowerCase()} `);
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Choose a device" })).toBeVisible();
  await page.getByRole("link", { name: "MonitorL15" }).click();
  await expect(page.getByTestId("screen")).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
}

/** Copies the control link on the page More and returns the copied text (SX-41). */
async function copyControlLink(page: Page): Promise<string> {
  const preparation = new PreparationPage(page);
  await preparation.openMore();
  await expect(preparation.controlLink()).toBeVisible();
  await preparation.copyControlLinkButton().click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(async (): Promise<string> => navigator.clipboard.readText());
  expect(copied.includes("#t=")).toBe(true);
  expect(copied.includes("?")).toBe(false);
  return copied;
}

async function openMonitor(page: Page, sessionCode: string, model: "l15" | "b8"): Promise<void> {
  await pinDeviceClient(page);
  if (model === "l15") {
    await new MonitorL15Page(page).open(sessionCode);
  } else {
    await new MonitorB8Page(page).open(sessionCode);
  }
}

/** The height the page may scroll by in the waiting, manual state: the loopback line of the e2e origin and its gap (SX-71). */
async function loopbackHeight(page: Page): Promise<number> {
  const line = page.getByText(/A tablet cannot open this address/u);
  const box = await boxOf(line.locator("xpath=ancestor::p[1]"));
  return box.height + LOOPBACK_GAP_PX;
}

/** The page does not scroll, apart from the height of the loopback line (SX-71). */
async function expectNoScrollBeyondLoopback(page: Page): Promise<void> {
  const scroll = await pageScroll(page);
  const allowed = await loopbackHeight(page);
  expect(scroll.scrollHeight - scroll.clientHeight).toBeLessThanOrEqual(allowed);
  expect(scroll.documentScrollHeight).toBe(scroll.windowHeight);
  expect(scroll.documentScrollWidth).toBe(scroll.windowWidth);
}

/** The setup page does not scroll sideways at any width (SX-71): the page and the document are as wide as the window. */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const scroll = await pageScroll(page);
  expect(scroll.documentScrollWidth).toBe(scroll.windowWidth);
  const widths = await page.locator("[data-region='setup']").evaluate((element) => ({
    scroll: element.scrollWidth,
    client: element.clientWidth,
  }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
}

test.describe("the setup page", () => {
  test("SX-53 SX-54 SX-61 SX-65 SX-69 the training is prepared on one page, a device joins through the code and the control panel opens", async ({
    page,
    serverControl,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await createFromLanding(page, async () => {
      await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
      await serverControl.releaseFixedSession();
    });

    const preparation = new PreparationPage(page);
    await expect(preparation.manualMode()).toBeVisible();
    await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
    await preparation.leaveSubpage();
    await preparation.chooseScenario("ALS adult");
    await expect(preparation.chosenScenario("ALS adult")).toBeVisible();
    await expect(preparation.waitingStatus()).toBeVisible();

    const devicePage = await page.context().newPage();
    await joinByCode(devicePage);
    await expect(preparation.statusBlocks()).toHaveCount(1, { timeout: JOIN_TIMEOUT_MS });
    await expect(preparation.statusBlocks().first()).toContainText("connected");
    await expect(preparation.chosenSection()).toContainText("The device shows the starting state");

    const copied = await copyControlLink(page);
    expect(copied.includes("/control/")).toBe(true);
    await preparation.leaveSubpage();

    await preparation.openControl().click();
    await expect(preparation.startRun()).toBeVisible();
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    await devicePage.close();
  });

  test("a copied control link reopens the run screen after the tab closes", async ({
    page,
    session,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const panel = new ControlPanelPage(page);
    await panel.openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    const copied = await copyControlLink(page);
    await page.close();
    const reopened = await page.context().newPage();
    await reopened.goto(copied);
    await expect(new PreparationPage(reopened).startRun()).toBeVisible();
    expect(reopened.url().includes("#")).toBe(false);
    const stored = await reopened.evaluate((): string[] => Object.keys(localStorage));
    expect(stored.some((key) => key.includes("token") || key.includes("session"))).toBe(false);
    await reopened.close();
  });

  test("SX-54 SX-55 the header has the link home, the language and the theme, and the title row holds the only h1 and More, 26 px on a phone and 32 px on a desktop", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    const header = await boxOf(preparation.header());
    // The header stands in the column of the page: 24 px of margin on each side at 390 px.
    expect(header.x).toBe(24);
    expect(header.width).toBe(PHONE.width - 2 * 24);
    expect(header.height).toBe(HEADER_HEIGHT_PX);
    const home = preparation.homeLink();
    await expect(home).toHaveAttribute("href", "/");
    await expect(home).toContainText("OpenResus");
    await expect(home.locator("svg[data-icon='logo']")).toHaveAttribute("aria-hidden", "true");
    expect((await boxOf(home)).height).toBeGreaterThanOrEqual(44);
    await expect(preparation.header().getByLabel("Language")).toBeVisible();
    const toggle = await boxOf(new ThemePage(page).toggle());
    expect(toggle.width).toBe(44);
    expect(toggle.height).toBe(44);
    await expect(preparation.header().getByText(session.sessionCode)).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(preparation.heading()).toHaveCSS("font-size", "26px");
    await expect(preparation.heading()).toHaveCSS("font-weight", "700");
    const title = await boxOf(preparation.heading());
    const more = await boxOf(preparation.moreLink());
    expect(title.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(more.x).toBeGreaterThanOrEqual(title.x + title.width);
    expect(Math.abs(more.y + more.height / 2 - (title.y + title.height / 2))).toBeLessThan(2);
    expect(more.height).toBeGreaterThanOrEqual(48);
    await expect(page.getByText("Steps")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Continue/u })).toHaveCount(0);
    await page.setViewportSize(NOTEBOOK);
    await expect(preparation.heading()).toHaveCSS("font-size", "32px");
    await home.click();
    await expect(page).toHaveURL(/\/$/u);
    await expect(page.getByRole("button", { name: "New training" })).toBeVisible();
  });

  test("SX-57 SX-58 the waiting block shows the spinner, the code in the mono font, the QR code of /d/<code>, the caption and the link row", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(preparation.connectHeading()).toHaveCSS("font-size", "17px");
    await expect(preparation.waitingStatus()).toBeVisible();
    const spinner = page.locator("svg[data-icon='spinner-arc']");
    await expect(spinner).toHaveCSS("animation-name", /spin/u);
    // The spinner turns, so its box is the one of the turned square: its size is the attribute.
    await expect(spinner).toHaveAttribute("width", "18");
    const code = page.getByText(session.sessionCode, { exact: true });
    await expect(code).toBeVisible();
    await expect(code).toHaveCSS("font-family", /mono/u);
    await expect(code).toHaveCSS("font-size", "44px");
    await expect(code).toHaveCSS("font-weight", "600");
    expect(
      Number.parseFloat(await code.evaluate((el) => getComputedStyle(el).letterSpacing)),
    ).toBeCloseTo(7.92, 1);
    await expect(
      page.getByText("Scan it on the participants' devices. They choose the model there."),
    ).toBeVisible();
    const target = `http://127.0.0.1:4173/d/${session.sessionCode}`;
    const link = preparation.link();
    await expect(link).toHaveAttribute("href", target);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveText(`127.0.0.1:4173/d/${session.sessionCode}`);
    await expect(link).toHaveAccessibleName(
      `127.0.0.1:4173/d/${session.sessionCode} – open in a new tab`,
    );
    const symbol = await boxOf(preparation.qr());
    expect(Math.round(symbol.width)).toBe(160);
    await expect(preparation.qr().locator("rect")).toHaveCount(qrMatrix(target).cells.length);
    expect(qrMatrix(target).cells.length).not.toBe(qrMatrix(`${target}/monitor-l15`).cells.length);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    const copy = await boxOf(preparation.copyButton());
    expect(copy.height).toBe(44);
    const qr = await boxOf(preparation.qr());
    const row = await boxOf(link);
    expect(qr.y + qr.height).toBeLessThanOrEqual(row.y);
  });

  test("SX-57 under prefers-reduced-motion the spinner stands still", async ({ page, session }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    await expect(new PreparationPage(page).waitingStatus()).toBeVisible();
    await expect(page.locator("svg[data-icon='spinner-arc']")).toHaveCSS("animation-name", "none");
  });

  test("SX-58 Copy copies the full link and says Copied for 2 s without moving the row", async ({
    page,
    session,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.connectHeading()).toBeVisible();
    const button = page.getByRole("button", { name: "Copy" });
    const before = await boxOf(button);
    const link = await boxOf(preparation.link());
    await button.click();
    const copied = page.getByRole("button", { name: "Copied" });
    await expect(copied).toBeVisible();
    expect(await boxOf(copied)).toEqual(before);
    expect(await boxOf(preparation.link())).toEqual(link);
    expect(await page.evaluate(async () => navigator.clipboard.readText())).toBe(
      `http://127.0.0.1:4173/d/${session.sessionCode}`,
    );
    await expect(page.getByRole("button", { name: "Copy" })).toBeVisible();
    expect(await boxOf(page.getByRole("button", { name: "Copy" }))).toEqual(before);
  });

  test("SX-07 the loopback warning stands above the code, with an icon, in the text colour and not as an alert", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    const warning = page.getByText(/A tablet cannot open this address/u);
    await expect(warning).toBeVisible();
    const line = page.getByRole("status").filter({ has: warning });
    await expect(line.locator("svg")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(warning).toHaveCSS(
      "color",
      await preparation.heading().evaluate((el) => getComputedStyle(el).color),
    );
    const above = await boxOf(warning);
    const code = await boxOf(page.getByText(session.sessionCode, { exact: true }));
    expect(above.y + above.height).toBeLessThanOrEqual(code.y);
  });

  test("SX-60 SX-09 a device joins, a second joins and one is lost: the status blocks follow and the code folds and unfolds", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    const { created } = await startSession(page, serverControl, false);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(created.sessionId, created.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.connectHeading()).toBeVisible();

    const first = await page.context().newPage();
    await openMonitor(first, created.sessionCode, "l15");
    await expect(preparation.participantsHeading()).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
    await expect(preparation.statusBlocks()).toHaveCount(1);
    const block = preparation.statusBlocks().first();
    await expect(block).toContainText("connected");
    await expect(block).toContainText(/MonitorL15 [0-9a-f]{4}/u);
    await expect(block).not.toContainText("starting state");
    expect(Math.round((await boxOf(block.locator("svg").first())).width)).toBe(28);
    // Folded: the code on one line with QR and link; the QR code and the link are not drawn.
    const code = page.getByText(created.sessionCode, { exact: true });
    await expect(code).toBeVisible();
    await expect(code).toHaveCSS("font-size", "26px");
    await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "false");
    await expect(preparation.qr()).toHaveCount(0);
    await expect(preparation.link()).toHaveCount(0);
    const [codeBox, toggleBox] = [await boxOf(code), await boxOf(preparation.showQr())];
    expect(toggleBox.x).toBeGreaterThan(codeBox.x + codeBox.width);
    expect(toggleBox.height).toBeGreaterThanOrEqual(48);

    const second = await page.context().newPage();
    await openMonitor(second, created.sessionCode, "b8");
    await expect(preparation.statusBlocks()).toHaveCount(2, { timeout: JOIN_TIMEOUT_MS });
    await expect(preparation.statusBlocks().nth(0)).toContainText("MonitorL15");
    await expect(preparation.statusBlocks().nth(1)).toContainText("MonitorB8");
    await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "false");

    // One device is lost: its block says so and the code block unfolds by itself.
    await second.close();
    await expect(preparation.statusBlocks().nth(1)).toContainText("disconnected", {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect(preparation.qr()).toBeVisible();
    await expect(preparation.link()).toBeVisible();
    // Open by itself, so the toggle that could not fold it is not drawn.
    await expect(preparation.showQr()).toHaveCount(0);
    await expect(
      preparation.statusBlocks().nth(1).locator("svg[data-icon='warning-triangle']"),
    ).toBeVisible();

    // Every device lost: still open, still without a toggle.
    await first.close();
    await expect(preparation.statusBlocks().first()).toContainText("disconnected", {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect(preparation.qr()).toBeVisible();
  });

  test("SX-60 the user unfolds QR and link and it stays", async ({ page, session }) => {
    await page.setViewportSize(PHONE);
    const device = await page.context().newPage();
    await openMonitor(device, session.sessionCode, "l15");
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.statusBlocks()).toHaveCount(1, { timeout: JOIN_TIMEOUT_MS });
    await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "false");
    await preparation.showQr().click();
    await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "true");
    await expect(preparation.qr()).toBeVisible();
    await expect(preparation.link()).toHaveAttribute(
      "href",
      `http://127.0.0.1:4173/d/${session.sessionCode}`,
    );
    await preparation.openMore();
    await preparation.leaveSubpage();
    await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "true");
    await device.close();
  });

  test("SX-69 Open control panel is the one ink button, 56 px high, the width of the column, at the bottom of a phone window and after the content on a desktop", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    const button = await boxOf(preparation.openControl());
    expect(button.height).toBe(INK_HEIGHT_PX);
    const modes = await boxOf(preparation.modeChoice());
    expect(button.width).toBeCloseTo(modes.width, 0);
    // The page is never pinned: the button comes after the content and scrolls with it.
    await page.setViewportSize(TALL_PHONE);
    // The window is taller than the content: the button stands at the bottom, 24 px above its edge.
    const bottom = await boxOf(preparation.openControl());
    expect(Math.abs(bottom.y + bottom.height - (TALL_PHONE.height - 24))).toBeLessThanOrEqual(1);
    await page.setViewportSize(PHONE);
    await expect(preparation.openControl()).toHaveCSS("background-color", "rgb(17, 17, 17)");
    const inks = await page.evaluate(
      () =>
        [...document.querySelectorAll("button")].filter(
          (b) => getComputedStyle(b).backgroundColor === "rgb(17, 17, 17)",
        ).length,
    );
    // The two checked mode options are filled too: "Manual mode" is the one chosen.
    expect(inks).toBe(2);
    await preparation.openControl().scrollIntoViewIfNeeded();
    await expect(preparation.openControl()).toBeInViewport({ ratio: 0.99 });
    await page.setViewportSize(NOTEBOOK);
    const wide = await boxOf(preparation.openControl());
    expect(wide.height).toBe(INK_HEIGHT_PX);
    expect(wide.width).toBe(COLUMN_PX);
    await preparation.openControl().click();
    await expect(preparation.startRun()).toBeVisible();
  });

  test("SX-69 Open control panel opens a manual run also with Scenario chosen and nothing picked", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.openScenario();
    await expect(preparation.scenarioSearch()).toBeVisible();
    await preparation.openControl().click();
    await expect(preparation.startRun()).toBeVisible();
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(0);
  });

  test("a reload shows Manual mode again: Scenario with nothing picked is not stored", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.openScenario();
    await expect(preparation.scenarioSearch()).toBeVisible();
    await page.reload();
    await expect(preparation.manualMode()).toBeVisible();
    await expect(preparation.scenarioSearch()).toHaveCount(0);
  });
});

test.describe("the desktop and the sizes of the setup page", () => {
  for (const size of [NOTEBOOK, COMPACT, WIDE]) {
    test(`SX-59 SX-70 SX-71 the desktop is one centred column of ${String(COLUMN_PX)} px at ${String(size.width)} x ${String(size.height)}, waiting and manual does not scroll, and the QR code is ${String(DESK_QR_PX)} px beside the code`, async ({
      page,
      session,
    }) => {
      await page.setViewportSize(size);
      await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
      const preparation = new PreparationPage(page);
      await expect(preparation.connectHeading()).toBeVisible();
      if (size.height < WIDE.height) {
        await expectNoScrollBeyondLoopback(page);
      }
      const modes = await boxOf(preparation.modeChoice());
      const open = await boxOf(preparation.openControl());
      const center = size.width / 2;
      expect(open.width).toBe(COLUMN_PX);
      expect(Math.abs(open.x + open.width / 2 - center)).toBeLessThanOrEqual(1);
      expect(modes.width).toBe(MODE_CHOICE_PX);
      expect(modes.x).toBe(open.x);
      const heading = await boxOf(preparation.connectHeading());
      expect(heading.x).toBe(open.x);
      await expect(preparation.connectHeading()).toHaveCSS("font-size", "22px");
      await expect(preparation.heading()).toHaveCSS("font-size", "32px");
      const qr = await boxOf(preparation.qr());
      expect(Math.round(qr.width)).toBe(DESK_QR_PX);
      const code = page.getByText(session.sessionCode, { exact: true });
      await expect(code).toHaveCSS("font-size", "64px");
      await expect(code).toHaveCSS("font-family", /mono/u);
      const codeBox = await boxOf(code);
      expect(codeBox.x).toBeGreaterThan(qr.x + qr.width);
      await expect(
        page.getByText(
          "Participants scan the QR code or enter the code on the start page. They choose the model themselves.",
        ),
      ).toBeVisible();
      await expect(page.getByText(/They choose the model there\./u)).toHaveCount(0);
      const link = await boxOf(preparation.link());
      expect(link.x).toBeGreaterThan(qr.x + qr.width);
      expect(open.y).toBeGreaterThan(modes.y + modes.height);
      // No left column, no Close, no compact code block (SX-70).
      await expect(page.getByRole("button", { name: "Close" })).toHaveCount(0);
      await expect(page.getByText("Training code")).toHaveCount(1);
      await expect(page.getByRole("navigation")).toHaveCount(0);
    });
  }

  test("SX-59 SX-60 SX-70 on a desktop a device joins: one row with the status block on the left and the code box with QR and link on the right", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const device = await page.context().newPage();
    await openMonitor(device, session.sessionCode, "l15");
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.statusBlocks()).toHaveCount(1, { timeout: JOIN_TIMEOUT_MS });
    // The code box is drawn a moment after the status block of the device.
    await expect(preparation.showQr()).toBeVisible();
    const block = await boxOf(preparation.statusBlocks().first());
    const toggle = await boxOf(preparation.showQr());
    expect(toggle.x).toBeGreaterThan(block.x + block.width);
    expect(Math.abs(toggle.y + toggle.height / 2 - (block.y + block.height / 2))).toBeLessThan(40);
    expect(
      Math.round((await boxOf(preparation.statusBlocks().first().locator("svg").first())).width),
    ).toBe(36);
    await expect(preparation.statusBlocks().first().getByText("connected")).toHaveCSS(
      "font-size",
      "22px",
    );
    const column = await boxOf(preparation.openControl());
    expect(block.x).toBe(column.x);
    expect(toggle.x + toggle.width).toBeLessThanOrEqual(column.x + column.width);
    await preparation.showQr().click();
    await expect(preparation.qr()).toBeVisible();
    expect(Math.round((await boxOf(preparation.qr())).width)).toBe(DESK_QR_PX);
    await device.close();
  });

  test("between 700 and 1100 px the phone layout stays in one centred column of at most 440 px", async ({
    page,
    session,
  }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.connectHeading()).toBeVisible();
    const row = await boxOf(preparation.modeChoice());
    expect(row.width).toBeLessThanOrEqual(440);
    expect(Math.abs(row.x + row.width / 2 - 450)).toBeLessThan(1);
    expect(Math.round((await boxOf(preparation.qr())).width)).toBe(160);
  });

  test("SX-71 the page scrolls inside the window and never sideways: no vertical scroll in the waiting manual state at 390 x 844", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    await expect(new PreparationPage(page).connectHeading()).toBeVisible();
    await expectNoScrollBeyondLoopback(page);
  });

  test("SX-71 at 360 px nothing scrolls sideways: waiting, a device connected, the list and the card", async ({
    page,
    session,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(NARROW);
    const preparation = await openSetupOf(page, session);
    await expect(preparation.connectHeading()).toBeVisible();
    await expectNoSidewaysScroll(page);
    const link = await boxOf(preparation.link());
    expect(link.x + link.width).toBeLessThanOrEqual(NARROW.width);
    const toggle = await boxOf(new ThemePage(page).toggle());
    expect(toggle.x + toggle.width).toBeLessThanOrEqual(NARROW.width);
    await preparation.openScenario();
    await expect(preparation.scenarioSearch()).toBeVisible();
    await expectNoSidewaysScroll(page);
    await preparation.scenarioRow("ALS adult").waitFor();
    await preparation.chooseScenario("ALS adult");
    await expectNoSidewaysScroll(page);
    const change = await boxOf(preparation.changeButton());
    expect(change.x + change.width).toBeLessThanOrEqual(NARROW.width);
    const device = await page.context().newPage();
    await openMonitor(device, session.sessionCode, "l15");
    await expect(preparation.statusBlocks()).toHaveCount(1, { timeout: JOIN_TIMEOUT_MS });
    await expectNoSidewaysScroll(page);
    const code = await boxOf(page.getByText(session.sessionCode, { exact: true }));
    const qr = await boxOf(preparation.showQr());
    expect(code.x + code.width).toBeLessThanOrEqual(qr.x);
    expect(Math.abs(code.y + code.height / 2 - (qr.y + qr.height / 2))).toBeLessThan(30);
    await preparation.showQr().click();
    await expectNoSidewaysScroll(page);
    await device.close();
  });

  test("SX-71 a MonitorD3 at 360 px: the heading of the locked group, its reason line and its rows do not scroll sideways", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(90_000);
    const started = await startSession(page, serverControl, false);
    await joinD3(page, started);
    await page.setViewportSize(NARROW);
    await new ControlPanelPage(page).openSetup(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const preparation = new PreparationPage(page);
    await preparation.openScenario();
    await preparation.lockedGroup().click();
    await expectNoSidewaysScroll(page);
    const group = await boxOf(preparation.lockedGroup());
    expect(group.x + group.width).toBeLessThanOrEqual(NARROW.width);
  });
});

test.describe("views, history and connection (SX-56, SX-72, SX-73)", () => {
  test("SX-55 SX-56 More pushes a history entry, the browser back returns to the page, forward and a reload return to More, and the filled control closes it", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.connectHeading()).toBeVisible();
    await preparation.openMore();
    await expect(preparation.moreHeading()).toBeVisible();
    await expect(page).toHaveURL(/\?view=more$/u);
    expect(page.url()).not.toContain("#");
    await expect(preparation.closeMore()).toHaveAttribute("aria-current", "page");
    await expect(preparation.closeMore()).toHaveCSS("background-color", "rgb(17, 17, 17)");
    expect((await boxOf(preparation.closeMore())).height).toBeGreaterThanOrEqual(48);
    await preparation.openAdvanced();
    await expect(preparation.profileOption("ALS training")).toHaveAttribute(
      "aria-checked",
      "true",
      { timeout: JOIN_TIMEOUT_MS },
    );

    await page.goBack();
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(page).not.toHaveURL(/view=/u);
    await page.goForward();
    await expect(preparation.moreHeading()).toBeVisible();
    await page.reload();
    await expect(preparation.moreHeading()).toBeVisible();
    await preparation.closeMore().click();
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(page).not.toHaveURL(/view=/u);
  });

  test("SX-56 `view=scenario` and `view=preview` show the page, stay as typed and send nothing", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await openSetupOf(page, session);
    for (const query of [
      "?view=scenario",
      "?view=preview&scenario=als-adult",
      "?view=preview",
      "?view=bogus",
    ]) {
      await page.goto(`/control/${session.sessionId}/setup${query}`);
      const preparation = new PreparationPage(page);
      await expect(preparation.connectHeading(), query).toBeVisible();
      await expect(preparation.heading()).toBeVisible();
      expect(new URL(page.url()).search).toBe(query);
      await expect(page.getByRole("alert")).toHaveCount(0);
    }
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(0);
  });

  test("SX-72 after the run started the same page stays: the mode choice is disabled, the card has neither Change nor transitions, and the control panel still opens", async ({
    page,
    session,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(preparation.scenarioChoice()).toBeDisabled();
    await expect(preparation.manualChoice()).toBeDisabled();
    await expect(preparation.scenarioChoice()).toHaveAttribute("aria-checked", "true");
    const card = preparation.chosenScenario("ALS adult");
    await expect(card).toBeVisible();
    await expect(preparation.changeButton()).toHaveCount(0);
    await expect(preparation.transitions()).toHaveCount(0);
    await expect(card.getByText(/starting state/u)).toHaveCount(0);
    await expect(preparation.scenarioSearch()).toHaveCount(0);
    await expect(preparation.previewToggle()).toHaveAttribute("aria-expanded", "true");
    await preparation.previewToggle().click();
    await expect(preparation.previewToggle()).toHaveAttribute("aria-expanded", "false");
    await expect(preparation.openControl()).toBeVisible();
    await expect(page).toHaveURL(/\/setup$/u);
  });

  test("SX-73 the banner says the connection is lost, the controls that send are disabled with the reason, the rest stays usable and the full-page states keep the plain header", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openScenario();
    await expect(preparation.scenarioSearch()).toBeVisible();
    await expect(preparation.scenarioRow("ALS adult")).toBeEnabled();
    await expect(preparation.manualChoice()).toBeEnabled();
    await page.context().setOffline(true);
    await expect(preparation.banner()).toBeVisible();
    await expect(preparation.manualChoice()).toBeDisabled();
    await expect(preparation.manualChoice()).toHaveAccessibleDescription(
      "Connection lost – reconnecting…",
    );
    await expect(preparation.scenarioRow("ALS adult")).toBeDisabled();
    await expect(preparation.scenarioSearch()).toBeEnabled();
    await expect(preparation.categoryToggle(/^Cardiac arrest/u)).toBeEnabled();
    await expect(preparation.moreLink()).toBeEnabled();
    const header = await boxOf(preparation.header());
    const banner = await boxOf(preparation.banner());
    expect(banner.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    await page.context().setOffline(false);
    await expect(preparation.banner()).toBeHidden();
    await expect(preparation.manualChoice()).toBeEnabled();

    // A tab without the stored link: the full-page state of the route stands under the plain header.
    const bare = await page.context().newPage();
    await bare.setViewportSize(PHONE);
    await bare.goto(`/control/${session.sessionId}/setup`);
    await expect(bare.getByRole("heading", { level: 1 })).toHaveText(
      "This page needs the control link.",
    );
    const barePage = new PreparationPage(bare);
    await expect(barePage.homeLink()).toBeVisible();
    await expect(barePage.header().getByLabel("Language")).toBeVisible();
  });
});

/** The element is centred in a window of this width (SX-70). */
async function expectCentred(locator: Locator, width: number): Promise<void> {
  const box = await boxOf(locator);
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(1);
}

/** Opens the setup of a session on the page; the page object is returned. */
async function openSetupOf(page: Page, session: TestSession): Promise<PreparationPage> {
  await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
  const preparation = new PreparationPage(page);
  await expect(preparation.heading()).toBeVisible();
  return preparation;
}

test.describe("the section Scenario (SX-61..SX-68)", () => {
  test("SX-61 SX-62 the mode choice has two 52 px options, Scenario shows the search and the category cards with the first open, and Manual mode hides them", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await expect(preparation.scenarioHeading()).toBeVisible();
    await expect(preparation.manualChoice()).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByText(
        "You set the rhythm and the vital signs yourself, with no tasks and no assessment.",
      ),
    ).toBeVisible();
    for (const option of [preparation.manualChoice(), preparation.scenarioChoice()]) {
      expect((await boxOf(option)).height).toBe(MODE_OPTION_PX);
    }
    const manual = await boxOf(preparation.manualChoice());
    const scenario = await boxOf(preparation.scenarioChoice());
    expect(Math.abs(manual.width - scenario.width)).toBeLessThanOrEqual(1);
    await expect(preparation.scenarioSearch()).toHaveCount(0);

    await preparation.openScenario();
    await expect(preparation.scenarioChoice()).toHaveAttribute("aria-checked", "true");
    await expect(preparation.scenarioSearch()).toBeVisible();
    await expect(page.getByLabel("Search scenarios")).toHaveAttribute(
      "placeholder",
      "Scenario name",
    );
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(0);
    const first = preparation.categoryToggle(/^Cardiac arrest/u);
    await expect(first).toHaveAttribute("aria-expanded", "true");
    expect((await boxOf(first)).height).toBeGreaterThanOrEqual(52);
    const second = preparation.categoryToggle(/^Arrhythmia with a pulse/u);
    await expect(second).toHaveAttribute("aria-expanded", "false");
    const row = preparation.scenarioRow("ALS adult");
    await expect(row).toBeVisible();
    expect((await boxOf(row)).height).toBeGreaterThanOrEqual(44);
    await expect(row.getByText("Choose")).toHaveCSS("text-decoration-line", "underline");
    await expect(page.getByRole("heading", { level: 3, name: /^Cardiac arrest/u })).toBeVisible();
    // The list never shows a preview of a scenario that is not chosen, and no confirmation button.
    await expect(page.getByRole("button", { name: /^Choose · /u })).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await preparation.manualChoice().click();
    await expect(preparation.scenarioSearch()).toHaveCount(0);
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(0);
  });

  test("SX-63 SX-65 SX-67 SI-40 one tap chooses: the card takes the focus, shows the start rhythm, the transitions and the open preview, and the transitions change", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.openScenario();
    await preparation.scenarioSearch().fill("ALS child");
    await preparation.scenarioRow("ALS child").click();
    await expect.poll(() => session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);
    const card = preparation.chosenSection();
    await expect(card).toBeVisible();
    await expect(card).toBeFocused();
    await expect(preparation.scenarioSearch()).toHaveCount(0);
    await expect(preparation.scenarioChoice()).toHaveAttribute("aria-checked", "true");
    await expect(card.getByRole("heading", { level: 3, name: "ALS child" })).toBeVisible();
    await expect(card.getByRole("heading", { level: 3 })).toHaveCSS("font-size", "20px");
    await expect(card).toHaveCSS("border-top-width", "2px");
    await expect(card).toHaveCSS("border-top-style", "solid");
    await expect(card).toHaveCSS("border-top-left-radius", "8px");
    await expect(card).toHaveCSS("padding-top", "16px");
    await expect(card.getByText(/^Female 5 years · \d+ phases · ~\d+ min$/u)).toBeVisible();
    const change = await boxOf(preparation.changeButton());
    expect(change.height).toBe(44);
    await expect(
      card.getByText(/^Once a device connects, it shows the starting state: .+\.$/u),
    ).toBeVisible();
    const transitions = preparation.transitions();
    await expect(transitions).toBeVisible();
    for (const option of await transitions.getByRole("radio").all()) {
      expect((await boxOf(option)).height).toBe(TRANSITION_OPTION_PX);
    }
    // The page is taller than the window now: the button follows the card 24 px below it (SX-69).
    const cardBox = await boxOf(card);
    const buttonBox = await boxOf(preparation.openControl());
    expect(Math.round(buttonBox.y - (cardBox.y + cardBox.height))).toBe(24);
    await expect(preparation.previewToggle()).toHaveAttribute("aria-expanded", "true");
    await expect(
      card.getByText(/^Female, 5 years, 20 kg · \d+ tasks · \d+ automatic$/u),
    ).toBeVisible();
    await expect(card.getByRole("heading", { level: 4, name: "Key tasks" })).toBeVisible();
    await expect(
      card.getByRole("heading", { level: 4, name: "Briefing for the team" }),
    ).toBeVisible();
    await expect(
      card.getByRole("heading", { level: 4, name: /^Phases and transitions · \d+$/u }),
    ).toBeVisible();
    await expect(card.getByText("Course:")).toHaveCount(0);
    await expect(card.getByText(/starting with the phase/u)).toHaveCount(0);
    await preparation.previewToggle().click();
    await expect(preparation.previewToggle()).toHaveAttribute("aria-expanded", "false");
    await expect(card.getByRole("heading", { level: 4 })).toHaveCount(0);

    await card.getByRole("radio", { name: "Ask" }).click();
    await expect
      .poll(() => session.instructor.eventsOfType("scenarioModeChanged").at(-1)?.payload.mode)
      .toBe("ask");
    await expect(card.getByRole("radio", { name: "Ask" })).toHaveAttribute("aria-checked", "true");
  });

  test("SI-40 SI-41 SI-43 the open preview of ALS adult lists its 9 phases with rhythm, tasks, transitions and ends, and says what the monitor must do", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.chooseScenario("ALS adult");
    const card = preparation.chosenSection();
    await expect(
      card.getByRole("heading", { level: 4, name: "Phases and transitions · 9" }),
    ).toBeVisible();
    const phases = card.getByRole("list").filter({ hasText: "End of the scenario" });
    await expect(phases.getByRole("listitem")).toHaveCount(9);
    await expect(phases.getByRole("listitem").first()).toContainText(/ · 4 tasks/u);
    await expect(phases.getByText(/^→ .+ · .+/u).first()).toBeVisible();
    await expect(phases.getByText("End of the scenario")).toHaveCount(1);
    await expect(phases.getByText("End of the branch (deterioration)")).toHaveCount(1);
    await expect(phases.getByText("deterioration", { exact: true }).first()).toHaveCSS(
      "font-weight",
      "700",
    );
    await expect(
      card.getByText(
        "The monitor must be able to: defibrillation, AED rhythm analysis, and a 12-lead ECG.",
      ),
    ).toBeVisible();
  });

  test("SI-40 SI-43 a scenario without device actions has no line about the monitor", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.chooseScenario("Anaphylaxis");
    const card = preparation.chosenSection();
    await expect(
      card.getByRole("heading", { level: 4, name: /^Phases and transitions · \d+$/u }),
    ).toBeVisible();
    await expect(card.getByText(/The monitor must be able to/u)).toHaveCount(0);
  });

  test("SI-41 at 360 px the preview of the longest built-in scenario does not scroll sideways", async ({
    page,
    session,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(NARROW);
    const preparation = await openSetupOf(page, session);
    await preparation.chooseScenario("Motorcyclist: multiple trauma with an impaled object");
    const card = preparation.chosenSection();
    await expect(
      card.getByRole("heading", { level: 4, name: "Phases and transitions · 10" }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page);
    const box = await boxOf(card);
    expect(box.x + box.width).toBeLessThanOrEqual(NARROW.width);
  });

  test("SX-66 Change shows the list without sending anything, the search has the focus, the chosen row says Chosen, another row chooses and Manual mode sends selectScenario null", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.chooseScenario("ALS adult");
    await expect.poll(() => session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);
    await preparation.changeButton().click();
    await expect(preparation.scenarioSearch()).toBeFocused();
    await expect(preparation.chosenSection()).toHaveCount(0);
    await expect(preparation.scenarioChoice()).toHaveAttribute("aria-checked", "true");
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);
    await expect(preparation.scenarioRow("ALS adult")).toContainText("Chosen");
    // A tap on the chosen row returns to the card and sends nothing.
    await preparation.scenarioRow("ALS adult").click();
    await expect(preparation.chosenScenario("ALS adult")).toBeVisible();
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);
    // A tap on another row chooses it.
    await preparation.changeButton().click();
    await preparation.scenarioSearch().fill("Anaphylaxis");
    await preparation.firstScenarioRow().click();
    await expect.poll(() => session.instructor.eventsOfType("scenarioSelected")).toHaveLength(2);
    await expect(preparation.chosenScenario("Anaphylaxis")).toBeVisible();
    await preparation.manualChoice().click();
    await expect(preparation.manualMode()).toBeVisible();
    await expect(preparation.chosenSection()).toHaveCount(0);
    await expect(preparation.scenarioSearch()).toHaveCount(0);
    await expect
      .poll(() => session.instructor.eventsOfType("selectChecklist").at(-1)?.payload.checklistId)
      .toBeNull();
  });

  test("SX-66 a choice made on another panel replaces the open list with the card of the new scenario, and dropping it shows Manual mode", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.openScenario();
    await expect(preparation.scenarioSearch()).toBeVisible();
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    await expect(preparation.chosenScenario("ALS adult")).toBeVisible();
    await expect(preparation.scenarioSearch()).toHaveCount(0);
    await preparation.changeButton().click();
    await expect(preparation.scenarioSearch()).toBeVisible();
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "anaphylaxis" }),
    );
    await expect(preparation.chosenScenario("Anaphylaxis")).toBeVisible();
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: null }),
    );
    await expect(preparation.manualMode()).toBeVisible();
    await expect(preparation.chosenSection()).toHaveCount(0);
  });

  test("SX-68 in Manual mode with a device the line says what the device shows, and it is gone after the run started", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const device = await page.context().newPage();
    await openMonitor(device, session.sessionCode, "l15");
    const preparation = await openSetupOf(page, session);
    await expect(preparation.statusBlocks()).toHaveCount(1, { timeout: JOIN_TIMEOUT_MS });
    await expect(page.getByText(/^The device shows the starting state: .+\.$/u)).toBeVisible();
    await session.instructor.command({ type: "startRun" });
    await expect(page.getByText(/The device shows the starting state/u)).toHaveCount(0);
    await device.close();
  });

  test("SX-64 a MonitorD3 that joins locks the 12-lead scenarios in a folded group headed by the model, with the reason and plain rows", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, false);
    await joinD3(page, started);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const preparation = new PreparationPage(page);
    await preparation.openScenario();
    const locked = preparation.lockedGroup();
    await expect(locked).toBeVisible();
    await expect(locked).toContainText(/^Not possible with the connected MonitorD3 · \d+/u);
    await expect(locked).toContainText("They need a 12-lead ECG.");
    await expect(locked).toHaveAttribute("aria-expanded", "false");
    expect((await boxOf(locked)).height).toBeGreaterThanOrEqual(52);
    await expect(preparation.scenarioRow("ALS adult")).toHaveCount(0);
    await locked.click();
    await expect(locked).toHaveAttribute("aria-expanded", "true");
    const row = preparation.lockedRow("ALS adult");
    await expect(row).toBeVisible();
    expect((await boxOf(row)).height).toBeGreaterThanOrEqual(44);
    await expect(row.locator("svg[data-icon='lock']")).toBeVisible();
    await expect(row.getByRole("button")).toHaveCount(0);
    await expect(row.getByRole("link")).toHaveCount(0);
    await expect(row).not.toContainText("needs");
    await expect(page.getByRole("status").filter({ hasText: "Connected monitor" })).toHaveCount(0);
    await row.click({ force: true });
    expect(started.instructor.eventsOfType("scenarioSelected")).toHaveLength(0);
    await expect(preparation.chosenSection()).toHaveCount(0);
  });

  test("SX-61 SX-62 Tab reaches the checked mode option, each card toggle and each row, and Enter chooses a row", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    const preparation = await openSetupOf(page, session);
    await preparation.openScenario();
    await preparation.scenarioChoice().focus();
    await page.keyboard.press("Tab");
    await expect(preparation.scenarioSearch()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(preparation.categoryToggle(/^Cardiac arrest/u)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(preparation.firstScenarioRow()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(preparation.chosenSection()).toBeVisible();
    await expect(preparation.chosenSection()).toBeFocused();
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);
  });

  test("SX-61 SX-62 SX-65 the sizes hold on a desktop: the mode choice is 480 px, the search 480 px, the transitions 320 px, the card padding 20 px and its title 24 px", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    const preparation = await openSetupOf(page, session);
    await preparation.openScenario();
    await expect(preparation.scenarioSearch()).toBeVisible();
    const search = await boxOf(preparation.scenarioSearch().locator("xpath=ancestor::div[2]"));
    expect(search.width).toBeLessThanOrEqual(MODE_CHOICE_PX);
    const cards = await boxOf(preparation.categoryToggle(/^Cardiac arrest/u));
    expect(cards.width).toBeGreaterThanOrEqual(COLUMN_PX - 2);
    expect(cards.width).toBeLessThanOrEqual(COLUMN_PX);
    await preparation.scenarioRow("ALS adult").click();
    const card = preparation.chosenSection();
    await expect(card).toBeVisible();
    await expect(card).toHaveCSS("padding-top", "20px");
    await expect(card.getByRole("heading", { level: 3 })).toHaveCSS("font-size", "24px");
    expect((await boxOf(card)).width).toBe(COLUMN_PX);
    const transitions = await boxOf(preparation.transitions());
    expect(transitions.width).toBe(TRANSITIONS_PX);
    for (const option of await preparation.transitions().getByRole("radio").all()) {
      expect((await boxOf(option)).height).toBe(TRANSITION_OPTION_PX);
    }
    expect((await boxOf(preparation.changeButton())).height).toBe(44);
    for (const option of [preparation.manualChoice(), preparation.scenarioChoice()]) {
      expect((await boxOf(option)).height).toBe(MODE_OPTION_PX);
    }
    await expectCentred(card, NOTEBOOK.width);
  });
});

/** The languages of the layout journey. */
const LOCALES = ["en", "cs", "uk"] as const;

/** The widths of the layout journey: the narrowest phone, a phone, a tablet, the compact and the wide desktop (SX-71). */
const LAYOUT_WIDTHS = [360, 390, 700, 1180, 1920] as const;

test.describe("the setup page in every language and width (SX-71, UI-31)", () => {
  for (const locale of LOCALES) {
    test(`SX-71 SX-76 UI-31 in ${locale} nothing overlaps, nothing is cut without its name and every target is at least 44 px at 360 to 1920 px, waiting, the list, the card and More`, async ({
      page,
      session,
    }) => {
      test.setTimeout(180_000);
      await page.addInitScript((value: string): void => {
        localStorage.setItem("openresus.locale", value);
      }, locale);
      const region = page.locator("[data-region='setup']");
      for (const width of LAYOUT_WIDTHS) {
        await session.instructor.command(
          InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: null }),
        );
        await page.setViewportSize({ width, height: width < 700 ? 800 : 900 });
        await page.goto(`/control/${session.sessionId}/setup#t=${session.instructorToken}`);
        const preparation = new PreparationPage(page);
        await expect(preparation.heading()).toBeVisible();
        const states: [string, () => Promise<void>][] = [
          ["waiting", async (): Promise<void> => expect(preparation.qr()).toBeVisible()],
          [
            "list",
            async (): Promise<void> => {
              await preparation.openScenario();
              await expect(preparation.firstScenarioRow()).toBeVisible();
            },
          ],
          [
            "card",
            async (): Promise<void> => {
              await preparation.firstScenarioRow().click();
              await expect(preparation.chosenSection()).toBeVisible();
            },
          ],
          [
            "more",
            async (): Promise<void> => {
              await preparation.openMore();
              await expect(preparation.controlLink()).toBeVisible();
            },
          ],
          [
            "more open",
            async (): Promise<void> => {
              await preparation.openAdvanced();
              await expect(preparation.profileChoice()).toBeVisible();
            },
          ],
        ];
        for (const [name, enter] of states) {
          await enter();
          const label = `${locale} ${String(width)} ${name}`;
          expect(await textOverlaps(region), `${label}: overlapping texts`).toEqual([]);
          expect(await smallTargets(region), `${label}: targets under 44 px`).toEqual([]);
          // The options of the mode choice and of the transitions stay on one line, never broken inside a word.
          expect(
            await wrappedTexts(region, "[role='radio']"),
            `${label}: a text of an option broken over several lines`,
          ).toEqual([]);
          expect(await cutWithoutName(region), `${label}: a cut text without its name`).toEqual([]);
          await expectNoSidewaysScroll(page);
        }
      }
    });
  }
});

test.describe("the setup page on the design system", () => {
  for (const name of THEMES) {
    test(`SX-61..SX-67 SX-76..SX-80 the page, the list, the card and More have no WCAG violations at 390 x 844 and 1280 x 800 in the ${name} theme`, async ({
      page,
      session,
    }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: name });
      const panel = new ControlPanelPage(page);
      for (const size of [PHONE, NOTEBOOK]) {
        await page.setViewportSize(size);
        await panel.openSetup(session.sessionId, session.instructorToken);
        const preparation = new PreparationPage(page);
        await expect(preparation.connectHeading()).toBeVisible();
        await expect(new ThemePage(page).root()).toHaveAttribute("data-theme", name);
        await expectNoAxeViolations(page);
        await preparation.openScenario();
        await expect(preparation.scenarioRow("ALS adult")).toBeVisible();
        await expectNoAxeViolations(page);
        await preparation.scenarioSearch().fill("zzzz");
        await expect(page.getByText("No scenario matches.")).toBeVisible();
        await expectNoAxeViolations(page);
        await preparation.scenarioSearch().fill("ALS adult");
        await preparation.scenarioRow("ALS adult").click();
        await expect(preparation.chosenSection()).toBeVisible();
        await expectNoAxeViolations(page);
        await preparation.changeButton().click();
        await expect(preparation.scenarioRow("ALS adult")).toContainText("Chosen");
        await expectNoAxeViolations(page);
        await session.instructor.command(
          InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: null }),
        );
        await expect(preparation.manualMode()).toBeVisible();
        await preparation.openMore();
        await expect(preparation.controlLink()).toBeVisible();
        await expectNoAxeViolations(page);
        await preparation.openAdvanced();
        await expect(preparation.profileChoice()).toBeVisible();
        await expectNoAxeViolations(page);
      }
    });

    test(`SX-60 SX-64 a connected device with the QR block unfolded and the locked group open have no WCAG violations at 390 x 844 and 1280 x 800 in the ${name} theme`, async ({
      browser,
      page,
      serverControl,
    }) => {
      test.setTimeout(120_000);
      const started = await startSession(page, serverControl, false);
      await joinD3(page, started);
      // The page clock of a browser context is shared by its pages, and axe needs timers: the panel
      // gets a context of its own once the device has joined.
      const panelContext = await browser.newContext({
        baseURL: PREVIEW_ORIGIN,
        locale: "en-US",
        colorScheme: name,
      });
      try {
        for (const size of [PHONE, NOTEBOOK]) {
          // A page of its own for each size: the address differs only by its fragment, which would not reload the page.
          const connected = await panelContext.newPage();
          await connected.setViewportSize(size);
          await new ControlPanelPage(connected).openSetup(
            started.created.sessionId,
            started.created.instructorToken,
          );
          const onScreen = new PreparationPage(connected);
          await expect(onScreen.statusBlocks()).toHaveCount(1, { timeout: JOIN_TIMEOUT_MS });
          await expectNoAxeViolations(connected);
          await onScreen.showQr().click();
          await expect(onScreen.qr()).toBeVisible();
          await expectNoAxeViolations(connected);
          await onScreen.openScenario();
          await onScreen.lockedGroup().click();
          await expect(onScreen.lockedRow("ALS adult")).toBeVisible();
          await expectNoAxeViolations(connected);
          await connected.close();
        }
      } finally {
        await panelContext.close();
      }
    });
  }
});

test.describe("the profile of the monitors in More (MP-09, SX-79, SX-43, SX-44)", () => {
  test("SX-79 MP-09 SX-43 the setup has no model cards, Advanced is folded and opens to the profiles every model has", async ({
    page,
    session,
  }) => {
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await expect(page.getByRole("radiogroup", { name: "Monitor" })).toHaveCount(0);
    await expect(preparation.link()).toHaveAttribute(
      "href",
      `http://127.0.0.1:4173/d/${session.sessionCode}`,
    );
    await preparation.openMore();
    await expect(preparation.advanced()).toHaveAttribute("aria-expanded", "false");
    await expect(preparation.profileChoice()).toHaveCount(0);
    await preparation.openAdvanced();
    await expect(preparation.profileOption("ALS training")).toHaveAttribute(
      "aria-checked",
      "true",
      { timeout: JOIN_TIMEOUT_MS },
    );
    await expect(preparation.profileChoice().getByRole("radio")).toHaveText([
      "Factory",
      "ALS training",
    ]);
    await expect(
      page.getByText("More profiles by model are offered once a device is connected."),
    ).toBeVisible();
  });

  test("SX-79 SX-43 MP-10 Factory is the default of every monitor model and the run record shows the commands", async ({
    page,
    session,
  }) => {
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
    await preparation.profileOption("Factory").click();
    await expect(preparation.profileOption("Factory")).toHaveAttribute("aria-checked", "true");
    await expect
      .poll(() =>
        session.instructor
          .eventsOfType("setDefaultSetupProfile")
          .filter((entry) => entry.payload.profileId === "factory")
          .map((entry) => entry.payload.deviceId)
          .sort(),
      )
      .toEqual(["monitor-b8", "monitor-c3", "monitor-d3", "monitor-g1", "monitor-l15"]);
  });

  test("SX-79 SX-44 MP-09 a connected monitor adds a group of its model, and a choice sets the default and the profile of the instance", async ({
    page,
    session,
  }) => {
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await preparation.openMore();
    await preparation.openAdvanced();
    const group = preparation.modelProfiles("MonitorL15");
    await expect(group.getByRole("radio", { name: "AED training" })).toBeVisible({
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect(group.getByRole("radio")).toContainText(["Factory", "ALS training"]);
    // The group of a model has the look of the shared choice: 48 px options, 400 px wide from --split (SX-79).
    for (const option of await group.getByRole("radio").all()) {
      expect((await boxOf(option)).height).toBe(48);
    }
    expect((await boxOf(group)).width).toBe((await boxOf(preparation.profileChoice())).width);
    await expect(group.getByRole("radio", { name: "ALS training" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await group.getByRole("radio", { name: "AED training" }).click();
    await expect(group.getByRole("radio", { name: "AED training" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect
      .poll(() =>
        session.instructor
          .eventsOfType("setDeviceSetupProfile")
          .map((entry) => entry.payload.profileId),
      )
      .toEqual(["aed-training"]);
    // The models now differ: no option of the shared choice is checked and the page says so.
    await expect(preparation.profileChoice().getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(page.getByText("The profiles differ between models.")).toBeVisible();
    await devicePage.close();
  });
});

test.describe("the page More: control link, units, profile, end and About (SX-76..SX-80)", () => {
  test("SX-77 SX-41 the control link opens the run screen in a second browser context", async ({
    page,
    session,
    browser,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    const link = await preparation.controlLink().inputValue();
    expect(link).toBe(
      `${PREVIEW_ORIGIN}/control/${session.sessionId}#t=${session.instructorToken}`,
    );
    const other = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
    try {
      const second = await other.newPage();
      await second.goto(link);
      await expect(new PreparationPage(second).startRun()).toBeVisible();
    } finally {
      await other.close();
    }
  });

  test("SX-77 SX-41 SX-06 Copy link copies the control link and says Copied for 2 s without moving the row", async ({
    page,
    session,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    const before = await boxOf(preparation.copyControlLinkButton());
    const field = await boxOf(preparation.controlLink());
    await preparation.copyControlLinkButton().click();
    const copied = page.getByRole("button", { name: "Copied" });
    await expect(copied).toBeVisible();
    expect(await boxOf(copied)).toEqual(before);
    expect(await boxOf(preparation.controlLink())).toEqual(field);
    expect(await page.evaluate(async () => navigator.clipboard.readText())).toBe(
      await preparation.controlLink().inputValue(),
    );
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
    expect(await boxOf(page.getByRole("button", { name: "Copy link" }))).toEqual(before);
  });

  test("SX-77 SX-41 at 360 px the page More has no horizontal scroll with the long control link", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(NARROW);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    await expect(preparation.controlLink()).toBeVisible();
    await preparation.openAdvanced();
    const scroll = await pageScroll(page);
    expect(scroll.documentScrollWidth).toBe(NARROW.width);
    expect(scroll.windowWidth).toBe(NARROW.width);
    await expectNoSidewaysScroll(page);
    // The link scrolls inside its own field and is cut there, never widening the page.
    const field = await preparation.controlLink().evaluate((element: HTMLInputElement) => ({
      scroll: element.scrollWidth,
      client: element.clientWidth,
    }));
    expect(field.scroll).toBeGreaterThan(field.client);
  });

  test("SX-76 SX-77 on a phone the sections are h2 of 17 px with a hairline under them, the QR code is 160 px and centred over its caption, the link row and the note, and the link is mono 13 px beside a 44 px button", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    await expect(preparation.controlLink()).toBeVisible();
    for (const name of ["Control from another device", "Units in this panel", "Advanced"]) {
      const region = page.getByRole("region", { name });
      // The toggle of Advanced is the button in its h2 and sets the size itself.
      await expect(
        name === "Advanced"
          ? region.getByRole("button", { name })
          : region.getByRole("heading", { level: 2, name }),
      ).toHaveCSS("font-size", "17px");
      await expect(region).toHaveCSS("border-bottom-width", "1px");
      await expect(region).toHaveCSS("padding-bottom", "24px");
    }
    const column = await boxOf(page.getByRole("region", { name: "Control from another device" }));
    const qr = await boxOf(preparation.controlQr());
    expect([qr.width, qr.height]).toEqual([160, 160]);
    expect(qr.x + qr.width / 2).toBe(column.x + column.width / 2);
    const caption = await boxOf(page.getByText("Control panel link · instructor only"));
    expect(caption.y).toBeGreaterThanOrEqual(qr.y + qr.height);
    expect(caption.x + caption.width / 2).toBeCloseTo(column.x + column.width / 2, 0);
    await expect(page.getByText("Control panel link · instructor only")).toHaveCSS(
      "font-size",
      "14px",
    );
    await expect(page.getByText("Control panel link · instructor only")).toHaveCSS(
      "font-weight",
      "600",
    );
    const field = await boxOf(preparation.controlLink());
    expect(field.y).toBeGreaterThan(caption.y + caption.height);
    await expect(preparation.controlLink()).toHaveCSS("font-size", "13px");
    await expect(preparation.controlLink()).toHaveCSS(
      "font-family",
      /mono|Mono|Courier|monospace/u,
    );
    await expect(preparation.controlLink()).toHaveCSS("color", "rgb(55, 65, 81)");
    const copy = preparation.copyControlLinkButton();
    expect((await boxOf(copy)).height).toBe(44);
    await expect(copy).toHaveCSS("border-top-width", "2px");
    await expect(copy).toHaveCSS("font-size", "15px");
    await expect(copy.locator("svg")).toBeVisible();
    const note = await boxOf(page.getByText(/^Save this link/u));
    const copyBox = await boxOf(copy);
    expect(note.y).toBeGreaterThan(copyBox.y + copyBox.height);
  });

  test("SX-77 from --split the QR code is on the left, 32 px from the label line, the link row and the note on the right, 12 px apart, with the h2 at 18 px", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(NOTEBOOK);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    await expect(preparation.controlLink()).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Control from another device" }),
    ).toHaveCSS("font-size", "18px");
    const qr = await boxOf(preparation.controlQr());
    expect([qr.width, qr.height]).toEqual([160, 160]);
    const caption = await boxOf(page.getByText("Control panel link · instructor only"));
    const row = await boxOf(preparation.controlLink().locator("xpath=.."));
    const note = await boxOf(page.getByText(/^Save this link/u));
    expect(caption.x - (qr.x + qr.width)).toBe(32);
    expect(row.x).toBe(caption.x);
    expect(note.x).toBe(caption.x);
    expect(caption.y).toBeGreaterThanOrEqual(qr.y);
    expect(caption.y - qr.y).toBeLessThan(8);
    expect(row.y - (caption.y + caption.height)).toBe(12);
    expect(note.y - (row.y + row.height)).toBe(12);
    // The column is 720 px and the right edge of the row is the right edge of the column (SX-70).
    expect(row.x + row.width).toBe(qr.x - 0 + COLUMN_PX);
  });

  for (const [size, group] of [
    [PHONE, 160],
    [NOTEBOOK, 200],
  ] as const) {
    test(`SX-78 at ${String(size.width)} x ${String(size.height)} each unit row has its label on the left and a ${String(group)} px choice on the right with two 44 px options 6 px apart`, async ({
      page,
      session,
    }) => {
      await page.setViewportSize(size);
      await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
      const preparation = new PreparationPage(page);
      await preparation.openMore();
      const section = await boxOf(page.getByRole("region", { name: "Units in this panel" }));
      for (const name of ["EtCO2 (capnometry)", "Temperature (body)", "Blood pressure (NIBP)"]) {
        const choice = preparation.unitChoice(name);
        const box = await boxOf(choice);
        expect(box.width).toBe(group);
        expect(box.x + box.width).toBe(section.x + section.width);
        const [first, second] = await preparation.unitChoice(name).getByRole("radio").all();
        const [one, two] = await Promise.all([boxOf(first ?? choice), boxOf(second ?? choice)]);
        expect([one.height, two.height]).toEqual([44, 44]);
        expect(two.x - (one.x + one.width)).toBe(6);
        expect(one.width).toBe((group - 6) / 2);
        // The label stands on the left of the row, on its own, level with the choice.
        const labelId = (await choice.getAttribute("aria-labelledby")) ?? "";
        const label = await boxOf(page.locator(`[id="${labelId}"]`));
        expect(label.x).toBe(section.x);
        expect(label.x + label.width).toBeLessThanOrEqual(box.x);
        for (const radio of await choice.getByRole("radio").all()) {
          const fits = await radio.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
          );
          expect(fits).toBe(true);
        }
      }
      await expect(
        page.getByText("The units on the monitor screen come from its setup profile (Advanced)."),
      ).toHaveCSS("font-size", "14px");
    });
  }

  for (const [size, width] of [
    [PHONE, 342],
    [NOTEBOOK, 400],
  ] as const) {
    test(`SX-79 at ${String(size.width)} x ${String(size.height)} Advanced is a 56 px toggle in an h2 that opens a two-column choice of 48 px options ${String(width)} px wide, with the help line and the line about more profiles under it`, async ({
      page,
      session,
    }) => {
      await page.setViewportSize(size);
      await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
      const preparation = new PreparationPage(page);
      await preparation.openMore();
      const toggle = preparation.advanced();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect((await boxOf(toggle)).height).toBeGreaterThanOrEqual(56);
      await expect(toggle).toHaveCSS("font-weight", "700");
      await expect(toggle).toHaveCSS("font-size", size.width < 1100 ? "17px" : "18px");
      await expect(page.getByRole("heading", { level: 2, name: "Advanced" })).toBeVisible();
      await preparation.openAdvanced();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      const choice = await boxOf(preparation.profileChoice());
      expect(choice.width).toBe(width);
      const [one, two] = await Promise.all(
        (await preparation.profileChoice().getByRole("radio").all()).map(boxOf),
      );
      expect([one?.height, two?.height]).toEqual([48, 48]);
      expect(two?.x).toBeGreaterThan((one?.x ?? 0) + (one?.width ?? 0));
      const help = await boxOf(page.getByText(/^Profile = the monitor setup/u));
      expect(help.y).toBeGreaterThan(choice.y + choice.height);
      await expect(page.getByText(/^Profile = the monitor setup/u)).toHaveCSS("font-size", "14px");
      const later = await boxOf(
        page.getByText("More profiles by model are offered once a device is connected."),
      );
      expect(later.y).toBeGreaterThan(help.y + help.height);
    });
  }

  for (const size of [PHONE, NOTEBOOK]) {
    test(`SX-80 at ${String(size.width)} x ${String(size.height)} End training and About come after the hairline of Advanced, at least 48 px high, the button full width on a phone and its own width on a desktop`, async ({
      page,
      session,
    }) => {
      await page.setViewportSize(size);
      await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
      const preparation = new PreparationPage(page);
      await preparation.openMore();
      const advanced = await boxOf(page.getByRole("region", { name: "Advanced" }));
      const end = await boxOf(preparation.endTraining());
      const about = await boxOf(preparation.aboutLink());
      const column = await boxOf(page.getByRole("region", { name: "Units in this panel" }));
      expect(end.y - (advanced.y + advanced.height)).toBe(20);
      expect(end.height).toBeGreaterThanOrEqual(48);
      expect(about.height).toBeGreaterThanOrEqual(48);
      expect(about.y).toBeGreaterThan(end.y + end.height);
      if (size.width < 700) {
        expect(end.width).toBe(column.width);
      } else {
        expect(end.width).toBeLessThan(column.width / 2);
        expect(end.x).toBe(column.x);
      }
      await expect(preparation.endTraining()).toHaveCSS("border-top-width", "2px");
      await expect(preparation.aboutLink()).toHaveCSS("text-decoration-line", "underline");
    });
  }

  test("SX-80 SX-47 while the run is going End run stands above End training, in the same look, and asks first", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    const endRun = page.getByRole("button", { name: "End run", exact: true });
    await expect(endRun).toBeVisible();
    const [run, training] = await Promise.all([boxOf(endRun), boxOf(preparation.endTraining())]);
    expect(run.y + run.height).toBeLessThan(training.y);
    expect([run.width, run.height]).toEqual([training.width, training.height]);
    await endRun.click();
    const dialog = page.getByRole("dialog", { name: "End the run?" });
    await expect(dialog).toBeVisible();
    expect(session.instructor.eventsOfType("endRun")).toHaveLength(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("SX-78 SX-42 a unit chosen on the page More shows on the run screen, and every unit option is at least 44 px high", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    for (const name of ["EtCO2 (capnometry)", "Temperature (body)", "Blood pressure (NIBP)"]) {
      const options = preparation.unitChoice(name).getByRole("radio");
      await expect(options).toHaveCount(2);
      for (const option of await options.all()) {
        expect((await boxOf(option)).height).toBeGreaterThanOrEqual(44);
      }
    }
    await preparation.unitChoice("Temperature (body)").getByRole("radio", { name: "°F" }).click();
    await preparation
      .unitChoice("Blood pressure (NIBP)")
      .getByRole("radio", { name: "kPa" })
      .click();
    await expect(
      preparation.unitChoice("Temperature (body)").getByRole("radio", { name: "°F" }),
    ).toHaveAttribute("aria-checked", "true");
    await preparation.leaveSubpage();
    await preparation.openControl().click();
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await expect(patient.valueButton("Temp")).toHaveText("98.2");
    await expect(patient.valueButton("NIBP")).toHaveText("16.0/10.7");
  });

  test("SX-80 SX-45 End training asks first and ends the training on the confirmation", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(PHONE);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openMore();
    await preparation.endTraining().click();
    const dialog = page.getByRole("dialog", { name: "End the training?" });
    await expect(dialog).toBeVisible();
    expect(session.instructor.eventsOfType("endSession")).toHaveLength(0);
    await dialog.getByRole("button", { name: "End", exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "The training has ended" }),
    ).toBeVisible();
  });

  test("SX-80 SX-46 About opens as a sheet on a phone and a dialog on a desktop, and the focus returns to the link", async ({
    page,
    session,
  }) => {
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    for (const size of [PHONE, COMPACT]) {
      await page.setViewportSize(size);
      await preparation.openMore();
      await preparation.aboutLink().click();
      const dialog = page.getByRole("dialog", { name: "About" });
      await expect(dialog).toBeVisible();
      await expectNoAxeViolations(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(preparation.aboutLink()).toBeFocused();
      await preparation.leaveSubpage();
    }
  });
});
