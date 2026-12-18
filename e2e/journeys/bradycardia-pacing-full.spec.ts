import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { PacingDialogPage } from "../pages/pacing-card.page.js";
import { PairedMonitorL15Page } from "../pages/paired-monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { attachTherapySensors, expectRowsInOrder } from "../support/journey-steps.js";
import { raiseCurrent, startPacer } from "../support/pacing-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;

/** Complete heart block with a ventricular rate of 32: slow enough for a demand pacer at 70 PPM (L15-PAC-014). */
const INTRINSIC_BPM = 32;

/** Time the HR and SpO2 values need to show after the rhythm is set and the sensors are attached (L15-SPO-001, L15-SCR-039). */
const VALUES_MS = 22_000;

/** The capture threshold the instructor sets: five steps of 5 mA down from the default 70 mA. */
const THRESHOLD_MA = 45;
const THRESHOLD_STEPS = 5;

/** The currents of the tablet: below the threshold, then past it. */
const BELOW_THRESHOLD_MA = 30;
const PAST_THRESHOLD_MA = 50;

/** SpO2 while the patient is paced with mechanical capture: two steps of 1 up from the default 94. */
const PACED_SPO2 = "96";
const PACED_SPO2_STEPS = 2;

/** One page-clock step while the value area of the tablet is polled, in milliseconds. */
const VALUE_POLL_STEP_MS = 1_000;

/** Time PAUSE is held, and the time between the end of the pacing change and the pause (more than the 10 s after which the pacing counts as set, L15-PAC-025). */
const PAUSE_HELD_MS = 2_000;
const PACING_SET_MS = 12_000;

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

test.describe("journey bradycardia pacing", () => {
  test("OQ-359 L15-PAC-010 L15-PAC-016 L15-PAC-017 L15-PAC-018 L15-PAC-020 L15-SCR-032 PS-01 PS-02 PS-03 MX-32 MX-33 MX-34 NX-03 a third-degree AV block is paced from the tablet, the dialog follows capture, PAUSE and removed pads are rows of the run record", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    const { instructor } = session;
    await instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new PairedMonitorL15Page(devicePage, serverControl);
    await device.open(session.sessionCode);
    await device.boot();
    await attachTherapySensors(instructor);

    // The instructor sets the block in Patient and the pacing response in the Pacing dialog.
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.applyFromAllRhythms(/^Third-degree AV block/u);
    await expect.poll(() => instructor.eventsOfType("setRhythm")).toHaveLength(1);
    // The dialog of all rhythms has no rate field: the intrinsic rate is a vitals change.
    await instructor.command({ type: "setVitals", vitals: { hr: INTRINSIC_BPM }, transitionMs: 0 });
    await device.advance(VALUES_MS);
    expect(instructor.snapshot()?.rhythm.id).toBe("av-block-3");
    expect(instructor.snapshot()?.vitals.hr).toBe(INTRINSIC_BPM);
    await expect(device.area("spo2")).toContainText("98");
    await expect(device.area("hr")).toContainText(String(INTRINSIC_BPM));

    const pacing = new PacingDialogPage(page);
    // The row of "Advanced" says the response; a tap opens the Pacing dialog (MX-32, MX-33).
    await patient.openAdvanced();
    await expect(patient.pacingRow()).toHaveAccessibleName(
      "Pacing · threshold 70 mA · mechanical capture yes",
    );
    await patient.pacingRow().click();
    await expect(pacing.dialog()).toBeVisible();
    for (let step = 0; step < THRESHOLD_STEPS; step += 1) {
      await pacing.stepButton("Capture threshold", "Decrease").click();
    }
    for (let step = 0; step < PACED_SPO2_STEPS; step += 1) {
      await pacing.stepButton("SpO2", "Increase").click();
    }
    // Mechanical capture off for now: the capture the dialog shows first is the electrical one.
    await pacing.mechanical().click();
    await apply(page, pacing, session, serverControl, 1);
    expect(instructor.eventsOfType("setPacingResponse")[0]?.payload).toEqual({
      captureThresholdMa: THRESHOLD_MA,
      mechanicalCapture: false,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: Number(PACED_SPO2) },
    });

    // PACER on, RATE to 70, CURRENT up: below the threshold nothing is captured.
    await startPacer(device, instructor, serverControl, BELOW_THRESHOLD_MA);
    await expect(pacing.readout("MonitorL15 · Demand · 70/min · 30 mA")).toBeVisible();
    await expect(pacing.captureLine()).toHaveText("No capture");
    await expect(pacing.chip()).toHaveAccessibleName("Pacing · no capture, 70/min · 30 mA");

    // Past the threshold: electrical capture.
    await raiseCurrent(device, instructor, serverControl, PAST_THRESHOLD_MA);
    await expect(pacing.captureLine()).toHaveText("Captured electrically");
    await expect(pacing.chip()).toHaveAccessibleName("Pacing · captured, 70/min · 50 mA");

    // The HR number gives way to dashes while the pacer delivers pulses (the next HR update draws them).
    await expect
      .poll(async () => {
        await device.advance(VALUE_POLL_STEP_MS);
        return device.area("hr").textContent();
      })
      .not.toContain(String(INTRINSIC_BPM));

    // Mechanical capture on: the dialog says so and the tablet shows the paced SpO2.
    await pacing.mechanical().click();
    await apply(page, pacing, session, serverControl, 2);
    expect(instructor.eventsOfType("setPacingResponse")[1]?.payload).toEqual({
      mechanicalCapture: true,
    });
    await expect(pacing.captureLine()).toHaveText("Captured mechanically");
    await expect
      .poll(async () => {
        await device.advance(VALUE_POLL_STEP_MS);
        return device.area("spo2").textContent();
      })
      .toContain(PACED_SPO2);
    await device.advance(PACING_SET_MS);

    // PAUSE held: the pacer line and the dialog say paused, the capture is lost; released, it comes back.
    await device.holdDown("PAUSE");
    await device.advance(PAUSE_HELD_MS);
    await expect(device.messageArea()).toContainText("Paused 70 PPM");
    await expect(pacing.readout("Paused")).toBeVisible();
    await expect(pacing.chip()).toHaveAccessibleName("Pacing · paused, 70/min · 50 mA");
    await expect(pacing.captureLine()).toHaveText("No capture");
    await device.release();
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload.paused)
      .toBe(false);
    await device.advance(PATIENT_TICK_MS);
    await expect(device.messageArea()).not.toContainText("Paused");
    await expect(pacing.captureLine()).toHaveText("Captured mechanically");
    const paused = instructor.eventsOfType("pacingChanged").filter((entry) => entry.payload.paused);
    expect(paused).toHaveLength(1);

    // Pads removed: the current is reset and the tablet says that pacing stopped.
    await instructor.command({ type: "setAttachment", attachment: "pads", value: false });
    await device.advance(PAUSE_HELD_MS);
    await expect(device.messageArea()).toContainText("Pacing Stopped");
    await expect(device.menuPanel()).toContainText("Connect electrodes");
    await expect
      .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload.currentMa)
      .toBe(0);
    await expect(pacing.captureLine()).toHaveText("No capture");

    // The Debriefing chronology holds the pacing and capture rows in this order.
    await pacing.close().click();
    await expect(pacing.dialog()).toBeHidden();
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expectRowsInOrder(debriefing, [
      "Rhythm: Third-degree AV block",
      "Pacing response: threshold 45 mA, mechanical capture no",
      "Pacing started · Demand · 70/min · 10 mA",
      "Electrical capture",
      "Pacing response: mechanical capture yes",
      "Mechanical capture",
      "Pacing set · Demand · 70/min · 50 mA",
      "Pacing paused · Demand · 70/min · 50 mA",
      "Capture lost",
      "Pacing changed · Demand · 70/min · 50 mA",
      "Mechanical capture",
      "Removed: Therapy electrodes",
      "Pacing changed · Demand · 70/min · 0 mA",
    ]);
  });
});
