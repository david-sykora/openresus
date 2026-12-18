import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_VIEWPORT,
  setEcgCable,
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

/** The sweeps are drawn in steps of 0.4 s, as on a running device. */
const STEP_MS = 400;

/**
 * The capture time after the first frame: 2.8 s. The landscape ECG and pleth have written 448 px
 * of their 638 px (the capnogram 224 px), the portrait ones 161 px of 228 px (the capnogram 80 px),
 * so the picture shows the wave, the erase bar and the part the previous sweep has not yet cleared.
 * The page clock is paused and moves only by the steps of the test, the frame grid is aligned
 * (`MonitorG1Page.open`) and the vitals of a new training are constant, so the picture is a function
 * of the steps alone. Nothing on the screen blinks or pulses (no sync marker, no pace spike), so
 * there is no edge in time to keep 120 ms away from; the snapshot tick of 250 ms changes no pixel.
 */
const CAPTURE_MS = 2800;

test.beforeEach(() => {
  requireVisualContainer();
});

/** What the scene attaches before the page loads and which lead is chosen. */
interface Scene {
  readonly parts: readonly G1Part[];
  /** Connects a 3-wire cable with every electrode on. */
  readonly cable?: boolean;
  /** The lead button that is pressed before the sweeps run. */
  readonly lead?: "Pads" | "II";
  /** A number that proves the first snapshot arrived: its region and text. */
  readonly ready: readonly [string, string];
}

/** Opens a MonitorG1 at a viewport, attaches the scene, runs the sweeps for {@link CAPTURE_MS} and removes the sound hint. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  scene: Scene,
): Promise<MonitorG1Page> {
  const session = await startMonitorG1Session(page, serverControl, false);
  for (const part of scene.parts) {
    await setPart(session.instructor, part, true);
  }
  if (scene.cable === true) {
    await setEcgCable(session.instructor, "limb3");
  }
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  await expect(device.region(scene.ready[0])).toHaveText(scene.ready[1], {
    timeout: JOIN_TIMEOUT_MS,
  });
  if (scene.lead === "II") {
    await device.button("II").click();
    await expect(device.button("II")).toHaveAttribute("aria-pressed", "true");
  }
  for (let done = 0; done < CAPTURE_MS; done += STEP_MS) {
    const step = Math.min(STEP_MS, CAPTURE_MS - done);
    await serverControl.advanceClock(step);
    await device.advance(step);
  }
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

/** Every source on the patient; `Pads` is pressed (G1-ECG-001). */
const PADS_LEAD: Scene = {
  parts: ["pads", "spo2Probe", "co2Line"],
  ready: ["co2.number", "38"],
};

/** Only the ECG cable and the probe and the line: the pads are off, `II` is pressed. */
const LEAD_II: Scene = {
  parts: ["spo2Probe", "co2Line"],
  cable: true,
  lead: "II",
  ready: ["co2.number", "38"],
};

/** `II` is pressed but there is no cable: the ECG is a dashed baseline while the pleth and the capnogram sweep. */
const II_MISSING: Scene = {
  parts: ["pads", "spo2Probe", "co2Line"],
  lead: "II",
  ready: ["co2.number", "38"],
};

/** The pads only: the pleth and the capnogram are dashed baselines while the ECG sweeps. */
const SENSORS_MISSING: Scene = {
  parts: ["pads"],
  ready: ["ecg.number", "80"],
};

const STAGES: readonly (readonly [string, G1Viewport])[] = [
  ["1280 x 720", LANDSCAPE_VIEWPORT],
  ["390 x 844", PORTRAIT_VIEWPORT],
];

test.describe("MonitorG1 monitoring baselines", () => {
  for (const [size, viewport] of STAGES) {
    test(`DM-15 G1-ECG-005 G1-SPO-002 G1-CO2-002 G1-SCR-018 G1-STG-005 G1-STG-006 monitor-g1-monitoring-pads baseline at ${size}: everything attached, Pads pressed, the three sweeps 2.8 s after the start in the colours of their rows`, async ({
      page,
      serverControl,
    }) => {
      await openScene(page, serverControl, viewport, PADS_LEAD);
      await expectBaseline(page, "monitoring-pads", viewport);
    });

    test(`G1-ECG-001 G1-ECG-002 G1-ECG-003 G1-ECG-004 monitor-g1-monitoring-lead-ii baseline at ${size}: the ECG cable and no pads, II pressed, lead II sweeps`, async ({
      page,
      serverControl,
    }) => {
      await openScene(page, serverControl, viewport, LEAD_II);
      await expectBaseline(page, "monitoring-lead-ii", viewport);
    });

    test(`G1-ECG-002 G1-ECG-006 G1-ECG-007 monitor-g1-monitoring-ecg-missing baseline at ${size}: II pressed without a cable, a dashed baseline and HR – in the ECG row while the pleth and the capnogram sweep`, async ({
      page,
      serverControl,
    }) => {
      await openScene(page, serverControl, viewport, II_MISSING);
      await expectBaseline(page, "monitoring-ecg-missing", viewport);
    });

    test(`G1-SPO-001 G1-CO2-001 G1-SPO-003 G1-CO2-003 monitor-g1-monitoring-sensors-missing baseline at ${size}: no probe and no sampling line, dashed baselines and the en dash in the SpO2 and CO2 rows while the ECG sweeps`, async ({
      page,
      serverControl,
    }) => {
      await openScene(page, serverControl, viewport, SENSORS_MISSING);
      await expectBaseline(page, "monitoring-sensors-missing", viewport);
    });
  }
});
