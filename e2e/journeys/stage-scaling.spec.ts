import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "../fixtures/test.js";
import { POWER_BUTTON_ID, lastEventText } from "../pages/dev-layout.page.js";
import { MonitorG1Page, startMonitorG1Session } from "../pages/monitor-g1.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { openDevice as openB8Device } from "../support/monitor-b8-steps.js";
import { openDevice as openC3Device } from "../support/monitor-c3-steps.js";
import { openD3Device } from "../support/monitor-d3-steps.js";

import type { DevLayoutPage, StageTransform } from "../pages/dev-layout.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page } from "@playwright/test";

const DEVICE_ID = "monitor-l15";
/** The stage of a device is the rectangle of its art: full height, the width of its layout (ADR 0026). */
const STAGE_HEIGHT = 1080;
const L15_STAGE_WIDTH = 1744.17;
const D3_STAGE_WIDTH = 1301.2;
const D3_DEVICE_ID = "monitor-d3";
/** Decimal places that two px or scale values must agree on. */
const PRECISION = 3;
/** Decimal places for a box measured by the browser: it rounds boxes to 1/64 px, and 1744.17 stage px is not a multiple of it. */
const BOX_PRECISION = 1;

interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

const FULL_HD: ViewportSize = { width: 1920, height: 1080 };
const HD: ViewportSize = { width: 1280, height: 720 };
const SQUARE: ViewportSize = { width: 1000, height: 1000 };
const XGA: ViewportSize = { width: 1024, height: 768 };
const ALL_SIZES: readonly ViewportSize[] = [FULL_HD, HD, SQUARE, XGA];

/** Waits until the rendered stage transform matches, so no fixed sleeps are needed (TE-03). */
async function expectStageTransform(
  devLayoutPage: DevLayoutPage,
  expected: StageTransform,
): Promise<void> {
  await expect
    .poll(async () => (await devLayoutPage.stageTransform()).scale)
    .toBeCloseTo(expected.scale, PRECISION);
  const actual = await devLayoutPage.stageTransform();
  // The stage box is placed on a whole pixel (ADR 0026).
  expect(actual.offsetX).toBe(Math.round(expected.offsetX));
  expect(actual.offsetY).toBe(Math.round(expected.offsetY));
}

async function openAt(devLayoutPage: DevLayoutPage, size: ViewportSize): Promise<void> {
  await devLayoutPage.resize(size.width, size.height);
  await devLayoutPage.open(DEVICE_ID);
}

test("the stage scale is 1 at 1920x1080 and the art is centred", async ({ devLayoutPage }) => {
  await openAt(devLayoutPage, FULL_HD);

  await expectStageTransform(devLayoutPage, {
    scale: 1,
    offsetX: (FULL_HD.width - L15_STAGE_WIDTH) / 2,
    offsetY: 0,
  });
  // The centring offset (87.92) on a whole pixel (ADR 0026).
  expect((await devLayoutPage.stageTransform()).offsetX).toBe(88);
});

test("the stage scale is 2/3 at 1280x720 and the art is centred", async ({ devLayoutPage }) => {
  await openAt(devLayoutPage, HD);

  await expectStageTransform(devLayoutPage, {
    scale: 2 / 3,
    offsetX: (HD.width - (L15_STAGE_WIDTH * 2) / 3) / 2,
    offsetY: 0,
  });
});

test("the stage is letterboxed vertically and centred at 1000x1000", async ({
  devLayoutPage,
  page,
}) => {
  await openAt(devLayoutPage, SQUARE);

  const scale = SQUARE.width / L15_STAGE_WIDTH;
  const scaledHeight = STAGE_HEIGHT * scale;
  const bar = (SQUARE.height - scaledHeight) / 2;
  await expectStageTransform(devLayoutPage, { scale, offsetX: 0, offsetY: bar });

  const box = await devLayoutPage.stage().boundingBox();
  expect(box).not.toBeNull();
  expect(box?.x).toBeCloseTo(0, PRECISION);
  expect(box?.width).toBeCloseTo(SQUARE.width, BOX_PRECISION);
  expect(box?.height).toBeCloseTo(scaledHeight, BOX_PRECISION);
  // The bars above and below the stage are equal: the stage is centred.
  expect(box?.y).toBeCloseTo(Math.round(bar), BOX_PRECISION);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(
    Math.round(bar) + scaledHeight,
    BOX_PRECISION,
  );
  expect(page.viewportSize()).toEqual(SQUARE);
});

test("the art of MonitorL15 grows on a 4:3 display: the scale is 1024 / 1744.17, more than 1024 / 1920", async ({
  devLayoutPage,
}) => {
  await openAt(devLayoutPage, XGA);

  const scale = XGA.width / L15_STAGE_WIDTH;
  expect(scale).toBeGreaterThan(XGA.width / 1920);
  await expectStageTransform(devLayoutPage, {
    scale,
    offsetX: 0,
    offsetY: (XGA.height - STAGE_HEIGHT * scale) / 2,
  });
});

test("the art of MonitorD3 fills the height of a 4:3 display: the scale is 768 / 1080", async ({
  devLayoutPage,
}) => {
  await devLayoutPage.resize(XGA.width, XGA.height);
  await devLayoutPage.open(D3_DEVICE_ID);

  const scale = XGA.height / STAGE_HEIGHT;
  expect(scale).toBeCloseTo(0.7111, 4);
  await expectStageTransform(devLayoutPage, {
    scale,
    offsetX: (XGA.width - D3_STAGE_WIDTH * scale) / 2,
    offsetY: 0,
  });
  const box = await devLayoutPage.stage().boundingBox();
  expect(box?.height).toBeCloseTo(XGA.height, BOX_PRECISION);
});

test("the stage follows a viewport resize", async ({ devLayoutPage }) => {
  await openAt(devLayoutPage, FULL_HD);
  await expectStageTransform(devLayoutPage, {
    scale: 1,
    offsetX: (FULL_HD.width - L15_STAGE_WIDTH) / 2,
    offsetY: 0,
  });

  await devLayoutPage.resize(HD.width, HD.height);

  await expectStageTransform(devLayoutPage, {
    scale: 2 / 3,
    offsetX: (HD.width - (L15_STAGE_WIDTH * 2) / 3) / 2,
    offsetY: 0,
  });
});

for (const size of ALL_SIZES) {
  test(`the ON hotspot shows down then up at ${String(size.width)}x${String(size.height)}`, async ({
    devLayoutPage,
  }) => {
    await openAt(devLayoutPage, size);
    await expect(devLayoutPage.lastEventOverlay()).toHaveText("No event yet");
    const recording = await devLayoutPage.recordOverlayTexts();

    await devLayoutPage.pressAndRelease(POWER_BUTTON_ID);

    const texts = await recording.jsonValue();
    const down = lastEventText(POWER_BUTTON_ID, "down");
    const up = lastEventText(POWER_BUTTON_ID, "up");
    expect(texts.filter((text) => text === down || text === up)).toEqual([down, up]);
  });
}

/** A device page, opened at the viewport in which its stage has scale 1. */
interface DevicePageOpener {
  readonly id: string;
  readonly artWidth: number;
  readonly open: (page: Page, serverControl: ServerControl) => Promise<void>;
}

/** The box of an element on the page, in viewport px. */
interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function boxOf(locator: Locator): Promise<PageBox> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box (it is not visible).");
  }
  return box;
}

function expectBox(actual: PageBox, expected: PageBox): void {
  expect(actual.x).toBeCloseTo(expected.x, BOX_PRECISION);
  expect(actual.y).toBeCloseTo(expected.y, BOX_PRECISION);
  expect(actual.width).toBeCloseTo(expected.width, BOX_PRECISION);
  expect(actual.height).toBeCloseTo(expected.height, BOX_PRECISION);
}

const DEVICE_PAGES: readonly DevicePageOpener[] = [
  {
    id: "monitor-l15",
    artWidth: L15_STAGE_WIDTH,
    open: async (page, serverControl): Promise<void> => {
      const created = await serverControl.createSession(["monitor-l15"]);
      await new MonitorL15Page(page).open(created.sessionCode);
    },
  },
  {
    id: "monitor-c3",
    artWidth: 1521.35,
    open: async (page, serverControl): Promise<void> => {
      await openC3Device(page, serverControl);
    },
  },
  {
    id: "monitor-b8",
    artWidth: 1153.85,
    open: async (page, serverControl): Promise<void> => {
      await openB8Device(page, serverControl);
    },
  },
  {
    id: "monitor-d3",
    artWidth: D3_STAGE_WIDTH,
    open: async (page, serverControl): Promise<void> => {
      await openD3Device(page, serverControl);
    },
  },
];

for (const device of DEVICE_PAGES) {
  test(`the root of ${device.id} fills its stage, the stage is the art rectangle and is centred at scale 1`, async ({
    page,
    serverControl,
  }) => {
    await device.open(page, serverControl);

    const stage = await boxOf(page.getByTestId("fixed-stage"));
    expectBox(stage, {
      x: Math.round((FULL_HD.width - device.artWidth) / 2),
      y: 0,
      width: device.artWidth,
      height: STAGE_HEIGHT,
    });
    expectBox(await boxOf(page.getByTestId(device.id)), stage);
  });
}

/**
 * A MonitorG1 viewport and the stage it gets (ADR 0029, G1-STG-002 to G1-STG-004): the landscape
 * stage of 1280 x 720 px or the portrait stage of 390 x 844 px, chosen by the orientation of the
 * viewport and scaled uniformly to fit it (the portrait stage: the viewport minus the free bar).
 */
interface G1StageCase {
  readonly name: string;
  readonly viewport: ViewportSize;
  readonly orientation: "landscape" | "portrait";
}

const G1_LANDSCAPE: ViewportSize = { width: 1280, height: 720 };
const G1_PORTRAIT: ViewportSize = { width: 390, height: 844 };

/** The bar that `DeviceHost` keeps free at the bottom while the portrait stage is in force (DM-20, DM-23). */
const G1_PORTRAIT_BAR_PX = 68;

const G1_CASES: readonly G1StageCase[] = [
  { name: "full HD", viewport: FULL_HD, orientation: "landscape" },
  { name: "the landscape stage at scale 1", viewport: HD, orientation: "landscape" },
  { name: "XGA", viewport: XGA, orientation: "landscape" },
  {
    name: "the portrait stage at scale 1 above the bar",
    viewport: { width: 390, height: G1_PORTRAIT.height + G1_PORTRAIT_BAR_PX },
    orientation: "portrait",
  },
  { name: "a tall tablet", viewport: { width: 800, height: 1200 }, orientation: "portrait" },
  { name: "a narrow phone", viewport: { width: 360, height: 640 }, orientation: "portrait" },
];

for (const { name, viewport, orientation } of G1_CASES) {
  test(`G1-STG-002 G1-STG-003 the ${orientation} stage of MonitorG1 is its screen, scaled uniformly to fit ${name} (${String(viewport.width)}x${String(viewport.height)}) and centred`, async ({
    page,
    serverControl,
  }) => {
    const session = await startMonitorG1Session(page, serverControl, false);
    const device = new MonitorG1Page(page);
    await device.open(session.created.sessionCode, viewport);
    await expect(device.root()).toHaveAttribute("data-orientation", orientation);

    const stageSize = orientation === "landscape" ? G1_LANDSCAPE : G1_PORTRAIT;
    // The portrait stage is fitted into the window minus the free bar of the menu button (DM-20).
    const areaHeight = viewport.height - (orientation === "portrait" ? G1_PORTRAIT_BAR_PX : 0);
    const scale = Math.min(viewport.width / stageSize.width, areaHeight / stageSize.height);
    const stage = await boxOf(page.getByTestId("fixed-stage"));
    expectBox(stage, {
      x: Math.round((viewport.width - stageSize.width * scale) / 2),
      y: Math.round((areaHeight - stageSize.height * scale) / 2),
      width: stageSize.width * scale,
      height: stageSize.height * scale,
    });
    // The screen fills its stage, so it has the same box (no art, no frame).
    expectBox(await boxOf(page.getByTestId("monitor-g1")), stage);
  });
}

/** The CSS px the Records button and its list keep from the corner of the page (TL-11). */
const CORNER_PX = 24;
const LIST_BOTTOM_PX = 76;

for (const size of [FULL_HD, HD, XGA]) {
  test(`TL-11 the Records button and the list keep their CSS px at ${String(size.width)}x${String(size.height)}: 24 px from the corner, 44 px high, list 420 px wide at 76 px`, async ({
    page,
  }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.resize(size.width, size.height);
    await twelveLead.open("list");

    const button = await boxOf(twelveLead.recordsButton());
    const list = await boxOf(twelveLead.list());
    expect(button.height).toBeCloseTo(44, BOX_PRECISION);
    expect(button.width).toBeGreaterThanOrEqual(180);
    expect(button.x + button.width).toBeCloseTo(size.width - CORNER_PX, BOX_PRECISION);
    expect(button.y + button.height).toBeCloseTo(size.height - CORNER_PX, BOX_PRECISION);
    expect(list.width).toBeCloseTo(420, BOX_PRECISION);
    expect(list.x + list.width).toBeCloseTo(size.width - CORNER_PX, BOX_PRECISION);
    expect(list.y + list.height).toBeCloseTo(size.height - LIST_BOTTOM_PX, BOX_PRECISION);
    expect(list.height).toBeLessThanOrEqual(600);
  });

  test(`TL-03 the sheet is drawn in its own 1920 x 1080 overlay stage under a scrim over the whole page at ${String(size.width)}x${String(size.height)}`, async ({
    page,
  }) => {
    const twelveLead = new TwelveLeadPage(page);
    await twelveLead.resize(size.width, size.height);
    await twelveLead.open("sheet");

    const scale = Math.min(size.width / 1920, size.height / STAGE_HEIGHT);
    await expect.poll(async () => twelveLead.overlayStageScale()).toBeCloseTo(scale, PRECISION);
    const scrim = page.getByTestId("twelve-lead-view").locator(":scope > div").first();
    expectBox(await boxOf(scrim), { x: 0, y: 0, width: size.width, height: size.height });
    // The sheet is 1820 x 924 stage px centred in the overlay stage, so it is centred in the page.
    const sheet = await boxOf(twelveLead.sheet());
    expectBox(sheet, {
      x: (size.width - 1820 * scale) / 2,
      y: (size.height - 924 * scale) / 2,
      width: 1820 * scale,
      height: 924 * scale,
    });
  });
}

/** What a device page reports about the browser's touch gestures over its stage (TI-01, TI-02, TI-04). */
interface StageTouchReport {
  readonly hostTouchAction: string;
  readonly hostUserSelect: string;
  readonly controlTouchAction: string;
  readonly contextMenuCancelled: boolean;
}

for (const device of DEVICE_PAGES) {
  test(`TI-01 TI-02 TI-04 the stage of ${device.id} allows no double-tap zoom, text selection or context menu, and its controls keep touch-action none`, async ({
    page,
    serverControl,
  }) => {
    await device.open(page, serverControl);

    const control = page.getByTestId("fixed-stage").getByRole("button").first();
    const report = await control.evaluate((button: HTMLElement): StageTouchReport => {
      const host = button.closest("[data-testid='fixed-stage']")?.parentElement;
      if (host === null || host === undefined) {
        throw new Error("The stage has no host");
      }
      const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      button.dispatchEvent(event);
      return {
        hostTouchAction: getComputedStyle(host).touchAction,
        hostUserSelect: getComputedStyle(host).userSelect,
        controlTouchAction: getComputedStyle(button).touchAction,
        contextMenuCancelled: event.defaultPrevented,
      };
    });

    expect(report).toEqual({
      hostTouchAction: "manipulation",
      hostUserSelect: "none",
      controlTouchAction: "none",
      contextMenuCancelled: true,
    });
  });
}

/** The stylesheet of `FixedStage` as written; the browser drops properties it does not know. */
const STAGE_CSS_PATH = join(
  import.meta.dirname,
  "..",
  "..",
  "packages/device-sdk/src/stage/FixedStage.module.css",
);

/** The declarations of the `.host` rule of the stage stylesheet, comments removed, one per entry. */
function stageHostDeclarations(): readonly string[] {
  const rule = readFileSync(STAGE_CSS_PATH, "utf8")
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .split("}")
    .map((block) => block.split("{"))
    .find(([selector]) => selector?.trim() === ".host");
  return (rule?.[1] ?? "")
    .split(";")
    .map((declaration) => declaration.trim().replace(/\s+/gu, " "))
    .filter((declaration) => declaration !== "");
}

test("TI-01 TI-02 TI-03 the host rule of the stage declares touch-action manipulation, user-select none and -webkit-touch-callout none", () => {
  expect(stageHostDeclarations()).toEqual(
    expect.arrayContaining([
      "touch-action: manipulation",
      "user-select: none",
      "-webkit-touch-callout: none",
    ]),
  );
});
