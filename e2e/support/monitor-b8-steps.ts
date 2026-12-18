import type { CreateSessionResponse } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorB8Page } from "../pages/monitor-b8.page.js";
import { InstructorConnection, PATIENT_TICK_MS } from "./instructor-connection.js";

import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** The five monitor models a session of these tests allows. */
export const ALL_MONITOR_MODELS = [
  "monitor-l15",
  "monitor-c3",
  "monitor-b8",
  "monitor-d3",
  "monitor-g1",
] as const;

/** A session that allows every monitor model, with the instructor connected. */
export interface StartedSession {
  readonly created: CreateSessionResponse;
  readonly instructor: InstructorConnection;
}

/**
 * Creates a session that allows every monitor model and connects the instructor; with `run` the run
 * is started too, so that the trainer can open the panel "Monitor". The
 * connection ends with `page`.
 */
export async function startSession(
  page: Page,
  serverControl: ServerControl,
  run: boolean,
): Promise<StartedSession> {
  const created = await serverControl.createSession(ALL_MONITOR_MODELS);
  const instructor = await InstructorConnection.join(created, serverControl);
  test.info().annotations.push({ type: "session", description: created.sessionCode });
  page.once("close", () => {
    instructor.close();
  });
  if (run) {
    await instructor.command({ type: "startRun" });
  }
  return { created, instructor };
}

/** A MonitorB8 joins the session on a page of its own, and the server lists its instance; `profileId` is the built-in profile it starts with. */
export async function joinB8(
  page: Page,
  started: StartedSession,
  profileId?: string,
): Promise<MonitorB8Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorB8Page(devicePage);
  await device.open(started.created.sessionCode, profileId);
  await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
  return device;
}

/** A session whose only device is a MonitorB8 and a device page that joined it, for the screenshot tests. */
export async function openDevice(
  page: Page,
  serverControl: ServerControl,
  profileId?: string,
): Promise<MonitorB8Page> {
  const started = await startSession(page, serverControl, false);
  // The removed model command moved the patient clock by one tick before the device joined; the baselines were taken with that tick.
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const device = new MonitorB8Page(page);
  await device.open(started.created.sessionCode, profileId);
  return device;
}

/**
 * Moves the server clock and the page clock of the device by the same time, in one step each. The
 * web app measures the session clock again once a minute (`SYNC_INTERVAL_MS`); with both clocks
 * moving the measurement finds no offset and the session time of the device stays right.
 */
export async function advanceTogether(
  device: MonitorB8Page,
  serverControl: ServerControl,
  ms: number,
): Promise<void> {
  await serverControl.advanceClock(ms);
  await device.advance(ms);
}

/** A device page of a session whose only device is a MonitorB8, with the connection of the instructor that the test reads the run record from. */
export interface OpenedDevice {
  readonly device: MonitorB8Page;
  readonly instructor: InstructorConnection;
}

/**
 * Like {@link openDevice}, and the instructor connection is returned too, so that a test can read
 * the entries of the run record (`powerChanged`).
 */
export async function openDeviceWithInstructor(
  page: Page,
  serverControl: ServerControl,
  profileId?: string,
): Promise<OpenedDevice> {
  const started = await startSession(page, serverControl, true);
  // The removed model command moved the patient clock by one tick before the device joined; the baselines were taken with that tick.
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const device = new MonitorB8Page(page);
  await device.open(started.created.sessionCode, profileId);
  return { device, instructor: started.instructor };
}

/**
 * The instructor sets the mains condition of the device that joined: the device is switched off
 * by the mains loss or comes back with mains (B8-PWR-040).
 */
export async function setMains(instructor: InstructorConnection, on: boolean): Promise<void> {
  await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();
  const deviceInstanceId = instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device has not joined the session");
  }
  await instructor.command({ type: "setAuxPower", deviceInstanceId, on });
}
