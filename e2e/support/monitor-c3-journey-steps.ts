import type { CreateSessionResponse } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { InstructorConnection } from "./instructor-connection.js";

import type { OpenedDevice } from "./monitor-c3-steps.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** Viewport of the control panel in the journeys: the compact layout. */
export const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/** A session that allows both monitor models, with the instructor connected. */
export interface StartedSession {
  readonly created: CreateSessionResponse;
  readonly instructor: InstructorConnection;
}

/**
 * Creates a session that allows both monitor models and connects the instructor; with `run` the
 * run is started too, so that the trainer can open the panel "Monitor". The
 * connection ends with `page`.
 */
export async function startSession(
  page: Page,
  serverControl: ServerControl,
  run = true,
): Promise<StartedSession> {
  const created = await serverControl.createSession(["monitor-l15", "monitor-c3"]);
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

/** The control panel of the session at 1180 x 820, with the panel "Monitor" open. */
export async function openDevicesTab(page: Page, started: StartedSession): Promise<DeviceTabPage> {
  await page.setViewportSize(PANEL_VIEWPORT);
  await new ControlPanelPage(page).open(started.created.sessionId, started.created.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  return devices;
}

/** The control panel of the session at 1180 x 820 with the panel "Monitor" open over the run screen (MX-74). */
export async function openMonitorPanel(
  page: Page,
  started: StartedSession,
): Promise<DeviceTabPage> {
  await page.setViewportSize(PANEL_VIEWPORT);
  await new ControlPanelPage(page).open(started.created.sessionId, started.created.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  return devices;
}

/** The control panel of the session at 1180 x 820, on the run screen with the mixing desk (MX-61). */
export async function openDesk(page: Page, started: StartedSession): Promise<PatientTabPage> {
  await page.setViewportSize(PANEL_VIEWPORT);
  await new ControlPanelPage(page).open(started.created.sessionId, started.created.instructorToken);
  const desk = new PatientTabPage(page);
  await desk.showScreen();
  return desk;
}

/** A MonitorC3 joins the session on a page of its own, and the server lists its instance. */
export async function joinC3(page: Page, started: StartedSession): Promise<OpenedDevice> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorC3Page(devicePage);
  await device.open(started.created.sessionCode);
  await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
  return { device, instructor: started.instructor };
}
