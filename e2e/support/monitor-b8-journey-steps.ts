import { RhythmIdSchema } from "@openresus/protocol";

import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "./instructor-connection.js";
import { moveBy } from "./monitor-b8-alarm-steps.js";
import { advanceTogether } from "./monitor-b8-steps.js";

import type { MonitorB8Page } from "../pages/monitor-b8.page.js";
import type { MonitoredScreenSetup } from "./monitor-b8-visual.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/**
 * Moves both clocks in steps of `stepMs` until `done` holds, and returns the time moved. A journey
 * uses it for a state that the device reaches after a time the specification gives only as a rule
 * (the HR a few beats after a change of the rhythm), never as a wait for a fixed time (TE-03).
 *
 * @param setup - The device, the instructor and the clock control.
 * @param done - The state to wait for, read from the screen.
 * @param stepMs - How far each step moves the clocks.
 * @param limitMs - The most time to move; a state that does not come within it is an error.
 * @returns The time moved, a multiple of `stepMs`.
 * @throws Error when the state did not come within `limitMs`.
 */
export async function advanceUntil(
  setup: MonitoredScreenSetup,
  done: () => Promise<boolean>,
  stepMs: number,
  limitMs: number,
): Promise<number> {
  let moved = 0;
  while (moved <= limitMs) {
    if (await done()) {
      return moved;
    }
    await moveBy(setup, stepMs);
    moved += stepMs;
  }
  throw new Error(`The state did not come within ${String(limitMs)} ms of page time`);
}

/** The heart rate of the tachycardia of the alarm journeys: above the limit 100 of `alarm-training` (B8-SET-042). */
const TACHYCARDIA_RATE_BPM = 120;

/** The patient's rhythm becomes sinus tachycardia at 120 per minute: `Tachy` follows once the HR shows it (B8-ALM-020). */
export async function startTachycardia(setup: MonitoredScreenSetup): Promise<void> {
  await setup.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus-tachycardia"),
    rateBpm: TACHYCARDIA_RATE_BPM,
  });
}

/**
 * The patient gets the 5-lead ECG cable, the oximeter probe, the sampling line and the temperature
 * probe through the sensor switches of the run screen, as a trainer does; after
 * each switch the server and the device page move by one patient tick, so that the server has
 * published the change.
 *
 * @param page - The control panel page, with the run screen open.
 * @param device - The device page of the monitor.
 * @param serverControl - The clock control of the session server.
 */
export async function attachFromDevicesTab(
  page: Page,
  device: MonitorB8Page,
  serverControl: ServerControl,
): Promise<void> {
  const desk = new PatientTabPage(page);
  await desk.connectEcg(/5 leads|5 svodů/u);
  await advanceTogether(device, serverControl, PATIENT_TICK_MS);
  for (const probe of [
    desk.sensor("spo2"),
    desk.sensor("capnography"),
    desk.sensor("temperature"),
  ]) {
    await probe.click();
    await advanceTogether(device, serverControl, PATIENT_TICK_MS);
  }
}
