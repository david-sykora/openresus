import { DeviceInstanceIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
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

/** The server clock and the page clock move together in steps of at most 0.4 s, as on a running device. */
const STEP_MS = 400;

/** The time the sweeps run before the button is pressed. */
const LEAD_IN_MS = 400;

/**
 * The capture times after the press. The cuff steps fall on multiples of 50 ms of the page clock,
 * which is paused and moves only by the steps of the test, so the picture is a function of the steps
 * alone; 25 ms after a step edge keeps the capture off the edge. 1025 ms is the pressure 80 mmHg
 * of the inflation, 3925 ms is 25 ms after the end of the deflation. The failure is made at 1000 ms.
 * The sweeps run on the same clock from the first frame, so their picture is a function of the same steps.
 */
const INFLATING_MS = 1025;
const DONE_MS = 3925;
const FAIL_AT_MS = 1000;

test.beforeEach(() => {
  requireVisualContainer();
});

/** The patient of the baselines: every source attached, the pressure fixed so the result is 128/82 with the mean 97. */
const PARTS = ["pads", "spo2Probe", "co2Line", "nibpCuff"] as const;

/** A device page of a new session with everything attached, ready, and the sweeps run for the lead-in. */
interface Scene {
  readonly device: MonitorG1Page;
  readonly serverControl: ServerControl;
  readonly failNow: () => Promise<void>;
}

/** Moves the server clock and the page clock together. */
async function runFor(
  scene: Pick<Scene, "device" | "serverControl">,
  totalMs: number,
): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await scene.serverControl.advanceClock(step);
    await scene.device.advance(step);
  }
}

/** Opens a MonitorG1 at a viewport with everything attached and runs the sweeps for the lead-in. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
): Promise<Scene> {
  const session = await startMonitorG1Session(page, serverControl, true);
  for (const part of PARTS) {
    await setPart(session.instructor, part, true);
  }
  await session.instructor.command({
    type: "setVitals",
    vitals: { systolic: 128, diastolic: 82 },
    transitionMs: 0,
  });
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  await expect(device.region("co2.number")).toHaveText("38", { timeout: JOIN_TIMEOUT_MS });
  const scene: Scene = {
    device,
    serverControl,
    failNow: async () => {
      const deviceInstanceId = DeviceInstanceIdSchema.parse(session.instructor.deviceInstanceId());
      await session.instructor.command({ type: "failNibpNow", deviceInstanceId, kind: "motion" });
    },
  };
  await runFor(scene, LEAD_IN_MS);
  return scene;
}

/** Presses the NIBP button and runs the cuff for a time. */
async function measureFor(scene: Scene, ms: number): Promise<void> {
  await scene.device.button("Measure BP").click();
  await runFor(scene, ms);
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

const STAGES: readonly (readonly [string, G1Viewport])[] = [
  ["1280 x 720", LANDSCAPE_VIEWPORT],
  ["390 x 844", PORTRAIT_VIEWPORT],
];

test.describe("MonitorG1 NIBP baselines", () => {
  for (const [size, viewport] of STAGES) {
    test(`DM-15 G1-NBP-001 G1-NBP-003 G1-NBP-004 G1-NBP-006 G1-NBP-016 G1-SCR-020 monitor-g1-nibp-inflating baseline at ${size}: Cancel, Inflating cuff…, Cuff mmHg, 80, and the bar filled to 80 / 180`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await measureFor(scene, INFLATING_MS);
      await expect(scene.device.region("nibp.number")).toHaveText("80");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "nibp-inflating", viewport);
    });

    test(`G1-NBP-007 G1-NBP-010 G1-NBP-016 monitor-g1-nibp-done baseline at ${size}: Measure BP, Last measurement, 128/82, Mean (97) and an empty bar`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await measureFor(scene, DONE_MS);
      await expect(scene.device.region("nibp.number")).toHaveText("128/82");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "nibp-done", viewport);
    });

    test(`G1-NBP-011 G1-NBP-012 G1-NBP-016 monitor-g1-nibp-failed baseline at ${size}: Measure BP, Measurement failed, –/–, no mean line and an empty bar`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await measureFor(scene, FAIL_AT_MS);
      await scene.failNow();
      await expect(scene.device.region("nibp.status")).toHaveText("Measurement failed", {
        timeout: JOIN_TIMEOUT_MS,
      });
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "nibp-failed", viewport);
    });
  }
});
