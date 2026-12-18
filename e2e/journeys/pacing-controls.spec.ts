import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PacingDialogPage } from "../pages/pacing-card.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { startPacer, startPacingScene, stopPacer } from "../support/pacing-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;

/** The current the tablet paces with at first: below the capture threshold of 70 mA. */
const BELOW_THRESHOLD_MA = 50;

/** The threshold the instructor sets: five steps of 5 mA down from 70 mA, below the current of the tablet. */
const LOWERED_THRESHOLD_STEPS = 5;

/** SpO2 of the paced vitals of the starting patient (the model's default). */
const PACED_SPO2 = "94";

/** One page-clock step while the tablet's value area is polled, in milliseconds. */
const VALUE_POLL_STEP_MS = 1_000;

/** Smallest side of a touch target in CSS pixels (`--target-min`, 44 px at the root font size of 16 px). */
const TARGET_MIN_PX = 44;

/** The names of the buttons among `buttons` that are smaller than a touch target. */
async function smallTargets(buttons: Locator): Promise<readonly string[]> {
  return buttons.evaluateAll((nodes, minimum) => {
    return nodes
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width < minimum || rect.height < minimum;
      })
      .map((node) => node.getAttribute("aria-label") ?? node.textContent);
  }, TARGET_MIN_PX);
}

/** Sends the dialog's edits and waits until the session logged them, then lets the server publish them. */
async function apply(
  page: Page,
  pacing: PacingDialogPage,
  session: TestSession,
  serverControl: ServerControl,
  expectedCount: number,
): Promise<void> {
  await pacing.apply().click();
  await expect
    .poll(() => session.instructor.eventsOfType("setPacingResponse"))
    .toHaveLength(expectedCount);
  await serverControl.advanceClock(PATIENT_TICK_MS);
  await expect(pacing.apply()).toBeDisabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
}

test.describe("pacing controls", () => {
  test("PS-01 PS-02 PS-03 PS-04 MX-32 MX-33 MX-34 a tablet paces, the chip and the dialog follow, the instructor changes the response", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await startPacingScene(device, session.instructor);
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();

    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    const pacing = new PacingDialogPage(page);

    // Nothing paces: the row of "Advanced" is one line of 44 px, there is no chip and no dialog, and
    // the document does not scroll (MX-32, MX-33).
    await patient.openAdvanced();
    await expect(patient.pacingRow()).toHaveAccessibleName(
      "Pacing · threshold 70 mA · mechanical capture yes",
    );
    await expect(pacing.chip()).toHaveCount(0);
    await expect(pacing.dialog()).toHaveCount(0);
    await patient.pacingRow().scrollIntoViewIfNeeded();
    const rowFit = await patient.pacingRow().evaluate((row) => ({
      height: row.getBoundingClientRect().height,
      documentScrolls:
        document.documentElement.scrollHeight > document.documentElement.clientHeight,
    }));
    expect(rowFit.height).toBeGreaterThanOrEqual(TARGET_MIN_PX);
    expect(rowFit.documentScrolls).toBe(false);

    // The response is preset before pacing, in the dialog: mechanical capture off.
    await patient.pacingRow().click();
    await expect(pacing.dialog()).toBeVisible();
    await pacing.mechanical().click();
    await apply(page, pacing, session, serverControl, 1);
    expect(session.instructor.eventsOfType("setPacingResponse")[0]?.payload).toEqual({
      mechanicalCapture: false,
    });
    await expect(pacing.mechanical()).toHaveAccessibleName(/Off$/u);
    await pacing.close().click();
    await expect(pacing.dialog()).toHaveCount(0);
    await expect(patient.pacingRow()).toHaveAccessibleName(
      "Pacing · threshold 70 mA · mechanical capture no",
    );

    // The tablet paces at 70/min and 50 mA, below the threshold: the chip shows, the dialog does not open by itself.
    await startPacer(device, session.instructor, serverControl, BELOW_THRESHOLD_MA);
    await expect(pacing.chip()).toHaveAccessibleName("Pacing · no capture, 70/min · 50 mA");
    await expect(pacing.dialog()).toHaveCount(0);
    await pacing.chip().click();
    await expect(pacing.dialog()).toBeVisible();
    await expect(pacing.readout("MonitorL15 · Demand · 70/min · 50 mA")).toBeVisible();
    await expect(pacing.captureLine()).toHaveText("No capture");

    // The threshold goes below the current: electrical capture.
    for (let step = 0; step < LOWERED_THRESHOLD_STEPS; step += 1) {
      await pacing.stepButton("Capture threshold", "Decrease").click();
    }
    await expect(pacing.stepValue("Capture threshold")).toHaveAccessibleName("Value 45");
    await apply(page, pacing, session, serverControl, 2);
    await expect(pacing.captureLine()).toHaveText("Captured electrically");
    await expect(pacing.chip()).toHaveAccessibleName("Pacing · captured, 70/min · 50 mA");

    // Mechanical capture on: the patient has a pulse and the tablet shows the paced SpO2.
    await pacing.mechanical().click();
    await apply(page, pacing, session, serverControl, 3);
    await expect(pacing.captureLine()).toHaveText("Captured mechanically");
    await expect(pacing.stepper("SpO2")).toBeVisible();
    await expect
      .poll(async () => {
        await device.advance(VALUE_POLL_STEP_MS);
        return device.area("spo2").textContent();
      })
      .toContain(PACED_SPO2);
    await pacing.close().click();

    // A tap on the chip over the frame opens the dialog there and does not close the frame (MX-34, MX-94).
    const panel = new ControlPanelPage(page);
    await panel.openDebriefing();
    await expect(pacing.dialog()).toHaveCount(0);
    await pacing.chip().click();
    await expect(pacing.dialog()).toBeVisible();
    await expect(panel.frame()).toBeVisible();
    await expect(pacing.captureLine()).toHaveText("Captured mechanically");

    // PACER off on the tablet: the chip goes, the open dialog stays until it is closed.
    await stopPacer(device, session.instructor, serverControl);
    await expect(pacing.chip()).toHaveCount(0);
    await expect(pacing.dialog()).toBeVisible();
    await pacing.close().click();
    await expect(pacing.dialog()).toHaveCount(0);

    // Sync on the tablet: the row of the device in the panel "Monitor" shows SYNC.
    await device.advance(300);
    await device.press("SYNC");
    await expect.poll(() => session.instructor.eventsOfType("syncChanged")).toHaveLength(1);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.controlledRow().getByText("SYNC", { exact: true })).toBeVisible();
    await expect(devices.controlledRow().getByText(/^PACER/u)).toHaveCount(0);
  });

  test("MX-33 MX-34 axe finds no violation with the row, the open dialog and the chip", async ({
    browser,
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await startPacingScene(device, session.instructor);

    // The page clock of a browser context is shared by its pages, and axe needs timers: the panel
    // gets a context of its own, whose clock runs.
    const panelContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
    try {
      const page = await panelContext.newPage();
      await page.setViewportSize(COMPACT);
      await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
      const patient = new PatientTabPage(page);
      await patient.showScreen();
      const pacing = new PacingDialogPage(page);
      await patient.openAdvanced();
      await expect(patient.pacingRow()).toBeVisible();
      await expectNoAxeViolations(page);
      expect(await smallTargets(patient.pacingRow())).toEqual([]);

      await patient.pacingRow().click();
      await expect(pacing.dialog()).toBeVisible();
      await expectNoAxeViolations(page);
      expect(await smallTargets(pacing.dialog().getByRole("button"))).toEqual([]);
      await pacing.close().click();

      await startPacer(device, session.instructor, serverControl, BELOW_THRESHOLD_MA);
      await expect(pacing.chip()).toBeVisible();
      await expectNoAxeViolations(page);
      expect(await smallTargets(pacing.chip())).toEqual([]);
    } finally {
      await panelContext.close();
    }
  });
});
