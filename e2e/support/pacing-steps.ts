import { RhythmIdSchema } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { PATIENT_TICK_MS } from "./instructor-connection.js";

import type { MonitorL15Page } from "../pages/monitor-l15.page.js";
import type { InstructorConnection } from "./instructor-connection.js";
import type { ServerControl } from "./server-control.js";

/** Complete heart block with a ventricular rate of 32: slow enough that a demand pacer at 70 PPM paces most beats (L15-PAC-014). */
const PACING_RHYTHM = "av-block-3";
const PACING_INTRINSIC_BPM = 32;

/** Time the HR and SpO2 values need to show after the rhythm is set and the sensors are attached (L15-SPO-001, L15-SCR-039). */
const PACING_VALUES_MS = 22_000;

/** Time between two key presses in page milliseconds; the session logs a device action once for each session time. */
const PRESS_GAP_MS = 300;

/** One RATE press from the default 60 PPM gives 70 PPM, one CURRENT press 10 mA (L15-PAC-002). */
const CURRENT_STEP_MA = 10;

/** The rate of the pacer after {@link startPacer}. */
export const PACING_RATE_PPM = 70;

/** Time the server gets to publish the status of the device after a key press, in polls. */
const PACING_LOG_TIMEOUT_MS = 10_000;

/**
 * Boots the device and gives the session the pacing patient: complete heart block 32, pads, ECG
 * cable and SpO2 probe on, the values shown. The run is started by the caller.
 */
export async function startPacingScene(
  device: MonitorL15Page,
  instructor: InstructorConnection,
): Promise<void> {
  await device.boot();
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse(PACING_RHYTHM),
    rateBpm: PACING_INTRINSIC_BPM,
  });
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
  await instructor.command({ type: "setAttachment", attachment: "spo2Probe", value: true });
  await device.advance(PACING_VALUES_MS);
}

/**
 * Presses PACER, sets 70 PPM and `currentMa`, closes the dialog and lets the session publish the
 * pacer: it waits until the session logged the current, then lets the server run one patient tick.
 */
export async function startPacer(
  device: MonitorL15Page,
  instructor: InstructorConnection,
  serverControl: ServerControl,
  currentMa: number,
): Promise<void> {
  await device.press("PACER");
  await expect(device.pacingPanel()).toBeVisible();
  await device.advance(PRESS_GAP_MS);
  await device.press("RATE up");
  await device.advance(PRESS_GAP_MS);
  await device.press("CURRENT up");
  for (let step = 0; step < currentMa / CURRENT_STEP_MA; step += 1) {
    await device.advance(PRESS_GAP_MS);
    await device.press("CURRENT up");
  }
  await device.advance(PRESS_GAP_MS);
  await device.press("HOME SCREEN");
  await expect
    .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload.currentMa, {
      timeout: PACING_LOG_TIMEOUT_MS,
    })
    .toBe(currentMa);
  await serverControl.advanceClock(PATIENT_TICK_MS);
}

/** Presses PACER again, which turns the pacer off, and lets the server publish the status. */
export async function stopPacer(
  device: MonitorL15Page,
  instructor: InstructorConnection,
  serverControl: ServerControl,
): Promise<void> {
  const before = instructor.eventsOfType("pacingChanged").length;
  await device.advance(PRESS_GAP_MS);
  await device.press("PACER");
  await expect
    .poll(() => instructor.eventsOfType("pacingChanged").length, { timeout: PACING_LOG_TIMEOUT_MS })
    .toBeGreaterThan(before);
  await serverControl.advanceClock(PATIENT_TICK_MS);
}

/**
 * With the pacer on and its dialog closed, raises the current to `targetMa`: the first CURRENT press
 * only opens the dialog, each following press adds 10 mA (L15-PAC-027, OQ-152). Closes the dialog and
 * lets the session publish the new current: it waits until the session logged it, then lets the
 * server run one patient tick.
 */
export async function raiseCurrent(
  device: MonitorL15Page,
  instructor: InstructorConnection,
  serverControl: ServerControl,
  targetMa: number,
): Promise<void> {
  const before = instructor.eventsOfType("pacingChanged").at(-1)?.payload.currentMa ?? 0;
  await device.advance(PRESS_GAP_MS);
  await device.press("CURRENT up");
  for (let step = 0; step < (targetMa - before) / CURRENT_STEP_MA; step += 1) {
    await device.advance(PRESS_GAP_MS);
    await device.press("CURRENT up");
  }
  await device.advance(PRESS_GAP_MS);
  await device.press("HOME SCREEN");
  await expect
    .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload.currentMa, {
      timeout: PACING_LOG_TIMEOUT_MS,
    })
    .toBe(targetMa);
  await serverControl.advanceClock(PATIENT_TICK_MS);
}
