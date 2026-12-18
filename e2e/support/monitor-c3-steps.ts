import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { InstructorConnection, PATIENT_TICK_MS } from "./instructor-connection.js";

import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** The rate of the sinus rhythm of the baselines: a beat every 800 ms, which the clock of the screen (1000 ms) meets in every 4 s. */
export const SINUS_RATE_BPM = 75;

/** What a test of the MonitorC3 screens works with: the device page and the instructor who changes the patient. */
export interface OpenedDevice {
  readonly device: MonitorC3Page;
  readonly instructor: InstructorConnection;
}

/** A session that allows MonitorC3, with the instructor connected; the device page joins it, with the built-in setup profile `profileId` when given. */
export async function openDevice(
  page: Page,
  serverControl: ServerControl,
  profileId?: string,
): Promise<OpenedDevice> {
  const created = await serverControl.createSession(["monitor-c3"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  test.info().annotations.push({ type: "session", description: created.sessionCode });
  const device = new MonitorC3Page(page);
  await device.open(created.sessionCode, profileId);
  page.once("close", () => {
    instructor.close();
  });
  return { device, instructor };
}

/** Sets a sinus rhythm and attaches the 4-pole cable (the lead set `limb5`) to the patient. */
export async function attachEcg(instructor: InstructorConnection): Promise<void> {
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus"),
    rateBpm: SINUS_RATE_BPM,
  });
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
}

/** Puts the therapy electrodes on the patient: the impedance is `OK` and the pads give the ECG of curve field 1 (C3-MAN-010, C3-MAN-060). */
export async function attachPads(instructor: InstructorConnection): Promise<void> {
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
}

/**
 * Switches the device on with the Manual key, puts the ECG cable and the pads on the patient and
 * waits until the device shows the pads lead, so that the impedance is `OK` and curve field 1 reads
 * `DEauto` (C3-MAN-010, C3-MAN-060). The page clock is paused, so only after this the traces do
 * not depend on when the snapshots arrived (TE-03).
 */
export async function startManualScene(opened: OpenedDevice): Promise<void> {
  await opened.device.bootInManual();
  await attachEcg(opened.instructor);
  await attachPads(opened.instructor);
  await expect(opened.device.screen().getByText("DEauto", { exact: true })).toBeVisible();
  await expect(opened.device.therapyPanel()).toBeVisible();
}

/**
 * The instructor forces the result of the next shock advisory analysis (C3-AED-085): the baselines
 * keep the sinus rhythm and its trace, whose beats the quiet-frame search needs, and still reach a
 * shockable result.
 */
export async function forceShockDecision(instructor: InstructorConnection): Promise<void> {
  await instructor.command({ type: "setNextAnalysisOverride", decision: "shock" });
}

/**
 * The rhythm of a pacing scene: asystole, where the pacer is never inhibited and every beat on the
 * screen is a paced complex at the escape interval, so the markers repeat with one period
 * (C3-PAC-031, C3-PAC-040); or the sinus rhythm of the other baselines, at 75 /min above the 70 /min
 * of the pacer, where the DEMAND pacer is inhibited and `STIM` stands steady (C3-PAC-040,
 * C3-PAC-042).
 */
export type PacingRhythm = "asystole" | "sinus";

/** The capture threshold of the patient in mA: the baselines pace above it, so every pulse captures (C3-PAC-102). */
const CAPTURE_THRESHOLD_MA = 40;

/** The intensity of the pacing baselines in mA: above the capture threshold. */
export const PACING_CURRENT_MA = 50;

/** Detents of the jog dial from 0 mA: the first gives 10 mA, each further one 5 mA more (C3-PAC-020). */
const FIRST_DETENT_MA = 10;
const DETENT_STEP_MA = 5;

/** Page time between two detents: the session logs a device action once for each session time, and `pacingChanged` follows each detent (C3-PAC-096). */
const DETENT_GAP_MS = 50;

/** Time the server gets to log the report of the pacer, in ms. */
const PACING_LOG_TIMEOUT_MS = 10_000;

/**
 * Switches the device on and gives the session the pacing patient: the rhythm, the 4-pole cable and
 * the pads on the patient, and a capture threshold of 40 mA. It waits until the device shows the
 * pads lead (the monitoring auto lead, C3-ECG-003), so that the traces do not depend on when the
 * snapshots arrived (TE-03).
 */
export async function startPacingScene(
  opened: OpenedDevice,
  rhythm: PacingRhythm = "asystole",
): Promise<void> {
  await opened.device.boot();
  if (rhythm === "sinus") {
    await attachEcg(opened.instructor);
  } else {
    await opened.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse(rhythm),
    });
    await opened.instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb5", off: [] },
    });
  }
  await attachPads(opened.instructor);
  await opened.instructor.command({
    type: "setPacingResponse",
    captureThresholdMa: CAPTURE_THRESHOLD_MA,
    mechanicalCapture: true,
  });
  await expect(opened.device.screen().getByText("DEauto", { exact: true })).toBeVisible();
}

/** What {@link startPacer} sets besides the intensity. */
export interface PacerSettings {
  /** The frequency in /min, a multiple of 5 from 30 to 150; 70 /min, the start value, when absent (C3-PAC-002, C3-PAC-026). */
  readonly rateBpm?: number;
}

/** The start frequency of the pacer in /min (C3-PAC-002). */
const START_RATE_BPM = 70;

/** One detent of the jog dial changes the frequency by 5 /min (C3-PAC-026). */
const RATE_STEP_BPM = 5;

/** Turns the jog dial by whole detents, one in each of the page times that follow each other, so that the session logs each change (C3-PAC-096). */
async function turnDialSteps(device: MonitorC3Page, detents: number): Promise<void> {
  for (let detent = 0; detent < Math.abs(detents); detent += 1) {
    await device.advance(DETENT_GAP_MS);
    await device.turnDial(Math.sign(detents));
  }
}

/**
 * Opens pacer mode, closes the placement picture with `OK`, selects the frequency when asked, then
 * the intensity, turns the jog dial up to `currentMa` (a multiple of 5 from 10 on) and ends the
 * selection with `OK`. It waits until the session logged the report of the pacer, then lets the
 * server run one patient tick, so that the capture reaches the device (C3-PAC-096, C3-PAC-102).
 */
export async function startPacer(
  opened: OpenedDevice,
  serverControl: ServerControl,
  currentMa: number,
  settings: PacerSettings = {},
): Promise<void> {
  const { device, instructor } = opened;
  await device.press("Pacer");
  await expect(device.placementPicture()).toBeVisible();
  await device.press("Softkey 4");
  await expect(device.pacerPanel()).toBeVisible();
  await expect(device.placementPicture()).toHaveCount(0);
  if (settings.rateBpm !== undefined) {
    await device.press("Softkey 5");
    await turnDialSteps(device, (settings.rateBpm - START_RATE_BPM) / RATE_STEP_BPM);
    await device.press("Softkey 7");
  }
  await device.press("Softkey 3");
  await turnDialSteps(device, 1 + (currentMa - FIRST_DETENT_MA) / DETENT_STEP_MA);
  await device.press("Softkey 7");
  await expect
    .poll(() => instructor.eventsOfType("pacingChanged").at(-1)?.payload.currentMa, {
      timeout: PACING_LOG_TIMEOUT_MS,
    })
    .toBe(currentMa);
  await serverControl.advanceClock(PATIENT_TICK_MS);
}

/** Systolic and diastolic pressure of the patient of the NIBP scenes: MAP 96 (C3-NBP-010). */
export const NIBP_SYSTOLIC_MMHG = 123;
export const NIBP_DIASTOLIC_MMHG = 83;

/** Presses of `Mode` for the neonate mode: its initial pressure of 90 mmHg keeps a measurement short (C3-NBP-005). */
const NEONATE_MODE_PRESSES = 2;

/** Page time after `Start` at which a neonate measurement of 90 mmHg (18.9 s, C3-NBP-009) has ended with its result or failure, inside the lockout (C3-NBP-011). */
export const NEONATE_RESULT_MS = 19_500;

/** Attaches the oximeter sensor and, when asked, the CO2 line. */
export async function attachSensors(
  instructor: InstructorConnection,
  co2Line: boolean,
): Promise<void> {
  await instructor.command({ type: "setAttachment", attachment: "spo2Probe", value: true });
  if (co2Line) {
    await instructor.command({ type: "setAttachment", attachment: "co2Line", value: true });
  }
}

/**
 * Switches the device on, gives the patient the ECG cable, then the cuff and a blood pressure of
 * 123/83, and last the oximeter probe. A rhythm change would reset the pressure, so it comes
 * first; the probe comes last because its text is the only thing the screen shows of these
 * snapshots: when it shows, the cuff and the pressure have reached the device too (the snapshots
 * arrive in the order of the commands). The NIBP user interface is open at the end.
 */
export async function startNibpScene(opened: OpenedDevice): Promise<void> {
  await opened.device.boot();
  await attachEcg(opened.instructor);
  await expect(opened.device.screen().getByText("IIauto", { exact: true })).toBeVisible();
  await opened.instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  await opened.instructor.command({
    type: "setVitals",
    vitals: { systolic: NIBP_SYSTOLIC_MMHG, diastolic: NIBP_DIASTOLIC_MMHG },
    transitionMs: 0,
  });
  await attachSensors(opened.instructor, false);
  await expect(opened.device.screen().getByText("Oxi: Calibrating")).toBeVisible();
  await opened.device.press("Softkey 6");
  await expect(opened.device.nibpInterface()).toBeVisible();
}

/** Selects the neonate mode with `Mode` (C3-NBP-005). */
export async function selectNeonate(device: MonitorC3Page): Promise<void> {
  for (let press = 0; press < NEONATE_MODE_PRESSES; press += 1) {
    await device.press("Softkey 1");
  }
  await expect(device.nibpInterface().getByText("Neonate", { exact: true })).toBeVisible();
}
