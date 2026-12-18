import { z } from "zod";

import {
  CustomSetupProfileSummarySchema,
  RhythmIdSchema,
  SetupProfileDetailResponseSchema,
} from "@openresus/protocol";
import type { SetupProfileId } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { VALUES_SETTLE_MS, startMonitoring } from "../support/monitoring-setup.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The setup profile with channel 2 = SpO2 pleth and channel 3 = CO2 (L15-SET-201, OQ-276). */
const ALL_WAVEFORMS_PROFILE = "als-training";

/** Time after ON at which the splash screen shows, in page milliseconds (L15-PWR-001). */
const SPLASH_AT_MS = 3_000;

/** Time the `Lead` and `Size` menus need to open after the button press (L15-ECG-002). */
const MENU_OPEN_MS = 110;

/** Time the 200 J charge takes, in page milliseconds (L15-MAN-012), and a point inside the next on phase of the triangle (L15-MAN-014). */
const CHARGE_200_MS = 5_700;
const TRIANGLE_ON_AFTER_MS = 100;

/** Heart rate of the sinus rhythm of the Sync mode baseline: one QRS every 600 ms. */
const SYNC_RATE_BPM = 100;

/** Time the HR and SpO2 values need to show after the rhythm is set and the sensors are attached (L15-SPO-001, L15-SCR-039). */
const SYNC_VALUES_MS = 22_000;

/** Time Sync stays on before the baseline, so that a few QRS complexes carry a sense triangle. */
const SYNC_SENSING_MS = 4_000;

/** The page clock steps while the test waits for the SYNC LED to go off at a sensed QRS, in ms. */
const LED_POLL_STEP_MS = 20;

/** Time after the LED went off at which the baseline is taken: the LED came back at 100 ms and the next QRS is 600 ms after the first (150 ms or more from both edges). */
const SYNC_FREEZE_AFTER_BLINK_MS = 350;

/** The most steps of the page clock the test takes while it waits for a QRS (a QRS comes every 600 ms). */
const LED_POLL_MAX_STEPS = 100;

/** Detents of the speed dial from no outline to the outline on an area (L15-SCR-050): channel 1 is the first. */
const CHANNEL2_DETENTS = 2;
const HR_AREA_DETENTS = 4;
const SPO2_AREA_DETENTS = 5;
const NIBP_AREA_DETENTS = 9;

/** Steps of the QRS volume bar set before the baseline of the HR menu (L15-ECG-008). */
const QRS_VOLUME_STEPS = 4;

/** The rows the NIBP menu is turned through to `Interval` and the entries down to `5 min` (L15-NBP-005). */
const NIBP_INTERVAL_ROW_DETENTS = 1;
const NIBP_INTERVAL_5_MIN_DETENTS = 5;

/**
 * Time after the interval was set, so that the screen has ticked (every 50 ms) once with the new
 * interval. The countdown reads `05:00` for the first second whatever the offset of the session
 * clock does in between (the server clock of the end-to-end setup stands still, so the clock of the
 * device stands still too, L15-SCR-085).
 */
const NIBP_COUNTDOWN_AFTER_MS = 100;

/** Complete heart block with a ventricular rate of 32: slow enough that a demand pacer at 70 PPM delivers most of its pulses (L15-PAC-014). */
const PACING_RHYTHM = "av-block-3";
const PACING_INTRINSIC_BPM = 32;

/** Time the HR and SpO2 values need to show after the rhythm is set and the sensors are attached (L15-SPO-001, L15-SCR-039). */
const PACING_VALUES_MS = 22_000;

/** The rate of the pacer of the line baselines and the currents above and below the capture threshold of 70 mA (L15-PAC-016). */
const PACING_RATE_PPM = 70;
const CAPTURING_CURRENT_MA = 70;
const MISSING_CURRENT_MA = 50;

/**
 * Time between two key presses in page milliseconds (L15-PAC-027). The
 * session logs a device action once for each session time, so presses at the same time would count once.
 */
const PRESS_GAP_MS = 300;

/** Steps of RATE up from the default 60 PPM, and the step of one CURRENT press (L15-PAC-002). */
const RATE_STEPS_TO_70 = 1;
const CURRENT_STEP_MA = 10;

/** Time the pacer runs after its values are set, so that the sweep of channel 1 shows paced complexes only (a sweep takes 5.5 s). */
const PACING_RUN_MS = 7_000;

/** Time after a pace pulse at which the line baselines are taken: the PACER LED was dark for 80 ms and the next pulse is 857 ms after the first (320 ms or more from both edges). */
const PACING_FREEZE_AFTER_PULSE_MS = 400;

/** Time after a QRS lit the heart symbol at which the dialog baselines are taken: the symbol went dark 150 ms after it and the next QRS is 1875 ms after the first. */
const DIALOG_FREEZE_AFTER_QRS_MS = 600;

/** The most steps of the page clock the test takes while it waits for a pulse or a QRS (a pulse comes every 857 ms, a QRS every 1875 ms). */
const PACING_POLL_MAX_STEPS = 150;

/** Systolic and diastolic pressure of the NIBP baselines, and the MAP the device works out from them (L15-SCR-036). */
const NIBP_SYSTOLIC_MMHG = 128;
const NIBP_DIASTOLIC_MMHG = 82;
const NIBP_MAP_MMHG = 97;

/** Time after the cuff is attached until the module self-test (3 s) and the self-test message (3 s) are over (L15-PWR-008, L15-PWR-011). */
const NIBP_SETTLE_MS = 4_000;

/**
 * Time after the key press at which the measuring baseline is taken: inside the deflation, which
 * starts 8 s after the start and lasts at least 27 s (OQ-331), and 125 ms after a step of the cuff
 * number, which changes every 250 ms from the start, so the frame is 125 ms from both edges.
 */
const NIBP_MEASURING_AT_MS = 20_125;

/** The longest measurement is 45 s (L15-NBP-002); the result baseline is taken after it, with nothing on the screen that moves. */
const NIBP_RESULT_AT_MS = 45_125;

test.beforeEach(requireVisualContainer);

/**
 * Steps the page clock until the SYNC LED goes off, which is the instant a QRS is sensed
 * (L15-SYN-003). The steps are fixed, so the instant is the same in every run.
 */
async function advanceToSensedQrs(device: MonitorL15Page): Promise<void> {
  for (let step = 0; step < LED_POLL_MAX_STEPS; step += 1) {
    await device.advance(LED_POLL_STEP_MS);
    if ((await device.led("sync").getAttribute("data-lit")) === "false") {
      return;
    }
  }
  throw new Error("The SYNC LED did not go off: no QRS was sensed.");
}

/**
 * Steps the page clock until the heart symbol lights, which is the instant after a QRS was detected
 * (L15-SCR-010). The steps are fixed, so the instant is the same in every run.
 */
async function advanceToDetectedQrs(device: MonitorL15Page): Promise<void> {
  for (let step = 0; step < PACING_POLL_MAX_STEPS; step += 1) {
    await device.advance(LED_POLL_STEP_MS);
    if ((await device.heart().count()) > 0) {
      return;
    }
  }
  throw new Error("The heart symbol did not light: no QRS was detected.");
}

/**
 * Steps the page clock until the PACER LED goes dark, which is the instant a pace pulse is delivered
 * (L15-PAC-013).
 */
async function advanceToPacePulse(device: MonitorL15Page): Promise<void> {
  for (let step = 0; step < PACING_POLL_MAX_STEPS; step += 1) {
    await device.advance(LED_POLL_STEP_MS);
    if ((await device.led("pacer").getAttribute("data-lit")) === "false") {
      return;
    }
  }
  throw new Error("The PACER LED did not go dark: no pulse was delivered.");
}

/** Connects an ECG cable with no electrode off to the patient (L15-ECG-012). */
async function attachCable(session: TestSession, set: "limb5" | "twelveLead"): Promise<void> {
  await session.instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set, off: [] },
  });
}

/** A booted device with the pacing patient: complete heart block 32, pads, ECG cable and probe on, the values shown. */
async function startPacingScene(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode);
  await device.boot();
  await session.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse(PACING_RHYTHM),
    rateBpm: PACING_INTRINSIC_BPM,
  });
  await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
  await session.instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
  await session.instructor.command({ type: "setAttachment", attachment: "spo2Probe", value: true });
  await device.advance(PACING_VALUES_MS);
  return device;
}

/** Presses CURRENT up once to switch the dialog to `Current` and then until the current is `currentMa`. */
async function raiseCurrentTo(device: MonitorL15Page, currentMa: number): Promise<void> {
  await device.press("CURRENT up");
  for (let step = 0; step < currentMa / CURRENT_STEP_MA; step += 1) {
    await device.advance(PRESS_GAP_MS);
    await device.press("CURRENT up");
  }
}

/**
 * Waits until the session logged the last `pacingChanged` of the device and lets the server run
 * one patient tick, so that the capture the patient has for these values reached the device.
 */
async function waitForCapture(
  session: TestSession,
  serverControl: ServerControl,
  currentMa: number,
): Promise<void> {
  await expect
    .poll(() => session.instructor.eventsOfType("pacingChanged").at(-1)?.payload.currentMa)
    .toBe(currentMa);
  await serverControl.advanceClock(PATIENT_TICK_MS);
}

/**
 * Starts the pacer at 70 PPM with a current, closes the dialog to the pacer line, lets the server
 * answer with the capture and lets the pacer run until channel 1 shows only pulses of this pacing.
 * The page stops 400 ms after a pulse.
 */
async function pacingFrozenAfterPulse(
  device: MonitorL15Page,
  session: TestSession,
  serverControl: ServerControl,
  currentMa: number,
): Promise<void> {
  await device.press("PACER");
  await expect(device.pacingPanel()).toBeVisible();
  for (let step = 0; step < RATE_STEPS_TO_70; step += 1) {
    await device.advance(PRESS_GAP_MS);
    await device.press("RATE up");
  }
  await device.advance(PRESS_GAP_MS);
  await raiseCurrentTo(device, currentMa);
  await device.advance(PRESS_GAP_MS);
  await device.press("HOME SCREEN");
  await waitForCapture(session, serverControl, currentMa);
  await device.advance(PACING_RUN_MS);
  await advanceToPacePulse(device);
  await device.advance(PACING_FREEZE_AFTER_PULSE_MS);
  await expect(device.led("pacer")).toHaveAttribute("data-lit", "true");
}

/**
 * A booted device with the cuff on the patient and a fixed blood pressure. No ECG cable and no
 * probe are attached, so nothing on the screen moves with the rhythm (no heart symbol, no trace).
 * The client id is pinned, so the seeded duration of the measurement is the same in every run.
 */
async function startNibpScene(page: Page, session: TestSession): Promise<MonitorL15Page> {
  await pinDeviceClient(page);
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode);
  await device.boot();
  await session.instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  await session.instructor.command({
    type: "setVitals",
    vitals: { systolic: NIBP_SYSTOLIC_MMHG, diastolic: NIBP_DIASTOLIC_MMHG },
    transitionMs: 0,
  });
  await device.advance(NIBP_SETTLE_MS);
  return device;
}

/** The part of the setup profile of MonitorL15 that the transmission baselines change (L15-REP-023, L15-REP-025). */
const TransmissionProfileSchema = z.looseObject({ transmission: z.looseObject({}) });

/**
 * Saves a custom setup profile of MonitorL15: the factory profile with the sites and the wireless
 * switch given, and returns its id. The server and the instructor token of the
 * session do the work, as the control panel would; the test then makes it the default of the model, so the device
 * joins with it.
 */
async function customTransmissionProfile(
  page: Page,
  session: TestSession,
  transmission: Readonly<Record<string, unknown>>,
): Promise<SetupProfileId> {
  await page.goto("/");
  const base = `/api/sessions/${session.sessionId}/setup-profiles`;
  const headers = {
    authorization: `Bearer ${session.instructorToken}`,
    "content-type": "application/json",
  };
  const factory = SetupProfileDetailResponseSchema.parse(
    await page.evaluate(
      async ({ url, requestHeaders }): Promise<unknown> =>
        (await fetch(`${url}/factory?deviceId=monitor-l15`, { headers: requestHeaders })).json(),
      { url: base, requestHeaders: headers },
    ),
  );
  const parsed = TransmissionProfileSchema.parse(factory.profile);
  const body = {
    deviceId: "monitor-l15",
    name: "Přenos",
    baseProfileId: "factory",
    profile: { ...parsed, transmission: { ...parsed.transmission, ...transmission } },
  };
  const created = CustomSetupProfileSummarySchema.parse(
    await page.evaluate(
      async ({ url, requestHeaders, data }): Promise<unknown> =>
        (
          await fetch(url, { method: "POST", headers: requestHeaders, body: JSON.stringify(data) })
        ).json(),
      { url: base, requestHeaders: headers, data: body },
    ),
  );
  return created.id;
}

/** Page time after a phase edge or a progress redraw at which the transmission shots are taken: 500 ms is far from the next edge (the phases and the progress change every 1 s or more, L15-REP-021). */
const PHASE_SHOT_OFFSET_MS = 500;

/** Detents of the speed dial from `Send` to `Report` and to `Site` in the Transmit menu (SC-160). */
const TRANSMIT_REPORT_ROW_DETENTS = 1;
const TRANSMIT_SITE_ROW_DETENTS = 2;

/** Opens the Transmit menu on a booted device with the sites of the training profile. */
async function openTransmitMenu(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const device = new MonitorL15Page(page);
  await device.open(session.sessionCode, ALL_WAVEFORMS_PROFILE);
  await device.boot();
  await device.press("TRANSMIT");
  await expect(device.menuPanel()).toContainText("Transmit");
  return device;
}

/** Chooses `Event Summary` as the report (a 12-lead needs an acquired 12-lead) and sends: the first phase runs. */
async function sendEventSummary(device: MonitorL15Page): Promise<void> {
  await device.turnDial(TRANSMIT_REPORT_ROW_DETENTS);
  await device.pressDial();
  await device.turnDial(1);
  await device.pressDial();
  await device.turnDial(-TRANSMIT_REPORT_ROW_DETENTS);
  await device.pressDial();
}

test.describe("MonitorL15 screens at a frozen session time", () => {
  test("DM-15 L15-SCR-006 home screen in full colour with all three waveforms", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode, ALL_WAVEFORMS_PROFILE);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await expect(device.channelCanvases()).toHaveCount(3);
    await expectScreenshot(page, "home-full-colour");
  });

  test("L15-SCR-006 home screen in high contrast with all three waveforms", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode, ALL_WAVEFORMS_PROFILE);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await device.press("Display mode");
    await expect(device.channelCanvases()).toHaveCount(3);
    await expectScreenshot(page, "home-high-contrast");
  });

  test("L15-SCR-131 splash screen", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.unlockAudio();
    await device.press("ON");
    await device.advance(SPLASH_AT_MS);
    await expect(device.screenFrame("splash")).toBeVisible();
    await expectScreenshot(page, "splash");
  });

  test("L15-ECG-008 L15-SCR-124 HR menu with the QRS volume bar in edit", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    // The first detent outlines channel 1; the HR area is three places on (L15-SCR-050).
    await device.turnDial(HR_AREA_DETENTS);
    await device.pressDial();
    await expect(device.menuPanel()).toContainText("QRS Volume");
    await device.pressDial();
    await device.turnDial(QRS_VOLUME_STEPS);
    await expect(device.valueBar()).toBeVisible();
    await expectScreenshot(page, "menu-hr");
  });

  test("L15-SPO-006 SpO2 menu opens on Parameter", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.turnDial(SPO2_AREA_DETENTS);
    await device.pressDial();
    await expect(device.menuPanel()).toContainText("SpO2_COHb_MetHb");
    await expect(device.menuPanel()).toContainText("Averaging Time8 Seconds");
    await expectScreenshot(page, "menu-spo2");
  });

  test("L15-NBP-005 NIBP menu with the Interval drop-down open", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.turnDial(NIBP_AREA_DETENTS);
    await device.pressDial();
    await device.turnDial(NIBP_INTERVAL_ROW_DETENTS);
    await device.pressDial();
    await device.turnDial(NIBP_INTERVAL_5_MIN_DETENTS);
    await expect(device.dropDown()).toContainText("5 min");
    await expectScreenshot(page, "menu-nibp");
  });

  test("L15-TRD-006 L15-ECG-009 channel dialog of channel 2 with the Waveform drop-down open", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.turnDial(CHANNEL2_DETENTS);
    await device.pressDial();
    await expect(device.menuPanel()).toContainText("Channel 2");
    await device.pressDial();
    await device.turnDial(1);
    await expect(device.dropDown()).toContainText("Cascading ECG");
    await expectScreenshot(page, "channel-dialog-dropdown");
  });

  test("L15-ECG-012 Lead menu", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.press("LEAD");
    await device.advance(MENU_OPEN_MS);
    await expect(device.listMenu()).toBeVisible();
    await expectScreenshot(page, "lead-menu");
  });

  test("L15-ECG-012 Lead menu with the 12-lead cable", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await attachCable(session, "twelveLead");
    await expect(device.messageArea()).not.toContainText("Connect ECG Leads");
    await device.press("LEAD");
    await device.advance(MENU_OPEN_MS);
    await expect(device.listMenu()).toBeVisible();
    await expect(device.listMenu().getByText("V6")).toBeVisible();
    await expectScreenshot(page, "lead-menu-twelve-lead");
  });

  test("L15-ECG-012 Lead menu with the 5-wire cable", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await attachCable(session, "limb5");
    await expect(device.messageArea()).not.toContainText("Connect ECG Leads");
    await device.press("LEAD");
    await device.advance(MENU_OPEN_MS);
    await expect(device.listMenu()).toBeVisible();
    await expect(device.listMenu().getByText("V1")).toBeVisible();
    await expectScreenshot(page, "lead-menu-five-wire");
  });

  test("L15-ECG-003 Size menu", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.press("SIZE");
    await expect(device.listMenu()).toBeVisible();
    await expectScreenshot(page, "size-menu");
  });

  test("L15-OPT-008 SC-174 Not Implemented panel opened from EVENT", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.press("EVENT");
    await expect(device.menuPanel()).toContainText("Not Implemented");
    await expectScreenshot(page, "not-implemented");
  });

  test("L15-MAN-014 charged panel", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await session.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await expect(device.energyBolt()).toBeVisible();
    await device.press("CHARGE");
    await device.advance(CHARGE_200_MS + TRIANGLE_ON_AFTER_MS);
    await expect(device.screen().getByTestId("shock-symbol-box")).toBeVisible();
    await expectScreenshot(page, "charged-panel");
  });

  test("L15-SYN-003 L15-SYN-001 sync mode with sense triangles on channel 1 and Sync Mode", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("sinus"),
      rateBpm: SYNC_RATE_BPM,
    });
    await session.instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb5", off: [] },
    });
    await session.instructor.command({
      type: "setAttachment",
      attachment: "spo2Probe",
      value: true,
    });
    await device.advance(SYNC_VALUES_MS);
    await device.press("SYNC");
    await expect(device.messageArea()).toContainText("Sync Mode");
    await device.advance(SYNC_SENSING_MS);
    await advanceToSensedQrs(device);
    await device.advance(SYNC_FREEZE_AFTER_BLINK_MS);
    await expect(device.led("sync")).toHaveAttribute("data-lit", "true");
    await expectScreenshot(page, "sync-mode");
  });

  test("L15-SCR-129 L15-PAC-026 L15-PAC-010 SC-050 pacing dialog on Rate", async ({
    page,
    session,
  }) => {
    const device = await startPacingScene(page, session);
    await device.press("PACER");
    await expect(device.pacingPanel()).toContainText("Demand60 PPM0 mARate60 PPM");
    await advanceToDetectedQrs(device);
    await device.advance(DIALOG_FREEZE_AFTER_QRS_MS);
    await expect(device.heart()).toHaveCount(0);
    await expectScreenshot(page, "pacing-dialog-rate");
  });

  test("L15-SCR-129 L15-PAC-026 L15-PAC-027 SC-051 pacing dialog on Current", async ({
    page,
    session,
  }) => {
    const device = await startPacingScene(page, session);
    await device.press("PACER");
    await device.press("CURRENT up");
    await expect(device.pacingPanel()).toContainText("Demand60 PPM0 mACurrent0 mA");
    await advanceToDetectedQrs(device);
    await device.advance(DIALOG_FREEZE_AFTER_QRS_MS);
    await expect(device.heart()).toHaveCount(0);
    await expectScreenshot(page, "pacing-dialog-current");
  });

  test("L15-PAC-013 L15-PAC-016 L15-PAC-028 pacer line with capture: pace markers on the paced complexes", async ({
    page,
    session,
    serverControl,
  }) => {
    const device = await startPacingScene(page, session);
    await pacingFrozenAfterPulse(device, session, serverControl, CAPTURING_CURRENT_MA);
    await expect(device.messageArea()).toContainText("Demand70 PPM70 mA");
    expect(session.instructor.snapshot()?.flags.pacingCaptured).toBe(true);
    expect(PACING_RATE_PPM).toBe(70);
    await expectScreenshot(page, "pacer-line-capture");
  });

  test("L15-PAC-013 L15-PAC-029 pacer line without capture: pace markers over the intrinsic rhythm with sense bars", async ({
    page,
    session,
    serverControl,
  }) => {
    const device = await startPacingScene(page, session);
    await pacingFrozenAfterPulse(device, session, serverControl, MISSING_CURRENT_MA);
    await expect(device.messageArea()).toContainText("Demand70 PPM50 mA");
    expect(session.instructor.snapshot()?.flags.pacingCaptured).toBe(false);
    await expectScreenshot(page, "pacer-line-no-capture");
  });

  test("L15-NBP-002 L15-NBP-003 SC-119 NIBP area while measuring: the live cuff number mid-deflation", async ({
    page,
    session,
  }) => {
    const device = await startNibpScene(page, session);
    await device.press("NIBP");
    await expect(device.led("nibp")).toHaveAttribute("data-lit", "true");
    await device.advance(NIBP_MEASURING_AT_MS);
    await expect(device.led("nibp")).toHaveAttribute("data-lit", "true");
    await expect(device.area("nibp")).toHaveText(/^NIBPmmHg\d{2,3}$/u);
    await expectScreenshot(page, "nibp-measuring");
  });

  test("L15-NBP-002 L15-NBP-008 SC-118 NIBP area with the result: systolic, diastolic and MAP", async ({
    page,
    session,
  }) => {
    const device = await startNibpScene(page, session);
    await device.press("NIBP");
    await device.advance(NIBP_RESULT_AT_MS);
    await expect(device.led("nibp")).toHaveAttribute("data-lit", "false");
    await expect(device.area("nibp")).toHaveText(
      `NIBPmmHg${String(NIBP_SYSTOLIC_MMHG)}${String(NIBP_DIASTOLIC_MMHG)}${String(NIBP_MAP_MMHG)}`,
    );
    await expect
      .poll(() => session.instructor.eventsOfType("nibpMeasured").at(-1)?.payload)
      .toMatchObject({
        systolic: NIBP_SYSTOLIC_MMHG,
        diastolic: NIBP_DIASTOLIC_MMHG,
        mean: NIBP_MAP_MMHG,
      });
    await expectScreenshot(page, "nibp-result");
  });

  test("L15-NBP-005 L15-SCR-085 SC-121 NIBP area with the result and the countdown of an interval set in the menu", async ({
    page,
    session,
  }) => {
    const device = await startNibpScene(page, session);
    await device.press("NIBP");
    await device.advance(NIBP_RESULT_AT_MS);
    await expect(device.led("nibp")).toHaveAttribute("data-lit", "false");
    await device.turnDial(NIBP_AREA_DETENTS);
    await device.pressDial();
    await device.turnDial(NIBP_INTERVAL_ROW_DETENTS);
    await device.pressDial();
    await device.turnDial(NIBP_INTERVAL_5_MIN_DETENTS);
    await device.pressDial();
    await device.press("HOME SCREEN");
    await device.advance(NIBP_COUNTDOWN_AFTER_MS);
    await expect(device.menuPanel()).toHaveCount(0);
    await expect(device.area("nibp")).toContainText("05:00");
    await expectScreenshot(page, "nibp-result-interval");
  });

  test("L15-REP-020 L15-REP-021 SC-160 Transmit menu with Send greyed: no 12-lead yet", async ({
    page,
    session,
  }) => {
    await openTransmitMenu(page, session);
    await expectScreenshot(page, "transmit-menu");
  });

  test("L15-REP-020 SC-161 Transmit menu with the Report drop-down open", async ({
    page,
    session,
  }) => {
    const device = await openTransmitMenu(page, session);
    await device.turnDial(TRANSMIT_REPORT_ROW_DETENTS);
    await device.pressDial();
    await expect(device.dropDown()).toContainText("Event Summary");
    await expectScreenshot(page, "transmit-menu-report");
  });

  test("L15-REP-020 SC-162 Transmit menu with the Site drop-down open", async ({
    page,
    session,
  }) => {
    const device = await openTransmitMenu(page, session);
    await device.turnDial(TRANSMIT_SITE_ROW_DETENTS);
    await device.pressDial();
    await expect(device.dropDown()).toContainText("Dispatch");
    await expectScreenshot(page, "transmit-menu-site");
  });

  test("L15-REP-021 SC-298 Attempting to Transmit", async ({ page, session }) => {
    const device = await openTransmitMenu(page, session);
    await sendEventSummary(device);
    await device.advance(PHASE_SHOT_OFFSET_MS);
    await expect(device.messageArea()).toContainText("Attempting to Transmit");
    await expectScreenshot(page, "transmit-attempting");
  });

  test("L15-REP-021 SC-299 Connecting to Cardiac centre", async ({ page, session }) => {
    const device = await openTransmitMenu(page, session);
    await sendEventSummary(device);
    await device.advance(PHASE_SHOT_OFFSET_MS + 2_000);
    await expect(device.messageArea()).toContainText("Connecting to Cardiac centre");
    await expectScreenshot(page, "transmit-connecting");
  });

  test("L15-REP-021 SC-301 SC-310 Transmitting to Cardiac centre with 40% Transmitted on the two status rows", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode, ALL_WAVEFORMS_PROFILE);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await device.press("TRANSMIT");
    await expect(device.menuPanel()).toContainText("Transmit");
    await sendEventSummary(device);
    await device.advance(PHASE_SHOT_OFFSET_MS + 7_000);
    await expect(device.messageArea()).toContainText("Transmitting to Cardiac centre");
    await expect(device.messageArea()).toContainText("40% Transmitted");
    await expectScreenshot(page, "transmit-transmitting");
  });

  test("L15-REP-021 SC-302 Transmission Completed", async ({ page, session }) => {
    const device = await openTransmitMenu(page, session);
    await sendEventSummary(device);
    await device.advance(PHASE_SHOT_OFFSET_MS + 10_000);
    await expect(device.messageArea()).toContainText("Transmission Completed");
    await expectScreenshot(page, "transmit-completed");
  });

  test("L15-REP-023 SC-305 No Sites Defined", async ({ page, session }) => {
    const profileId = await customTransmissionProfile(page, session, {
      sites: [],
      defaultSite: null,
    });
    await session.instructor.command({
      type: "setDefaultSetupProfile",
      deviceId: "monitor-l15",
      profileId,
    });
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await device.press("TRANSMIT");
    await device.turnDial(TRANSMIT_REPORT_ROW_DETENTS);
    await device.pressDial();
    await device.turnDial(1);
    await device.pressDial();
    await device.turnDial(-TRANSMIT_REPORT_ROW_DETENTS);
    await device.pressDial();
    await expect(device.messageArea()).toContainText("No Sites Defined");
    await expectScreenshot(page, "transmit-no-sites");
  });

  test("L15-REP-025 L15-SCR-012 the wireless tile disabled: dark indicator and the red cross", async ({
    page,
    session,
  }) => {
    const profileId = await customTransmissionProfile(page, session, { wireless: false });
    await session.instructor.command({
      type: "setDefaultSetupProfile",
      deviceId: "monitor-l15",
      profileId,
    });
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect(device.screen().getByTestId("wireless-disabled")).toBeVisible();
    await expectScreenshot(page, "wireless-tile-disabled");
  });
});
