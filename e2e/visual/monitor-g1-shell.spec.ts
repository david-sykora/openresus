import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  LARGE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { HIDE_DEVICE_MENU_STYLE, requireVisualContainer } from "./visual-support.js";

import type { G1Viewport } from "../pages/monitor-g1.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The most that may differ from a baseline: 0.1 % of the pixels, as for the other devices. */
const MAX_DIFF_PIXEL_RATIO = 0.001;

/** How long the join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

test.beforeEach(() => {
  requireVisualContainer();
});

/** What is attached to the patient when the device joins. */
type Attached = "everything" | "nothing";

/**
 * Opens a MonitorG1 at a viewport on a patient with the vitals of a new training (80 /min, 98 %,
 * 38 mmHg, 16 /min): the pads, the cuff, the probe and the sampling line are attached or nothing is
 * (then every source is missing and every number is the en dash, so the look does not depend on
 * when the first snapshot arrives); the sound hint of the host is gone and the mouse is out of the
 * way. The page clock is paused and the session time has not moved, so a sweep has drawn nothing yet.
 */
async function openIdle(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  attached: Attached,
): Promise<MonitorG1Page> {
  const session = await startMonitorG1Session(page, serverControl, false);
  if (attached === "everything") {
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await session.instructor.command({
      type: "setAttachment",
      attachment: "nibpCuff",
      value: true,
    });
    await setPart(session.instructor, "spo2Probe", true);
    await setPart(session.instructor, "co2Line", true);
  }
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  if (attached === "everything") {
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    await expect(device.region("co2.number")).toHaveText("38");
  }
  await expect(device.region("defi.status")).toHaveText(
    attached === "everything" ? "Ready" : "Attach the pads",
  );
  await device.dismissSoundHint();
  return device;
}

/** Compares the whole viewport with the baseline `monitor-g1-<name>-<width>x<height>.png`. */
async function expectBaseline(page: Page, name: string, viewport: G1Viewport): Promise<void> {
  await expect(page).toHaveScreenshot(
    `monitor-g1-${name}-${String(viewport.width)}x${String(viewport.height)}.png`,
    {
      animations: "disabled",
      maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO,
      stylePath: HIDE_DEVICE_MENU_STYLE,
    },
  );
}

test.describe("MonitorG1 idle screen baselines", () => {
  test("DM-15 G1-STG-020 G1-STG-021 G1-STG-022 G1-STG-023 G1-STG-024 G1-STG-025 G1-STG-026 G1-SCR-001 G1-SCR-021 monitor-g1-idle baseline at 1280 x 720: the landscape stage at scale 1 with the pads and the cuff attached, Pads pressed, SHOCK dimmed", async ({
    page,
    serverControl,
  }) => {
    await openIdle(page, serverControl, LANDSCAPE_VIEWPORT, "everything");
    await expectBaseline(page, "idle", LANDSCAPE_VIEWPORT);
  });

  test("G1-STG-030 G1-STG-031 G1-STG-032 G1-STG-033 G1-STG-034 G1-STG-035 G1-STG-036 G1-SCR-013 monitor-g1-idle baseline at 390 x 844: the portrait stage at scale 1, vitals, then Defibrillation, then Pacing, nothing below the bottom edge", async ({
    page,
    serverControl,
  }) => {
    await openIdle(page, serverControl, PORTRAIT_VIEWPORT, "everything");
    await expectBaseline(page, "idle", PORTRAIT_VIEWPORT);
  });

  test("G1-STG-004 monitor-g1-idle baseline at 1920 x 1080: the landscape stage at scale 1.5 fills the viewport", async ({
    page,
    serverControl,
  }) => {
    await openIdle(page, serverControl, LARGE_VIEWPORT, "everything");
    await expectBaseline(page, "idle", LARGE_VIEWPORT);
  });

  test("G1-SCR-015 G1-PLT-002 monitor-g1-detached baseline at 1280 x 720: nothing attached, Charge, Start pacing and Measure BP dimmed, the status texts ask for the pads and the cuff", async ({
    page,
    serverControl,
  }) => {
    await openIdle(page, serverControl, LANDSCAPE_VIEWPORT, "nothing");
    await expectBaseline(page, "detached", LANDSCAPE_VIEWPORT);
  });

  test("G1-SCR-015 G1-PLT-002 monitor-g1-detached baseline at 390 x 844: nothing attached in the portrait stage", async ({
    page,
    serverControl,
  }) => {
    await openIdle(page, serverControl, PORTRAIT_VIEWPORT, "nothing");
    await expectBaseline(page, "detached", PORTRAIT_VIEWPORT);
  });

  test("G1-SCR-016 monitor-g1-focus baseline at 1280 x 720: the first Tab puts the focus ring of 3 px in the focus colour around Pads", async ({
    page,
    serverControl,
  }) => {
    const device = await openIdle(page, serverControl, LANDSCAPE_VIEWPORT, "everything");
    await page.keyboard.press("Tab");
    await expect(device.button("Pads")).toBeFocused();
    await expectBaseline(page, "focus", LANDSCAPE_VIEWPORT);
  });
});
