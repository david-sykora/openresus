import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import {
  advanceInSteps,
  advanceTogether,
  attachD3Ecg,
  openD3WithInstructor,
} from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";
import type { InstructorConnection } from "../support/instructor-connection.js";

/** The start-up: the splash lasts 2.0 s, the lamp test 2 x 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;

/** A time well away from the whole seconds of the clock and from the pulses of the pacer. */
const OFF_EDGE_MS = 400;

/** The sweeps are drawn in steps, as on a running device. */
const STEP_MS = 400;

/** The HR needs the learning of the ECG and a few beats to show (D3-ECG-051, D3-ECG-044). */
const HR_MS = 30_000;

/** The steps in which a journey waits for the HR: nothing is drawn in a capture. */
const HR_STEP_MS = 2000;

/** Time between two actions of the device in page milliseconds; the session logs a device action once for each session time. */
const PRESS_GAP_MS = 300;

/** Complete heart block with a ventricular rate of 32: slow enough that a demand pacer at 70 ppm paces between the beats. */
const SLOW_RHYTHM = "av-block-3";
const SLOW_BPM = 32;

/** Asystole: no beat of the patient, so with capture every complex on the screen is a paced one. */
const ASYSTOLE_RHYTHM = "asystole";

/** The capture threshold of the patient, below the 30 mA of the first start (D3-PAC-057). */
const THRESHOLD_MA = 20;

type ServerControl = Parameters<typeof advanceInSteps>[1];

/** The `pacingChanged` entries of the run record, oldest first. */
function pacingLog(
  instructor: InstructorConnection,
): ReturnType<InstructorConnection["eventsOfType"]> {
  return instructor.eventsOfType("pacingChanged");
}

/** Switches the device on into Pacer mode with the pads and the 3-wire cable on a patient in a slow rhythm; runs past the start-up. */
async function pacerWithPatient(
  device: MonitorD3Page,
  instructor: InstructorConnection,
  serverControl: ServerControl,
  captureThresholdMa?: number,
  rhythm: "slow" | "asystole" = "slow",
): Promise<void> {
  await attachD3Ecg(instructor);
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse(rhythm === "slow" ? SLOW_RHYTHM : ASYSTOLE_RHYTHM),
    ...(rhythm === "slow" ? { rateBpm: SLOW_BPM } : {}),
  });
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
  if (captureThresholdMa !== undefined) {
    await instructor.command({ type: "setPacingResponse", captureThresholdMa });
  }
  await device.turnTo("Pacer");
  await advanceInSteps(device, serverControl, BOOT_MS + OFF_EDGE_MS, STEP_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
}

test.describe("MonitorD3 pacing journeys", () => {
  test.setTimeout(120_000);

  test("D3-PAC-028 D3-PAC-053 D3-PAC-054 Start Pacing sends pacingChanged with on true, 70 ppm, 30 mA, demand and paused false, and Stop Pacing sends on false", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await pacerWithPatient(device, instructor, serverControl);
    await expect(device.part("window-text-pacerLabel").first()).toHaveText("Demand Mode");
    await expect(device.softLabel(1)).toHaveText("Start Pacing");
    expect(pacingLog(instructor)).toHaveLength(0);

    await device.pressKey("Soft key 1");
    await expect.poll(() => pacingLog(instructor)).toHaveLength(1);
    expect(pacingLog(instructor)[0]?.payload).toMatchObject({
      on: true,
      rateBpm: 70,
      currentMa: 30,
      mode: "demand",
      paused: false,
    });
    expect(pacingLog(instructor)[0]?.payload).not.toHaveProperty("pauseKind");
    await expect(device.part("window-text-pacerStatus")).toHaveText("Pacing");
    await expect(device.softLabel(1)).toHaveText("Stop Pacing");
    await expect(device.softLabel(2)).toHaveText("4:1");

    await advanceTogether(device, serverControl, PRESS_GAP_MS);
    await device.pressKey("Soft key 1");
    await expect.poll(() => pacingLog(instructor)).toHaveLength(2);
    expect(pacingLog(instructor)[1]?.payload).toMatchObject({ on: false, rateBpm: 70 });
    await expect(device.softLabel(1)).toHaveText("Start Pacing");
  });

  test("D3-PAC-042 D3-PAC-037 D3-PAC-057 with the capture threshold of the instructor below the output the device HR follows the paced rate", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await pacerWithPatient(device, instructor, serverControl, THRESHOLD_MA, "asystole");
    await expect(device.heartRateBars()).toHaveCount(3);

    await device.pressKey("Soft key 1");
    await expect.poll(() => pacingLog(instructor)).toHaveLength(1);
    await advanceInSteps(device, serverControl, HR_MS, HR_STEP_MS);
    await expect(device.heartRate()).toHaveText(/^(69|70|71)$/u);
  });

  test("D3-PAC-033 D3-PAC-053 D3-PAC-054 holding 4:1 sends paused true with quarterRate and the release sends paused false", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await pacerWithPatient(device, instructor, serverControl);
    await device.pressKey("Soft key 1");
    await expect.poll(() => pacingLog(instructor)).toHaveLength(1);

    await advanceTogether(device, serverControl, PRESS_GAP_MS);
    await device.holdKey("Soft key 2");
    await expect.poll(() => pacingLog(instructor)).toHaveLength(2);
    expect(pacingLog(instructor)[1]?.payload).toMatchObject({
      on: true,
      rateBpm: 70,
      paused: true,
      pauseKind: "quarterRate",
    });
    await expect(device.part("window-text-pacerStatus")).toHaveText("4:1 Pacing");
    await advanceTogether(device, serverControl, PRESS_GAP_MS);
    await device.releaseKey();
    await expect.poll(() => pacingLog(instructor)).toHaveLength(3);
    expect(pacingLog(instructor)[2]?.payload).toMatchObject({ on: true, paused: false });
    await expect(device.part("window-text-pacerStatus")).toHaveText("Pacing");
  });

  test("D3-PAC-055 D3-PAC-007 turning the mode knob to AED while pacing logs pacingChanged on false before analysisStarted", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await pacerWithPatient(device, instructor, serverControl);
    await device.pressKey("Soft key 1");
    await expect.poll(() => pacingLog(instructor)).toHaveLength(1);

    await advanceTogether(device, serverControl, PRESS_GAP_MS);
    await device.turnTo("AED");
    await advanceInSteps(device, serverControl, BOOT_MS, STEP_MS);
    await expect.poll(() => instructor.eventsOfType("analysisStarted")).toHaveLength(1);
    const order = instructor
      .events()
      .map((entry) => entry.type)
      .filter((type) => type === "pacingChanged" || type === "analysisStarted");
    expect(order).toEqual(["pacingChanged", "pacingChanged", "analysisStarted"]);
    expect(pacingLog(instructor)[1]?.payload).toMatchObject({ on: false });
  });
});
