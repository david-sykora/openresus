import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";

/** Time the charge to 200 J takes (L15-MAN-012). */
const CHARGE_200_MS = 5_700;

/** Time the discharge dimming lasts until `Energy delivered` shows (L15-MAN-021). */
const DISCHARGE_MS = 300;

/** Length of the asystole between the shock and the armed outcome. */
const ISOELECTRIC_PAUSE_MS = 2_000;

/** A margin that lets a state change of the device settle, in page milliseconds. */
const SETTLE_MS = 100;

/** The label of sinus 80/min in the select of the control. */
const SINUS_OPTION = /^(Sinus rhythm 80\/min|Sinusový rytmus 80\/min)$/u;

test.describe("rhythm after the next shock", () => {
  test("SO-04 SO-08 arm sinus on the run screen, shock on the monitor: the rhythm changes once and the control resets", async ({
    page,
    session,
    serverControl,
  }) => {
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await session.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("vf") });

    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.openAdvanced();
    await patient.nextShockSelect().selectOption({ label: "Sinus rhythm 80/min" });
    await expect(patient.nextShockPreview()).toBeVisible();
    await expect(patient.nextShockCancel()).toBeVisible();
    await expect(patient.nextShockSelect().locator("option:checked")).toHaveText(SINUS_OPTION);
    await expect.poll(() => session.instructor.eventsOfType("setNextShockOutcome")).toHaveLength(1);
    expect(session.instructor.snapshot()?.rhythm.id).toBe("vf");

    await device.press("ENERGY SELECT down");
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Push SHOCK button!");
    await device.press("SHOCK");
    await device.advance(DISCHARGE_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Energy delivered");

    await expect.poll(() => session.instructor.eventsOfType("shockOutcomeApplied")).toHaveLength(1);
    const [shock] = session.instructor.eventsOfType("defibrillate");
    const [applied] = session.instructor.eventsOfType("shockOutcomeApplied");
    expect(applied?.payload).toMatchObject({
      shockSeq: shock?.seq,
      outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 },
      via: "preset",
    });
    // The rhythm changes, so the patient shows asystole first and the armed outcome 2 s later.
    expect(applied?.payload).toMatchObject({ isoelectricPauseMs: ISOELECTRIC_PAUSE_MS });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect.poll(() => session.instructor.snapshot()?.rhythm.id).toBe("asystole");
    await serverControl.advanceClock(ISOELECTRIC_PAUSE_MS);
    await expect.poll(() => session.instructor.snapshot()?.rhythm.id).toBe("sinus");
    expect(session.instructor.snapshot()?.rhythm.rateBpm).toBe(80);
    expect(session.instructor.snapshot()?.vitals.hr).toBe(80);

    // The control is back at "no change": the outcome was used up by the one shock.
    await expect(patient.nextShockPreview()).toBeHidden();
    await expect(patient.nextShockCancel()).toBeHidden();
    await expect(patient.nextShockSelect().locator("option:checked")).toHaveText(
      /^(No change|Beze změny)$/u,
    );
    expect(session.instructor.eventsOfType("shockOutcomeApplied")).toHaveLength(1);
    await devicePage.close();
  });

  test("SO-08 Cancel disarms: the next shock changes nothing", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await patient.openAdvanced();
    await patient.nextShockSelect().selectOption({ label: "Sinus rhythm 80/min" });
    await expect(patient.nextShockPreview()).toBeVisible();

    await patient.nextShockCancel().click();

    await expect(patient.nextShockPreview()).toBeHidden();
    await expect.poll(() => session.instructor.eventsOfType("setNextShockOutcome")).toHaveLength(2);
    const [, disarmed] = session.instructor.eventsOfType("setNextShockOutcome");
    expect(disarmed?.payload).toEqual({ outcome: null });
    await serverControl.advanceClock(PATIENT_TICK_MS);
    expect(session.instructor.eventsOfType("shockOutcomeApplied")).toHaveLength(0);
  });
});
