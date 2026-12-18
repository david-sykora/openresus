import { expect, test } from "../fixtures/test.js";
import {
  PACING_CURRENT_MA,
  openDevice,
  startPacer,
  startPacingScene,
} from "../support/monitor-c3-steps.js";
import { attachSinusOnCable } from "../support/twelve-lead-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { OpenedDevice } from "../support/monitor-c3-steps.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-c3";

/**
 * The heart rate of the patient of the 12-lead ECG baselines: a beat every 1 000 ms. The QRS triangles
 * change twice in a beat (they appear when the screen reads the clock after the QRS, and the erase
 * gap takes them 9.1 s later), so a quiet instant exists in every period, whatever the phase of the
 * time block of the status line (period 1 000 ms too).
 */
const ECG12_RATE_BPM = 60;

/** The time between two beats of that patient, in ms. */
const BEAT_PERIOD_MS = 1_000;

/**
 * Page time after the lead is valid until HR shows (C3-ECG-018: 5 s) and the values settle. A test
 * stays below about 45 s of page time: the socket of the page has no ping in the paused page
 * clock, and after that it shows `Connection lost. Reconnecting...` over the baseline.
 */
const HR_SETTLE_MS = 5_200;

/** Page time after the preview opened at which `Start` is pressed: 10 s plus a margin (C3-L12-021). */
const START_AFTER_MS = 10_200;

/** The page time the quiet-frame search only watches before it accepts a frame: two beats and a margin. */
const WATCH_MS = 2_200;

/** The most page time a quiet-frame search takes after the watch, in ms. */
const SEARCH_AFTER_WATCH_MS = 1_500;

/** The time from `OK` until the analysis has ended and its text has changed, with a margin of 200 ms (C3-L12-031). */
const ANALYSIS_ENDED_MS = 2_700;

/** The time Monitor is held for the palette toggle (C3-CTL-018). */
const MONITOR_HOLD_MS = 3_000;

/** The frequency of the pacer of the refusal baseline in /min and the time its HR needs to settle on it (as the pacer baseline of monitoring mode, C3-PAC-091). */
const PACER_RATE_BPM = 35;
const PACED_HR_SETTLE_MS = 12_000;

test.beforeEach(requireVisualContainer);

/** What a scene chooses besides the defaults: the ECG cable and the light palette. */
interface SceneOptions {
  readonly cable?: "twelveLead" | "limb5";
  readonly light?: boolean;
}

/**
 * Switches the device on and gives it sinus rhythm on the 6-pole cable; the screen has applied the
 * patient when the lead label shows. With `light` Monitor is held for 3 s while the values settle,
 * which switches the palette (C3-SCR-081) and costs no page time on top of the settling.
 */
async function startScene(opened: OpenedDevice, options: SceneOptions = {}): Promise<void> {
  await opened.device.boot();
  await attachSinusOnCable(opened.instructor, ECG12_RATE_BPM, options.cable ?? "twelveLead");
  await expect(opened.device.screen().getByText("IIauto", { exact: true })).toBeVisible();
  if (options.light === true) {
    await opened.device.hold("Monitor", MONITOR_HOLD_MS);
    await opened.device.advance(HR_SETTLE_MS - MONITOR_HOLD_MS);
  } else {
    await opened.device.advance(HR_SETTLE_MS);
  }
}

/** Presses `D-ECG` (softkey 5) and waits for the grid. */
async function openPreview(opened: OpenedDevice): Promise<void> {
  await opened.device.press("Softkey 5");
  await expect(opened.device.ecg12Grid()).toBeVisible();
}

/**
 * Moves the page clock to the quiet frame at or after `offsetMs` of page time from now: the search
 * watches the last {@link WATCH_MS} before it (the triangles of the preview change twice in a beat),
 * so it takes the first frame from `offsetMs` on that is 140 ms or more from every change.
 */
async function quietAfter(opened: OpenedDevice, offsetMs: number): Promise<void> {
  await opened.device.advance(offsetMs - WATCH_MS);
  await opened.device.advanceToQuietEcg12Frame({
    beatPeriodMs: BEAT_PERIOD_MS,
    learnMs: WATCH_MS,
    maxMs: WATCH_MS + SEARCH_AFTER_WATCH_MS,
  });
}

/** The quiet frame of a screen that does not move (the frozen grid): the time block only is watched, for at most `maxMs`. */
async function quietFrozen(opened: OpenedDevice, maxMs: number): Promise<void> {
  await opened.device.advanceToQuietEcg12Frame({ beatPeriodMs: BEAT_PERIOD_MS, learnMs: 0, maxMs });
}

/** Takes the focus off the control and compares the page with the baseline. */
async function shoot(opened: OpenedDevice, name: string): Promise<void> {
  await opened.device.releaseFocus();
  await expectScreenshot(opened.device.screen().page(), name, PREFIX);
}

test.describe("MonitorC3 12-lead ECG screens at a frozen session time", () => {
  test("SC-180 C3-L12-012 C3-L12-020 the preview filling 8.3 s after it opened", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await quietAfter(opened, 8_300);
    await shoot(opened, "ecg12-preview-filling");
  });

  test("SC-180 C3-L12-017 the preview filling in the light palette", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened, { light: true });
    await openPreview(opened);
    await quietAfter(opened, 8_300);
    await shoot(opened, "ecg12-preview-filling-light");
  });

  test("SC-181 C3-L12-021 the preview ready 12 s after it opened with the erase gap", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await quietAfter(opened, 12_000);
    await shoot(opened, "ecg12-preview-ready");
  });

  test("SC-180 C3-L12-022 C3-L12-023 OQ-846 gain x2 and the 40 Hz low pass 5 s after the restart", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await opened.device.press("Softkey 1");
    await opened.device.press("Softkey 5");
    await quietAfter(opened, 5_000);
    await shoot(opened, "ecg12-preview-gain-filter");
  });

  test("SC-180 C3-L12-019 the 4-pole cable: the no-signal line in the chest cells", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened, { cable: "limb5" });
    await openPreview(opened);
    await quietAfter(opened, 8_300);
    await shoot(opened, "ecg12-preview-limb-cable");
  });

  test("SC-182 C3-L12-027 the patient dialog over the frozen grid", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await expect(opened.device.ecg12Dialog()).toBeVisible();
    await quietFrozen(opened, 2_000);
    await shoot(opened, "ecg12-patient-dialog");
  });

  test("SC-182 C3-L12-027 the patient dialog with Age 50 in edit", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await opened.device.turnDial(1);
    await opened.device.pressDial();
    await opened.device.turnDial(1);
    await expect(opened.device.ecg12Dialog().getByText("50", { exact: true })).toBeVisible();
    await quietFrozen(opened, 2_000);
    await shoot(opened, "ecg12-patient-dialog-edit");
  });

  test("SC-182 C3-L12-017 C3-L12-027 the patient dialog in the light palette", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened, { light: true });
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await expect(opened.device.ecg12Dialog()).toBeVisible();
    await quietFrozen(opened, 2_000);
    await shoot(opened, "ecg12-patient-dialog-light");
  });

  test("SC-183 C3-L12-031 the analysis with the frozen grid and empty softkeys", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await opened.device.press("Softkey 6");
    await quietFrozen(opened, 1_200);
    await shoot(opened, "ecg12-analysing");
  });

  test("SC-184 C3-L12-035 the measured state", async ({ page, serverControl }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await opened.device.press("Softkey 6");
    await opened.device.advance(ANALYSIS_ENDED_MS);
    await expect(opened.device.ecg12Band().getByText("D-ECG measured")).toBeVisible();
    await quietFrozen(opened, 2_000);
    await shoot(opened, "ecg12-measured");
  });

  test("SC-184 C3-L12-017 C3-L12-035 the measured state in the light palette", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened, { light: true });
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await opened.device.press("Softkey 6");
    await opened.device.advance(ANALYSIS_ENDED_MS);
    await expect(opened.device.ecg12Band().getByText("D-ECG measured")).toBeVisible();
    await quietFrozen(opened, 2_000);
    await shoot(opened, "ecg12-measured-light");
  });

  test("SC-184 C3-L12-050 C3-L12-036 the Not Implemented notice over band line 1 after Config.", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await opened.device.advance(START_AFTER_MS);
    await opened.device.press("Softkey 6");
    await opened.device.press("Softkey 6");
    await opened.device.advance(ANALYSIS_ENDED_MS);
    await quietFrozen(opened, 2_000);
    await opened.device.press("Softkey 1");
    await expect(opened.device.messageLine().getByText("Not Implemented")).toBeVisible();
    await shoot(opened, "ecg12-measured-notice");
  });

  test("SC-180 C3-L12-049 C3-L12-050 Power off? over band line 1 with OK and Cancel in the preview", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startScene(opened);
    await openPreview(opened);
    await quietAfter(opened, 5_000);
    await opened.device.press("On/Off");
    await expect(opened.device.messageLine().getByText("Power off?")).toBeVisible();
    await shoot(opened, "ecg12-power-prompt");
  });

  test("SC-185 C3-L12-006 the refusal while the pacer is active", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA, { rateBpm: PACER_RATE_BPM });
    await opened.device.press("Monitor");
    await opened.device.advance(PACED_HR_SETTLE_MS);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await opened.device.press("Softkey 5");
    await expect(
      opened.device.messageLine().getByText("Pacer active - D-ECG not available"),
    ).toBeVisible();
    await shoot(opened, "ecg12-refused-pacer");
  });
});
