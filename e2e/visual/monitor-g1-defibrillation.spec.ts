import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { HIDE_DEVICE_MENU_STYLE, requireVisualContainer } from "./visual-support.js";

import type { G1Part, G1Viewport } from "../pages/monitor-g1.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The most that may differ from a baseline: 0.1 % of the pixels, as for the other devices. */
const MAX_DIFF_PIXEL_RATIO = 0.001;

/** How long the join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The server clock and the page clock move together in steps of at most 0.4 s, as on a running device. */
const STEP_MS = 400;

/** The time the sweeps run before a control is pressed. */
const LEAD_IN_MS = 400;

/**
 * The capture times. The steps of the charge fall on multiples of 100 ms of the page clock after the
 * press, which is paused and moves only by the steps of the test, so the picture is a function of the
 * steps alone; 25 ms after a step edge keeps the capture off the edge. 1025 ms after the press is the
 * charge 40 %, 2525 ms is 25 ms after the charge is complete. The armed pulse of `SHOCK` is a CSS
 * animation on the real clock, so the charged test pauses it with the Web Animations API at 250 ms
 * of its 1 s cycle ({@link PULSE_FROZEN_MS}, at least 120 ms from the edges at 0, 500 and 1000 ms),
 * where the ring is half way between 0 px and 12 px, and captures with animations allowed; the
 * other tests have the pulse cancelled (`animations: "disabled"`). The markers of
 * SYNC are drawn from the rhythm of the patient and the sweep, which run on the same clock.
 */
const CHARGING_MS = 1025;
const CHARGED_MS = 2525;
const SYNC_RUN_MS = 3025;
const PULSE_FROZEN_MS = 250;

test.beforeEach(() => {
  requireVisualContainer();
});

/** The patient of the baselines: every source attached but the cuff. */
const PARTS: readonly G1Part[] = ["pads", "spo2Probe", "co2Line"];

/** A device page of a new session with the parts attached, ready, and the sweeps run for the lead-in. */
interface Scene {
  readonly device: MonitorG1Page;
  readonly serverControl: ServerControl;
}

/** Moves the server clock and the page clock together. */
async function runFor(scene: Scene, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await scene.serverControl.advanceClock(step);
    await scene.device.advance(step);
  }
}

/** Opens a MonitorG1 at a viewport with the given parts attached and runs the sweeps for the lead-in. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  parts: readonly G1Part[] = PARTS,
): Promise<Scene> {
  const session = await startMonitorG1Session(page, serverControl, true);
  for (const part of parts) {
    await setPart(session.instructor, part, true);
  }
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  await expect(device.region("co2.number")).toHaveText("38", { timeout: JOIN_TIMEOUT_MS });
  const scene: Scene = { device, serverControl };
  await runFor(scene, LEAD_IN_MS);
  return scene;
}

/** Presses Charge and runs the charge for a time. */
async function chargeFor(scene: Scene, ms: number): Promise<void> {
  await scene.device.button("Charge").click();
  await runFor(scene, ms);
}

/**
 * Compares the whole viewport with the baseline `monitor-g1-<name>-<width>x<height>.png`. Animations
 * are switched off (finished or cancelled) unless the test has paused the one it shows.
 */
async function expectBaseline(
  page: Page,
  name: string,
  viewport: G1Viewport,
  animations: "allow" | "disabled" = "disabled",
): Promise<void> {
  await expect(page).toHaveScreenshot(
    `monitor-g1-${name}-${String(viewport.width)}x${String(viewport.height)}.png`,
    { animations, maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO, stylePath: HIDE_DEVICE_MENU_STYLE },
  );
}

const STAGES: readonly (readonly [string, G1Viewport])[] = [
  ["1280 x 720", LANDSCAPE_VIEWPORT],
  ["390 x 844", PORTRAIT_VIEWPORT],
];

test.describe("MonitorG1 defibrillation baselines", () => {
  for (const [size, viewport] of STAGES) {
    test(`DM-15 G1-DEF-002 G1-DEF-005 G1-DEF-006 G1-DEF-016 G1-SCR-019 monitor-g1-defibrillation-charging baseline at ${size}: Charge disabled with the bar at 40 %, Charging… 40 %, SHOCK dimmed, − and + dimmed`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await chargeFor(scene, CHARGING_MS);
      await expect(scene.device.region("defi.status")).toHaveText("Charging… 40 %");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "defibrillation-charging", viewport);
    });

    test(`G1-DEF-007 G1-DEF-016 G1-SCR-017 G1-SCR-019 monitor-g1-defibrillation-charged baseline at ${size}: Disarm, SHOCK lit crimson with white text, the bar full, an empty status line`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await chargeFor(scene, CHARGED_MS);
      await expect(scene.device.button("Disarm")).toBeEnabled();
      await expect(scene.device.region("defi.status")).toHaveText("");
      await scene.device.pausePulseAt(PULSE_FROZEN_MS);
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "defibrillation-charged", viewport, "allow");
    });

    test(`G1-DEF-010 G1-DEF-011 G1-DEF-016 monitor-g1-defibrillation-shocked baseline at ${size}: Charge enabled, SHOCK dimmed, Shock delivered: 200 J`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await chargeFor(scene, CHARGED_MS);
      await scene.device.button("SHOCK").click();
      await expect(scene.device.region("defi.status")).toHaveText("Shock delivered: 200 J");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "defibrillation-shocked", viewport);
    });

    test(`G1-SYN-001 G1-SYN-003 G1-SCR-021 monitor-g1-defibrillation-sync baseline at ${size}: SYNC on filled with its text, a 16 x 10 triangle at the top of the ECG band at each R peak`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport);
      await scene.device.button("SYNC off").click();
      await runFor(scene, SYNC_RUN_MS);
      await expect(scene.device.button("SYNC on")).toBeVisible();
      expect((await scene.device.markerInk()).pixels).toBeGreaterThan(0);
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "defibrillation-sync", viewport);
    });

    test(`G1-DEF-012 G1-DEF-016 monitor-g1-defibrillation-no-pads baseline at ${size}: Charge, SHOCK and Start pacing dimmed, Attach the pads in both blocks, − + and SYNC usable`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport, ["spo2Probe", "co2Line"]);
      await expect(scene.device.region("defi.status")).toHaveText("Attach the pads");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "defibrillation-no-pads", viewport);
    });
  }
});
