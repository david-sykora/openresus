import { expect, test } from "../fixtures/test.js";
import {
  attachEcg,
  attachPads,
  forceShockDecision,
  openDevice,
} from "../support/monitor-c3-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { OpenedDevice } from "../support/monitor-c3-steps.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-c3";

/** Page time after the Analyse press at which the progress bar stands at four twelfths: 2 at t0 + 0.2 s, one more each second (C3-AED-019). */
const ANALYSING_FRAME_AFTER_MS = 3_000;

/** Page time after the Analyse press at which a forced shock is ready: charging from t0 + 5.2 s takes 5.3 s (C3-AED-036). */
const READY_AFTER_MS = 10_600;

/** Page time after the Analyse press at which a negative result has been shown for a moment: the decision comes at t0 + 8.6 s (C3-AED-035). */
const NO_SHOCK_AFTER_MS = 8_800;

/** The time the Shock key is held until the energy is delivered in AED mode (C3-AED-049). */
const SHOCK_HOLD_MS = 200;

test.beforeEach(requireVisualContainer);

/**
 * Switches the device on with the AED key, puts the ECG cable and the pads on the patient and
 * waits until the device shows the pads lead, so that the impedance is `OK` and curve field 1 reads
 * `DEauto` (C3-AED-015, C3-AED-004). The page clock is paused, so only after this the traces do not
 * depend on when the snapshots arrived (TE-03).
 */
async function startAed(opened: OpenedDevice): Promise<void> {
  await opened.device.bootInAed();
  await attachEcg(opened.instructor);
  await attachPads(opened.instructor);
  await expect(opened.device.screen().getByText("DEauto", { exact: true })).toBeVisible();
  await expect(opened.device.therapyPanel()).toBeVisible();
  await expect(opened.device.screen().getByText("AED", { exact: true })).toBeVisible();
}

test.describe("MonitorC3 AED mode at a frozen session time", () => {
  test("C3-AED-006 C3-AED-012 C3-AED-021 aed.pressAnalyse: Press Analyse, the AED variant of the panel without sync boxes, OK filled", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startAed(opened);
    await expect(opened.device.instructionLine().getByText("Press Analyse")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Press Analyse")).toBeVisible();
    await expectScreenshot(page, "aed-press-analyse", PREFIX);
  });

  test("C3-AED-019 C3-AED-033 C3-AED-034 aed.analysing: Do not touch patient and the progress bar in twelfths in place of the sync boxes", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startAed(opened);
    await opened.device.press("Analyse");
    await opened.device.advance(ANALYSING_FRAME_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Do not touch patient")).toBeVisible();
    await expect(opened.device.screen().getByTestId("analysis-progress")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Do not touch patient")).toBeVisible();
    await expectScreenshot(page, "aed-analysing", PREFIX);
  });

  test("C3-AED-045 C3-AED-046 C3-AED-085 aed.deliverShock after a forced shock decision: Deliver shock, the charge bar full", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startAed(opened);
    await forceShockDecision(opened.instructor);
    await opened.device.press("Analyse");
    await opened.device.advance(READY_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Deliver shock")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Deliver shock")).toBeVisible();
    await expect(opened.device.screen().getByTestId("charge-bar")).toHaveAttribute(
      "data-filled",
      "109",
    );
    await expectScreenshot(page, "aed-deliver-shock", PREFIX);
  });

  test("C3-AED-049 C3-AED-050 C3-AED-051 after the held Shock key: Shock performed - Perform CPR, the counter at 1, the CPR timer restarted and the pie with its radius line", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startAed(opened);
    await forceShockDecision(opened.instructor);
    await opened.device.press("Analyse");
    await opened.device.advance(READY_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Deliver shock")).toBeVisible();
    await opened.device.hold("Shock", SHOCK_HOLD_MS);
    await expect(
      opened.device.instructionLine().getByText("Shock performed - Perform CPR"),
    ).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(
      opened.device.instructionLine().getByText("Shock performed - Perform CPR"),
    ).toBeVisible();
    await expectScreenshot(page, "aed-shock-performed", PREFIX);
  });

  test("C3-AED-055 aed.noShock after a negative result: Shock not recommended, the CPR timer restarted", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startAed(opened);
    await opened.device.press("Analyse");
    await opened.device.advance(NO_SHOCK_AFTER_MS);
    await expect(opened.device.instructionLine().getByText("Shock not recommended")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expect(opened.device.instructionLine().getByText("Shock not recommended")).toBeVisible();
    await expectScreenshot(page, "aed-no-shock", PREFIX);
  });
});
