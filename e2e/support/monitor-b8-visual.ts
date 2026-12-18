import { RhythmIdSchema } from "@openresus/protocol";
import type { NibpFailureKind } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { advanceTogether, openDeviceWithInstructor } from "./monitor-b8-steps.js";

import type { MonitorB8Page } from "../pages/monitor-b8.page.js";
import type { InstructorConnection } from "./instructor-connection.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** The realistic start-up takes 1 s of black and 80 s of welcome screen (B8-PWR-010). */
export const REALISTIC_START_MS = 81_000;

/**
 * The time after the normal screen appears at which a baseline is taken: 3.75 s. The session clock
 * of a device in these tests is 0.5 s at the switch-on press (the first join, then explicit steps
 * only), so 3.75 s later it stands at :00.25 of a second: the colon of the time (shown from :00.0
 * to :00.5, B8-SCR-024) is shown and 250 ms from both of its edges. The write point of the flat
 * lines is at 319 px of the 959 px of the area (ECG and pleth) and 80 px (CO2).
 */
export const CAPTURE_AFTER_ON_MS = 3_750;

/** The profiles the baselines use; `factory` starts realistically, `alarm-training` at once. */
export type VisualProfile = "factory" | "alarm-training";

/** A MonitorB8 that stands on its normal screen with the page clock paused. */
export interface MainScreenSetup {
  readonly device: MonitorB8Page;
}

/**
 * Starts a session whose model is MonitorB8 with a built-in profile, switches the monitor on, lets
 * the start-up run through the clock control of the server and of the page and moves
 * {@link CAPTURE_AFTER_ON_MS} past the appearance of the normal screen, where the page clock stays
 * paused (TE-03). Every input of the picture is a step of the test (TE-05).
 */
export async function openMainScreen(
  page: Page,
  serverControl: ServerControl,
  profile: VisualProfile,
): Promise<MainScreenSetup> {
  const { device } = await openDeviceWithInstructor(page, serverControl, profile);
  await device.pressPower();
  if (profile === "factory") {
    await advanceTogether(device, serverControl, REALISTIC_START_MS);
  }
  await expect(device.screen()).toHaveAttribute("data-power-state", "on");
  await advanceTogether(device, serverControl, CAPTURE_AFTER_ON_MS);
  await device.unlockAudio();
  return { device };
}

/** The attachments of the patient the monitoring baselines use. */
export type MonitoringAttachment = "spo2Probe" | "co2Line" | "tempProbe";

/** Sinus rhythm of the patient of the monitoring baselines, in beats per minute. */
const MONITORING_RATE_BPM = 80;

/**
 * The patient of the NIBP baselines: sinus tachycardia at 120 per minute, so that a step of the deflation
 * is held for 1.0 s (B8-NBP-023), and 126/81 mmHg, so that the result comes at 13.4 s and the cuff is
 * empty at 14.7 s (B8-NBP-026 with 1.0 s steps).
 */
const NIBP_PATIENT = { rateBpm: 120, systolic: 126, diastolic: 81 } as const;

/**
 * The run before a jump of the page clock: 0.75 s, so that the first beats are on the screen. A
 * jump runs every due timer once and no frame (`MonitorB8Page.jump`), so the QRS complexes of the
 * time it crosses are not seen; the run after the jump gives the detectors their beats back.
 */
const JUMP_LEAD_IN_MS = 750;

/** The profiles of a monitored screen: both start at once (B8-SET-041, B8-SET-042). */
export type MonitoredProfile = "als-training" | "alarm-training";

/** What the NIBP baselines add to the monitored patient: the cuff and the pressures. */
export interface MonitoredOptions {
  /** The built-in setup profile; `als-training` by default. */
  readonly profile?: MonitoredProfile;
  /** The patient has the cuff on and the pressures of {@link NIBP_PATIENT}. */
  readonly nibp?: boolean;
  /**
   * Crosses this much of the time after the switch-on in one jump of both clocks instead of a
   * run, which spares the 60 frames per second of page time; the rest of `afterOnMs` and the lead-in
   * before the jump are runs. The alarm baselines need 30 s of valid ECG before the HR alarms arm
   * (B8-ALM-050), which a run alone cannot cross within the time of one test.
   */
  readonly jumpMs?: number;
}

/**
 * The time after the normal screen appears at which every value of 04 shows: 31.75 s, with the colon
 * of the time shown (B8-SCR-024), after the 20 s of the CO2 calibration (B8-CO2-001), the 8 s of the
 * probe (B8-SPO-003) and the first breath. The CO2 alarms are not armed yet (60 s after the first RR
 * of at least 3, B8-ALM-054), so the CO2 window still shows `Apnea deactivated`.
 *
 * With the page clock paused the page draws no frame along an advance (a run in steps of 250 ms gave
 * the same pictures, 53 pixels apart), so the first frame before a capture draws every sweep in full
 * from the samplers, which read the patient and the field as they are then: a capture shows the
 * current state across the whole sweep, not the history a live screen would show.
 */
export const VALUES_SHOWN_AFTER_ON_MS = 31_750;

/** The time a change of the patient needs to show, a multiple of a second so that the colon keeps its phase. */
export const PATIENT_CHANGE_MS = 2_000;

/** A MonitorB8 on its normal screen with a monitored patient and the instructor that changes the patient. */
export interface MonitoredScreenSetup extends MainScreenSetup {
  readonly instructor: InstructorConnection;
  readonly serverControl: ServerControl;
}

/**
 * Starts a session with MonitorB8 and the profile `als-training` (instant start), gives the patient
 * the ECG cable of five wires, the oximeter probe, the sampling line and the temperature probe
 * with sinus rhythm, switches the monitor on and moves `afterOnMs` past the normal screen with the
 * server and the page clock together (TE-03, TE-05).
 */
export async function openMonitoredScreen(
  page: Page,
  serverControl: ServerControl,
  afterOnMs: number,
  options: MonitoredOptions = {},
): Promise<MonitoredScreenSetup> {
  const { device, instructor } = await openDeviceWithInstructor(
    page,
    serverControl,
    options.profile ?? "als-training",
  );
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse(options.nibp === true ? "sinus-tachycardia" : "sinus"),
    rateBpm: options.nibp === true ? NIBP_PATIENT.rateBpm : MONITORING_RATE_BPM,
  });
  if (options.nibp === true) {
    await instructor.command({
      type: "setVitals",
      vitals: {
        hr: NIBP_PATIENT.rateBpm,
        systolic: NIBP_PATIENT.systolic,
        diastolic: NIBP_PATIENT.diastolic,
      },
      transitionMs: 0,
    });
    await instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  }
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
  for (const attachment of ["spo2Probe", "co2Line", "tempProbe"] as const) {
    await instructor.command({ type: "setAttachment", attachment, value: true });
  }
  await device.pressPower();
  await expect(device.screen()).toHaveAttribute("data-power-state", "on");
  if (options.jumpMs === undefined) {
    await advanceTogether(device, serverControl, afterOnMs);
  } else {
    await advanceTogether(device, serverControl, JUMP_LEAD_IN_MS);
    await jumpTogether(device, serverControl, options.jumpMs);
    await advanceTogether(device, serverControl, afterOnMs - JUMP_LEAD_IN_MS - options.jumpMs);
  }
  await device.unlockAudio();
  return { device, instructor, serverControl };
}

/** Takes a sensor off the patient and lets the change show. */
export async function takeOff(
  setup: MonitoredScreenSetup,
  attachments: readonly MonitoringAttachment[],
): Promise<void> {
  for (const attachment of attachments) {
    await setup.instructor.command({ type: "setAttachment", attachment, value: false });
  }
  await advanceTogether(setup.device, setup.serverControl, PATIENT_CHANGE_MS);
}

/**
 * Arms a failure for the next NIBP measurement of the device (B8-NBP-060); the command reaches the
 * device through the server, which keeps it as the condition `nextNibpFailure`.
 */
export async function armNibpFailure(
  setup: MonitoredScreenSetup,
  kind: NibpFailureKind,
): Promise<void> {
  await expect.poll(() => setup.instructor.deviceInstanceId()).toBeDefined();
  const deviceInstanceId = setup.instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device has not joined the session");
  }
  await setup.instructor.command({ type: "setNextNibpFailure", deviceInstanceId, kind });
}

/** The middle of the key `Procedures` of the menu bar and of `12 Lead,` `Analysis` in that menu, in logical px (B8-SCR-049, B8-OPT-051). */
const PROCEDURES_KEY = { x: 379, y: 988 } as const;
const PROCEDURES_12_LEAD = { x: 151, y: 500 } as const;

/** The ECG cable of the patient of the 12-lead baselines. */
export type TwelveLeadCable = "twelveLead" | "limb5";

/** A MonitorB8 with its 12-lead view open and the instructor that reads the run record. */
export interface TwelveLeadScreenSetup extends MainScreenSetup {
  readonly instructor: InstructorConnection;
}

/**
 * Starts a session with MonitorB8 and the profile `als-training` (instant start), gives the patient
 * sinus rhythm at 80 per minute on the ECG cable, switches the monitor on, moves
 * {@link CAPTURE_AFTER_ON_MS} past the normal screen and opens the 12-lead view from `Procedures`
 * (B8-L12-003). The signal history of the device has covered the patient since before the opening
 * (B8-L12-010). The server and the page clock move together (TE-03, TE-05).
 */
export async function openTwelveLeadView(
  page: Page,
  serverControl: ServerControl,
  cable: TwelveLeadCable,
): Promise<TwelveLeadScreenSetup> {
  const { device, instructor } = await openDeviceWithInstructor(
    page,
    serverControl,
    "als-training",
  );
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus"),
    rateBpm: MONITORING_RATE_BPM,
  });
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: cable, off: [] },
  });
  await device.pressPower();
  await expect(device.screen()).toHaveAttribute("data-power-state", "on");
  await advanceTogether(device, serverControl, CAPTURE_AFTER_ON_MS);
  await device.unlockAudio();
  await device.touchScreenAt(PROCEDURES_KEY);
  await device.touchScreenAt(PROCEDURES_12_LEAD);
  await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "realTime");
  return { device, instructor };
}

/**
 * Like {@link advanceTogether} with a jump of the page clock: the server clock moves by `ms`, the
 * page clock jumps by `ms`, and the sweeps of the page draw no frame on the way. A long wait with
 * many canvases (the 12-lead view has fifteen) costs 5 s of real time per second of page time
 * otherwise; the first frame after the jump draws every sweep in full from the samplers, so a
 * capture does not depend on how the time was crossed.
 */
export async function jumpTogether(
  device: MonitorB8Page,
  serverControl: ServerControl,
  ms: number,
): Promise<void> {
  await serverControl.advanceClock(ms);
  await device.jump(ms);
}
