import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { PairedMonitorL15Page } from "../pages/paired-monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { attachTherapySensors, expectRowsInOrder } from "../support/journey-steps.js";

const COMPACT = { width: 1180, height: 820 } as const;

/** Time the HR and SpO2 values need to show after the rhythm is set and the sensors are attached (L15-SPO-001, L15-SCR-039). */
const VALUES_MS = 22_000;

/** The page clock steps while the test waits for the SYNC LED to go off at a sensed QRS, in ms, and the most steps it takes. */
const LED_POLL_STEP_MS = 20;
const LED_POLL_MAX_STEPS = 100;

/** Time the charge to 200 J takes (L15-MAN-012), with a margin. */
const CHARGE_200_MS = 5_800;

/** How long SHOCK is held: more than two QRS intervals of a tachycardia at 150/min (400 ms). */
const SHOCK_HELD_MS = 1_000;

/** Length of the asystole between the shock and the armed outcome. */
const ISOELECTRIC_PAUSE_MS = 2_000;

/** Time `Energy delivered` shows (L15-MAN-021). */
const ENERGY_DELIVERED_MS = 2_500;

test.describe("journey cardioversion", () => {
  test("L15-CTL-009 L15-SYN-001 L15-SYN-003 L15-SYN-006 L15-SYN-008 L15-SYN-009 DS-01 a synchronised shock at the tablet, a rhythm after the shock armed by the instructor, the run record shows it", async ({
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

    // The instructor sets the ventricular tachycardia with a pulse and arms sinus rhythm for the next shock.
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.applyFromAllRhythms(/^Ventricular tachycardia \(with pulse\)/u);
    await expect.poll(() => instructor.eventsOfType("setRhythm").length).toBe(1);
    await patient.openAdvanced();
    await patient.nextShockSelect().selectOption({ label: "Sinus rhythm 80/min" });
    await expect.poll(() => instructor.eventsOfType("setNextShockOutcome")).toHaveLength(1);
    await device.advance(VALUES_MS);
    expect(instructor.snapshot()?.rhythm.id).toBe("vt-pulse");
    expect(instructor.snapshot()?.flags.pulsePresent).toBe(true);

    // Sync on: the message, the lamp, and a sensed QRS blinks the lamp (the triangle is drawn from the same event).
    await device.press("SYNC");
    await expect(device.messageArea()).toContainText("Sync Mode");
    await expect(device.led("sync")).toHaveAttribute("data-lit", "true");
    await expect.poll(() => instructor.eventsOfType("syncChanged")).toHaveLength(1);
    let blinked = false;
    for (let step = 0; step < LED_POLL_MAX_STEPS && !blinked; step += 1) {
      await device.advance(LED_POLL_STEP_MS);
      blinked = (await device.led("sync").getAttribute("data-lit")) === "false";
    }
    expect(blinked).toBe(true);

    // Charge to 200 J.
    await device.press("ENERGY SELECT down");
    await expect(device.menuPanel()).toContainText("200 J");
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS);
    await expect(device.menuPanel()).toContainText("200J Available");
    await expect(device.menuPanel()).toContainText("Push SHOCK button!");
    await expect(device.messageArea()).toContainText("Sync Mode");

    // SHOCK held: the energy goes out with the next sensed QRS.
    await device.hold("SHOCK", SHOCK_HELD_MS);
    await expect(device.menuPanel()).toContainText("Energy delivered");
    await expect(device.shockCounter()).toHaveText("1");
    await expect(device.messageArea()).not.toContainText("Sync Mode");
    await expect(device.led("sync")).toHaveAttribute("data-lit", "false");
    await expect.poll(() => instructor.eventsOfType("defibrillate")).toHaveLength(1);
    expect(instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      energyJ: 200,
      synchronized: true,
      shockNumber: 1,
    });
    await expect.poll(() => instructor.eventsOfType("syncChanged")).toHaveLength(2);
    expect(instructor.eventsOfType("syncChanged").map((entry) => entry.payload.on)).toEqual([
      true,
      false,
    ]);

    // The patient shows 2 s of asystole, then the sinus rhythm that was armed.
    await expect.poll(() => instructor.eventsOfType("shockOutcomeApplied")).toHaveLength(1);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("asystole");
    await device.advance(ISOELECTRIC_PAUSE_MS);
    await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("sinus");
    expect(instructor.snapshot()?.vitals.hr).toBe(80);
    await device.advance(ENERGY_DELIVERED_MS);

    // The Debriefing chronology shows Sync on, the synchronised shock and the applied outcome.
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expectRowsInOrder(debriefing, [
      "Rhythm: Ventricular tachycardia (with pulse)",
      "After the next shock: Sinus rhythm 80/min",
      "Sync on",
      "Synchronised shock 1 · 200 J",
      "After shock 1: Sinus rhythm 80/min",
    ]);
    // Sync goes off at the discharge, in the same second as the applied outcome.
    await expect(debriefing.entry("Sync off")).toBeVisible();
  });
});
