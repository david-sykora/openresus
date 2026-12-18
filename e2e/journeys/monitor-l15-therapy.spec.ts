import { expect, test } from "../fixtures/test.js";
import { DevInstructorPage } from "../pages/dev-instructor.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { DeviceSocketTap } from "../support/device-socket-tap.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { InstructorSteps } from "../support/instructor-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { BrowserContext, Page } from "@playwright/test";

/** The setup profile whose device starts in AED mode with a confirmation before the Manual mode (L15-SET-200). */
const AED_PROFILE_ID = "aed-training";

/** Time the charge to 150 J takes: between the anchors 100 J (2.9 s) and 200 J (5.7 s) of L15-MAN-012. */
const CHARGE_150_MS = 4_300;

/** Time the charge to 200 J takes (L15-MAN-012). */
const CHARGE_200_MS = 5_700;

/** Time the discharge dimming lasts until `Energy delivered` shows (L15-MAN-021). */
const DISCHARGE_MS = 300;

/** Time `Energy delivered` shows (L15-MAN-021, L15-AED-018). */
const ENERGY_DELIVERED_MS = 2_500;

/** Time from the first ANALYZE press to `Analyzing now--Stand clear` and to the decision (L15-AED-013). */
const ANALYZING_SHOWN_MS = 200;
const ANALYSIS_MS = 5_400;

/** Time `Charge complete` shows until `Stand clear!` (L15-AED-024). */
const CHARGE_COMPLETE_MS = 1_000;

/** Time `Start CPR` shows alone, without the timer (L15-AED-020). */
const START_CPR_ALONE_MS = 400;

/** Time `No shock advised` shows until `Start CPR` (L15-AED-021). */
const NO_SHOCK_ADVISED_MS = 2_300;

/** Time from a disarm until `Disarming...` shows in the message area (L15-MAN-020). */
const DISARMING_SHOWN_MS = 400;

/** A margin that lets a state change of the device settle, in page milliseconds. */
const SETTLE_MS = 100;

/** The factory CPR time of both intervals (120 s) and a margin for the end of a compression cycle (L15-AED-023), in milliseconds. */
const CPR_WAIT_MS = 130_000;

/**
 * Longest wait the page clock gets to reconnect the socket: the reconnect delay of the client is
 * 1 s with a random spread of 50 %, so 2 s covers the longest one.
 */
const RECONNECT_MS = 2_000;

/** A shockable rhythm of the catalogue (L15-AED-040). */
const SHOCKABLE_RHYTHM = "vf";

interface Journey {
  readonly device: MonitorL15Page;
  readonly panel: DevInstructorPage;
  readonly instructor: InstructorSteps;
}

/** Opens the device page and the developer instructor page of the session; the device is booted. */
async function startJourney(
  page: Page,
  context: BrowserContext,
  session: TestSession,
  serverControl: ServerControl,
  profileId?: string,
): Promise<Journey> {
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode, profileId);
  await device.boot();
  const panel = new DevInstructorPage(await context.newPage());
  await panel.open(session.sessionId, session.instructorToken);
  return {
    device,
    panel,
    instructor: new InstructorSteps(panel, session.instructor, serverControl),
  };
}

test.describe("MonitorL15 therapy journeys through the session server", () => {
  test("L15-MAN-003 L15-MAN-004 L15-MAN-010 L15-MAN-014 L15-MAN-020 L15-MAN-021 L15-MAN-023 Manual mode: charge to 150 J, shock, shock logged, second charge disarmed", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    const { device, instructor } = await startJourney(page, context, session, serverControl);
    await instructor.attachPads();
    await instructor.setRhythm(SHOCKABLE_RHYTHM);
    await expect(device.energyBolt()).toBeVisible();

    // The first ENERGY SELECT press opens the dialog at 200 J; two more steps give 150 J.
    await device.press("ENERGY SELECT down");
    await expect(device.menuPanel()).toContainText("200 J");
    await device.press("ENERGY SELECT down");
    await device.press("ENERGY SELECT down");
    await expect(device.menuPanel()).toContainText("150 J");

    await device.press("CHARGE");
    await expect(device.menuPanel()).toContainText("Charging to 150J");
    await device.advance(CHARGE_150_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("150J Available");
    await expect(device.menuPanel()).toContainText("Push SHOCK button!");

    await device.press("SHOCK");
    await device.advance(DISCHARGE_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Energy delivered");
    await expect(device.shockCounter()).toHaveText("1");

    // The session event log, as the instructor sees it: one shock, 150 J, number 1.
    await expect.poll(() => session.instructor.eventsOfType("defibrillate")).toHaveLength(1);
    const [shock] = session.instructor.eventsOfType("defibrillate");
    expect(shock?.source).toBe("device");
    expect(shock?.payload).toMatchObject({ energyJ: 150, synchronized: false, shockNumber: 1 });

    // A second charge is disarmed with the speed dial: no second shock, and the message shows.
    await device.advance(ENERGY_DELIVERED_MS);
    await expect(device.menuPanel()).toBeHidden();
    await device.press("CHARGE");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Charging to 150J");
    await device.pressDial();
    await expect(device.menuPanel()).toBeHidden();
    await device.advance(DISARMING_SHOWN_MS + SETTLE_MS);
    await expect(device.messageArea()).toContainText("Disarming...");
    expect(session.instructor.eventsOfType("defibrillate")).toHaveLength(1);
  });

  test("L15-AED-010 L15-AED-012 L15-AED-013 L15-AED-016 L15-AED-017 L15-AED-018 L15-AED-020 L15-AED-021 L15-AED-022 L15-AED-024 L15-AED-045 L15-CPR-006 AED mode: connect electrodes, analysis, shock, CPR, then an overridden no shock", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    const { device, instructor } = await startJourney(
      page,
      context,
      session,
      serverControl,
      AED_PROFILE_ID,
    );
    await expect(device.menuPanel()).toContainText("AED Mode");
    await expect(device.menuPanel()).toContainText("Connect electrodes");

    await instructor.setRhythm(SHOCKABLE_RHYTHM);
    await instructor.attachPads();
    await expect(device.menuPanel()).toContainText("Push ANALYZE");

    await device.press("ANALYZE");
    await device.advance(ANALYZING_SHOWN_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Analyzing now--Stand clear");
    await device.advance(ANALYSIS_MS);
    await expect(device.menuPanel()).toContainText("SHOCK ADVISED!");
    await device.advance(CHARGE_200_MS);
    await expect(device.menuPanel()).toContainText("200J Available");
    await device.advance(CHARGE_COMPLETE_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Push SHOCK button!");

    await device.press("SHOCK");
    await device.advance(DISCHARGE_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Energy delivered");
    await device.advance(ENERGY_DELIVERED_MS);
    await expect(device.menuPanel()).toContainText("Start CPR");
    await device.advance(START_CPR_ALONE_MS);
    await expect(device.menuPanel()).toContainText(/\d:\d\d/u);
    await expect(device.messageArea()).toContainText("CPR: Adult - No Airway 30:2");

    // The instructor makes the next analysis decide no shock although the rhythm is shockable.
    await instructor.setNextDecision("noShock");
    // The server clock moves with the page clock, or the next time sync would pull session time back.
    await serverControl.advanceClock(CPR_WAIT_MS);
    await device.jump(CPR_WAIT_MS);
    await expect(device.menuPanel()).toContainText("Push ANALYZE");
    await device.press("ANALYZE");
    await device.advance(ANALYSIS_MS + ANALYZING_SHOWN_MS);
    await expect(device.menuPanel()).toContainText("No shock advised");
    await device.advance(NO_SHOCK_ADVISED_MS);

    // The override is in the log, and the log has both decisions, the second against the rhythm.
    expect(session.instructor.eventsOfType("setNextAnalysisOverride")).toHaveLength(1);
    const decisions = session.instructor.eventsOfType("analysisDecided");
    expect(decisions.map((entry) => entry.payload.decision)).toEqual(["shock", "noShock"]);
  });

  test("L15-MAN-017 L15-MAN-018 Cable fault in Manual mode: Connect cable and Cannot Charge, then gone with the cable", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    const { device, panel, instructor } = await startJourney(page, context, session, serverControl);
    await instructor.attachPads();
    await expect(device.energyBolt()).toBeVisible();
    await expect(panel.deviceOption("connected")).toHaveCount(1);

    await instructor.setCable(false);
    // The device has taken the fault when the energy tile is gone (L15-MAN-018).
    await expect(device.energyBolt()).toBeHidden();
    await device.press("CHARGE");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Connect cable");
    await expect(device.messageArea()).toContainText("Cannot Charge");
    await expect(device.energyBolt()).toBeHidden();

    await instructor.setCable(true);
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toBeHidden();
    await expect(device.messageArea()).not.toContainText("Cannot Charge");
    await expect(device.energyBolt()).toBeVisible();
  });

  test("L15-MAN-021 Reconnect right after a shock: the shock is sent again and logged once", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    const tap = await DeviceSocketTap.install(page);
    const { device, panel, instructor } = await startJourney(page, context, session, serverControl);
    await instructor.attachPads();
    await instructor.setRhythm(SHOCKABLE_RHYTHM);
    await expect(device.energyBolt()).toBeVisible();
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS + SETTLE_MS);
    await expect(device.menuPanel()).toContainText("200J Available");
    // The device talks over the WebSocket by now, so the tap sees every answer of the server.
    expect(tap.isUpgraded()).toBe(true);

    // The server applies the shock, but its answer never reaches the device; then the connection is lost.
    tap.swallowAnswers();
    await device.press("SHOCK");
    await expect.poll(() => session.instructor.eventsOfType("defibrillate")).toHaveLength(1);
    expect(tap.timesSent("defibrillate")).toBe(1);
    await tap.closeSocket();
    await expect(panel.deviceOption("disconnected")).toHaveCount(1);

    // The device joins again and, not knowing whether the shock arrived, sends it again.
    await device.advance(RECONNECT_MS);
    await expect(panel.deviceOption("connected")).toHaveCount(1);
    await expect.poll(() => tap.timesSent("defibrillate")).toBe(2);

    // The server knows the shock and does not log it a second time, however long we look.
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("Energy delivered");
    expect(session.instructor.eventsOfType("defibrillate")).toHaveLength(1);
  });

  test("L15-CPR-004 L15-CPR-009 L15-CPR-011 L15-CPR-013 Metronome in Manual mode: CPR opens the menu, Adult - Airway changes it, Stop Metronome ends it", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    const { device } = await startJourney(page, context, session, serverControl);

    await device.press("CPR");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("CPR Metronome");
    await expect(device.messageArea()).toContainText("CPR: Adult - No Airway 30:2");

    // The speed dial moves the highlight to `Adult - Airway`; a press selects it and closes the menu.
    await device.turnDial(1);
    await device.pressDial();
    await expect(device.menuPanel()).toBeHidden();
    await expect(device.messageArea()).toContainText("CPR: Adult - Airway 10:1");

    // CPR opens the menu again with the running setting; `Stop Metronome` is the next entry.
    await device.press("CPR");
    await device.advance(SETTLE_MS);
    await expect(device.menuPanel()).toContainText("CPR Metronome");
    await device.turnDial(1);
    await device.pressDial();
    await expect(device.menuPanel()).toBeHidden();
    await expect(device.messageArea()).not.toContainText("CPR:");

    await expect
      .poll(() => session.instructor.eventsOfType("cprMetronome").map((entry) => entry.payload))
      .toMatchObject([{ on: true, ratio: "30:2" }, { on: true, ratio: "10:1" }, { on: false }]);
  });
});
