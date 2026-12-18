import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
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
 * The capture time, counted from the press of the start button. The pulses of 70 /min fall 857.14 ms
 * after the press and every 857.14 ms after that, on the page clock, which is paused and moves only by
 * the steps of the test, so the picture is a function of the steps alone. 2150 ms is 436 ms after the
 * second pulse (1714.29 ms) and 421 ms before the third (2571.43 ms): the two spikes (and, when the
 * heart is captured, the two paced complexes that follow them, 40 to 200 ms after each pulse) are
 * complete and no pulse is within 120 ms of the capture.
 */
const PACED_MS = 2150;

/** The capture thresholds of the patient: below the 60 mA the device starts with, and above it. */
const CAPTURING_THRESHOLD_MA = 40;
const MISSED_THRESHOLD_MA = 100;

test.beforeEach(() => {
  requireVisualContainer();
});

/** The patient of the baselines: every source attached but the cuff, in asystole so that every complex is the device's own. */
const PARTS: readonly G1Part[] = ["pads", "spo2Probe", "co2Line"];

/** A device page of a new session with the parts attached, ready, and the sweeps run for the lead-in. */
interface Scene {
  readonly device: MonitorG1Page;
  readonly serverControl: ServerControl;
  readonly session: Awaited<ReturnType<typeof startMonitorG1Session>>;
}

/** Moves the server clock and the page clock together. */
async function runFor(scene: Scene, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await scene.serverControl.advanceClock(step);
    await scene.device.advance(step);
  }
}

/** Opens a MonitorG1 at a viewport on a patient in asystole whose capture threshold is given, and runs the sweeps for the lead-in. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  thresholdMa: number,
): Promise<Scene> {
  const session = await startMonitorG1Session(page, serverControl, true);
  await session.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("asystole"),
  });
  for (const part of PARTS) {
    await setPart(session.instructor, part, true);
  }
  await session.instructor.command({
    type: "setPacingResponse",
    captureThresholdMa: thresholdMa,
    mechanicalCapture: true,
  });
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  await expect(device.region("ecg.trace")).toHaveAttribute("data-trace", "wave", {
    timeout: JOIN_TIMEOUT_MS,
  });
  const scene: Scene = { device, serverControl, session };
  await runFor(scene, LEAD_IN_MS);
  return scene;
}

/** Presses the start button and waits until the server has the report. */
async function startPacing(scene: Scene): Promise<void> {
  await scene.device.button("Start pacing").click();
  await expect(scene.device.region("pace.state")).toHaveText("● Running");
  await expect
    .poll(() => scene.session.instructor.eventsOfType("pacingChanged"), {
      timeout: JOIN_TIMEOUT_MS,
    })
    .toHaveLength(1);
}

/**
 * Compares the whole viewport with the baseline `monitor-g1-<name>-<width>x<height>.png`. Animations
 * are switched off: none of the pacing pictures shows one.
 */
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

test.describe("MonitorG1 pacing baselines", () => {
  for (const [size, viewport] of STAGES) {
    test(`DM-15 G1-PAC-001 G1-PAC-005 G1-PAC-012 monitor-g1-pacing-off baseline at ${size}: Off in the muted colour, Start pacing outlined on the pale fill, 70 /min and 60 mA, no spike on the ECG`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport, CAPTURING_THRESHOLD_MA);
      await runFor(scene, PACED_MS);
      await expect(scene.device.region("pace.state")).toHaveText("Off");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "pacing-off", viewport);
    });

    test(`G1-PAC-001 G1-PAC-005 G1-PAC-008 G1-PAC-009 G1-PAC-012 monitor-g1-pacing-running baseline at ${size}: ● Running, Stop pacing filled, pace spikes on the ECG at 70 /min and no paced complex (the current is below the threshold)`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport, MISSED_THRESHOLD_MA);
      await startPacing(scene);
      await runFor(scene, PACED_MS);
      await expect(scene.device.region("ecg.number")).toHaveText("0");
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "pacing-running", viewport);
    });

    test(`G1-PAC-001 G1-PAC-009 G1-PAC-010 G1-PAC-012 monitor-g1-pacing-captured baseline at ${size}: ● Running, a paced complex after each spike, HR and PR at the paced rate of 70`, async ({
      page,
      serverControl,
    }) => {
      const scene = await openScene(page, serverControl, viewport, CAPTURING_THRESHOLD_MA);
      await startPacing(scene);
      await serverControl.advanceClock(PATIENT_TICK_MS);
      await expect(scene.device.region("ecg.number")).toHaveText("70", {
        timeout: JOIN_TIMEOUT_MS,
      });
      await expect(scene.device.region("spo2.pulse")).toHaveText("PR 70 /min");
      await runFor(scene, PACED_MS);
      await scene.device.dismissSoundHint();
      await expectBaseline(page, "pacing-captured", viewport);
    });
  }
});
