import { RhythmIdSchema } from "@openresus/protocol";

import { test, expect } from "../fixtures/test.js";
import { advanceInSteps, advanceTogether, setD3TherapyCable } from "../support/monitor-d3-steps.js";
import { RELEARNED_CAPTURE_MS, STEP_MS, openMonitored } from "../support/monitor-d3-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { D3ProfilePatch } from "../support/monitor-d3-steps.js";
import type { MonitoredD3 } from "../support/monitor-d3-visual.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/**
 * Every scene runs on the clock of the turn of the mode knob and is captured at a time that is at
 * least 120 ms from the edges of what it shows: the runtime changes at the whole seconds of the
 * turn, the date and time 500 ms after them (built-in profile, the turn is at 12:00:00.5),
 * the heart of a beat is drawn for 200 ms, and the pace pulses stand at the start of pacing plus
 * whole escape intervals (857.1 ms at 70 ppm, 3428.6 ms with 4:1 held, 600 ms at 100 ppm).
 *
 * The stopped scenes use the sinus rhythm of 75 per minute and the time {@link RELEARNED_CAPTURE_MS}
 * (19.75 s), whose distance to the beats (a beat at 5.8 s + k x 0.8 s) and to the whole seconds the
 * scenes of the monitoring baselines have checked. The pacing scenes have no beat of their own
 * (asystole) except the scene with the R-wave markers, which starts pacing right after the beat at
 * 13.0 s, so that the demand pacer senses the beats at 13.0 s + 2k x 0.8 s and paces at 100 ppm
 * between them: its pulses stand at the sensed beat + 0.6 s and + 1.2 s (19.0 s and 20.0 s around the
 * capture at 19.75 s).
 */
const OPEN_MS = 2400;

/** The pacer starts with a press of `Start Pacing` at a time after the turn; the pacing scenes capture at a time after it. */
const START_MS = 4400;
const HOLD_MS = 5200;
const FOUR_TO_ONE_MS = 9800;
const HIGH_CONTRAST_MS = 8257;
const CAPTURED_MS = 28_750;
const UNCAPTURED_START_MS = 13_200;

/** The capture threshold of the patient in the scenes with capture, below the 30 mA of the pacer (D3-PAC-057). */
const THRESHOLD_MA = 20;

/** Time between two actions of the device in page milliseconds; the session logs a device action once for each session time. */
const PRESS_GAP_MS = 300;

test.beforeEach(requireVisualContainer);

/** A scene that runs on the clock of the turn: the device, the instructor and the time elapsed since the turn. */
interface Scene extends MonitoredD3 {
  elapsedMs: number;
}

/** What a scene changes before the turn of the knob. */
interface SceneOptions {
  readonly profile?: string | D3ProfilePatch;
  readonly pads?: boolean;
  /** The pads cable is unplugged. */
  readonly cableOff?: boolean;
  /** The ECG cable is taken off the patient. */
  readonly noEcg?: boolean;
  /** The patient has no beat of its own. */
  readonly asystole?: boolean;
  /** The capture threshold of the patient in mA. */
  readonly thresholdMa?: number;
  /** The patient has the sinus rhythm of 75 per minute (the default). */
}

/** Opens Pacer mode, as a scene at {@link OPEN_MS}: the main screen shows with the pacer stopped. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  options: SceneOptions = {},
): Promise<Scene> {
  const opened = await openMonitored(
    page,
    serverControl,
    options.profile ?? "als-training",
    "Pacer",
    OPEN_MS,
    { pads: options.pads ?? true },
    async (instructor): Promise<void> => {
      if (options.asystole === true) {
        await instructor.command({
          type: "setRhythm",
          rhythmId: RhythmIdSchema.parse("asystole"),
        });
      }
      if (options.noEcg === true) {
        await instructor.command({
          type: "setAttachment",
          attachment: "ecgLeads",
          value: { set: "none", off: [] },
        });
      }
      if (options.thresholdMa !== undefined) {
        await instructor.command({
          type: "setPacingResponse",
          captureThresholdMa: options.thresholdMa,
          mechanicalCapture: true,
        });
      }
      if (options.cableOff === true) {
        await setD3TherapyCable(instructor, false);
      }
    },
  );
  return { ...opened, elapsedMs: OPEN_MS };
}

/** Runs the scene to a time after the turn. */
async function runTo(scene: Scene, targetMs: number): Promise<void> {
  await advanceInSteps(scene.device, scene.serverControl, targetMs - scene.elapsedMs, STEP_MS);
  scene.elapsedMs = targetMs;
}

/** Presses `Start Pacing` at a time after the turn and lets the session log the start. */
async function startAt(scene: Scene, atMs: number): Promise<void> {
  await runTo(scene, atMs);
  await scene.device.pressKey("Soft key 1");
  await expect.poll(() => scene.instructor.eventsOfType("pacingChanged")).toHaveLength(1);
}

/** Takes the screenshot of a scene after the audio hint is gone. */
async function capture(page: Page, scene: Scene, name: string): Promise<void> {
  await scene.device.unlockAudio();
  await expectScreenshot(page, name, PREFIX);
}

test("D3-PAC-010 D3-PAC-027 monitor-d3-pacer-connect-cable baseline: Pacer mode, als-training, the pads cable unplugged: Connect Pads Cable, the rate and output in orange, the focus box on the rate, soft1 and soft2 blank", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { cableOff: true });
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveText("Connect Pads Cable");
  await expect(scene.device.softLabel(1)).toHaveText("");
  await capture(page, scene, "pacer-connect-cable");
});

test("D3-PAC-011 D3-PAC-027 monitor-d3-pacer-apply-pads baseline: the pads off the patient: Apply Pads and no Start Pacing", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { pads: false });
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveText("Apply Pads");
  await capture(page, scene, "pacer-apply-pads");
});

test("D3-PAC-012 D3-PAC-005 monitor-d3-pacer-apply-ecg baseline: Demand Mode without a valid cable ECG: Apply ECG Electrodes and the lead-off trace of lead II", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { noEcg: true });
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveText("Apply ECG Electrodes");
  await capture(page, scene, "pacer-apply-ecg");
});

test("D3-PAC-013 D3-PAC-026 monitor-d3-pacer-ready baseline: stopped with every start condition met: an empty status, Start Pacing and Alarm Reset, the R-wave markers over the beats", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveCount(0);
  await expect(scene.device.softLabel(1)).toHaveText("Start Pacing");
  await capture(page, scene, "pacer-ready");
});

test("D3-PAC-014 D3-PAC-038 D3-PAC-040 monitor-d3-pacer-pacing-uncaptured baseline: Demand Mode at 100 ppm over the sinus rhythm of 75 per minute without capture: Pacing, the white pace markers between the beats and the R-wave markers over the sensed beats", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { profile: { pacer: { rate: 100 } } });
  await startAt(scene, UNCAPTURED_START_MS);
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveText("Pacing");
  await capture(page, scene, "pacer-pacing-uncaptured");
});

test("D3-PAC-014 D3-PAC-037 D3-PAC-042 monitor-d3-pacer-pacing-captured baseline: Fixed Mode at 70 ppm in asystole with the capture threshold below the output: the wide paced complexes after the pace markers and the HR at the paced rate", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, {
    profile: { pacer: { defaultMode: "fixed" } },
    asystole: true,
    thresholdMa: THRESHOLD_MA,
  });
  await startAt(scene, START_MS);
  await runTo(scene, CAPTURED_MS);
  await expect(scene.device.part("window-text-pacerLabel").first()).toHaveText("Fixed Mode");
  await expect(scene.device.heartRate()).toHaveText(/^(69|70|71)$/u);
  await capture(page, scene, "pacer-pacing-captured");
});

test("D3-PAC-015 D3-PAC-033 monitor-d3-pacer-4to1 baseline: 4:1 held while pacing: 4:1 Pacing, the rate digits unchanged and the pace markers at the slowed rate (one 3.4 s interval after the last pulse of the full rate)", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { asystole: true });
  await startAt(scene, START_MS);
  await runTo(scene, HOLD_MS);
  await advanceTogether(scene.device, serverControl, PRESS_GAP_MS);
  scene.elapsedMs += PRESS_GAP_MS;
  await scene.device.holdKey("Soft key 2");
  await runTo(scene, FOUR_TO_ONE_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveText("4:1 Pacing");
  await expect(scene.device.part("window-text-pacerValue").first()).toHaveText("70");
  // The capture does not click: a click would release the held key.
  await expectScreenshot(page, "pacer-4to1", PREFIX);
  await scene.device.releaseKey();
});

test("D3-PAC-020 D3-PAC-019 monitor-d3-pacer-output-edit baseline: the focus on Pacer Output and the field in edit after two detents: 40 in the filled box, the status empty", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.turnKnob(1);
  await scene.device.pressKnob();
  await scene.device.turnKnob(2);
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.cursor()).toHaveAttribute("data-cursor", "pacerOutput");
  await expect(scene.device.cursor()).toHaveAttribute("data-editing", "true");
  await expect(scene.device.part("window-text-pacerValue").nth(1)).toHaveText("40");
  await capture(page, scene, "pacer-output-edit");
});

test("D3-PAC-023 D3-PAC-019 monitor-d3-pacer-mode-edit baseline: the mode field in edit shows Fixed Mode in the filled box while the window still says Demand Mode", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.turnKnob(-1);
  await scene.device.pressKnob();
  await scene.device.turnKnob(1);
  await runTo(scene, RELEARNED_CAPTURE_MS);
  await expect(scene.device.cursor()).toHaveAttribute("data-cursor", "pacerMode");
  await expect(scene.device.part("cursor-pacer-text")).toHaveText("Fixed Mode");
  await expect(scene.device.part("window-text-pacerLabel").first()).toHaveText("Demand Mode");
  await capture(page, scene, "pacer-mode-edit");
});

test("D3-PAC-016 D3-PAC-019 D3-PAC-038 monitor-d3-pacer-high-contrast baseline: high contrast while pacing: the window white, the texts and digits black, the focus box black with white digits, the pace markers black", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, {
    profile: { display: { highContrast: true } },
    asystole: true,
  });
  await startAt(scene, START_MS);
  await runTo(scene, HIGH_CONTRAST_MS);
  await expect(scene.device.part("window-text-pacerStatus")).toHaveText("Pacing");
  await capture(page, scene, "pacer-high-contrast");
});
