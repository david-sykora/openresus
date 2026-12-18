import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorB8Page } from "../pages/monitor-b8.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { startSession } from "../support/monitor-b8-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

test.beforeEach(() => {
  requireVisualContainer();
});

/** A session that allows every monitor model, with the instructor connected (the `session` fixture allows MonitorL15 only). */
async function startedSession(page: Page, serverControl: ServerControl): Promise<TestSession> {
  const started = await startSession(page, serverControl, false);
  return { ...started.created, instructor: started.instructor };
}

/** A MonitorB8 joins the session through its model link and is the only monitor of the session (MP-11). */
async function joinB8(page: Page, session: TestSession): Promise<void> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorB8Page(devicePage).open(session.sessionCode);
  await expect.poll(() => session.instructor.joinedDevices().length).toBe(1);
}

test("NT-02 NT-03 no-therapy-patient baselines: the run screen of a session with only a MonitorB8 joined has neither After the next shock nor the row Pacing in the open Advanced", async ({
  page,
  serverControl,
}) => {
  const session = await startedSession(page, serverControl);
  await joinB8(page, session);
  await session.instructor.command({ type: "startRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.vitalsCard()).toBeVisible();
  await expect(patient.rhythmCard()).toBeVisible();
  await expect(patient.rhythmsToggle()).toBeVisible();
  await patient.openAdvanced();
  await expect(patient.ischemiaSection()).toBeVisible();
  await expect(patient.nextShockSection()).toHaveCount(0);
  await expect(patient.pacingRow()).toHaveCount(0);
  // NT-04 MX-66: without defibrillation and pacing there is no pads card.
  await expect(patient.padsCard()).toHaveCount(0);
  await expect(patient.padsSwitch()).toHaveCount(0);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "no-therapy-patient", APP_SCREENSHOT_SIZES.compact);
  await expectAppScreenshot(page, "no-therapy-patient", APP_SCREENSHOT_SIZES.large);
});

test("NT-13 MP-05 SX-64 no-therapy-picker baseline: the list of a session with only a MonitorB8 connected, the locked group headed by the model with one reason line for the mixed reasons and the plain rows", async ({
  page,
  serverControl,
}) => {
  const session = await startedSession(page, serverControl);
  await joinB8(page, session);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await panel.openSetup(session.sessionId, session.instructorToken);
  const preparation = new PreparationPage(page);
  await expect(page.getByRole("heading", { level: 1, name: "Příprava tréninku" })).toBeVisible();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await preparation.openScenario();
  await expect(preparation.lockedGroup()).toContainText("Nelze s připojeným MonitorB8 · 9");
  await expect(preparation.lockedGroup()).toContainText(
    "Vyžadují defibrilaci, synchronizovanou kardioverzi, stimulaci nebo analýzu rytmu AED.",
  );
  await preparation.lockedGroup().click();
  await expect(preparation.lockedRow("ALS dospělý")).toBeVisible();
  await expect(preparation.lockedRow("ALS dospělý").getByRole("button")).toHaveCount(0);
  await preparation.lockedGroup().scrollIntoViewIfNeeded();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "no-therapy-picker", APP_SCREENSHOT_SIZES.compact);
});
