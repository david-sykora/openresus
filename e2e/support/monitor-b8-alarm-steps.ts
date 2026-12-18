import { RhythmIdSchema } from "@openresus/protocol";
import type { NibpFailureKind } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { advanceTogether } from "./monitor-b8-steps.js";
import { openMonitoredScreen } from "./monitor-b8-visual.js";

import type { MonitorB8Page } from "../pages/monitor-b8.page.js";
import type { MonitoredProfile, MonitoredScreenSetup } from "./monitor-b8-visual.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/**
 * The time after the switch-on at which the alarm scenarios start: 33.25 s. The HR alarms arm after
 * 30 s of valid ECG (B8-ALM-050), so the scenarios start after that. The session clock is 0.5 s at
 * the switch-on press, so a scenario starts at 33.75 s, which is a quarter of a second past a
 * whole second: every edge of the screen (the colon of the time, the flash of a high alarm, the
 * countdown of the pause) then lies on a multiple of 250 ms after the start, and a capture at an
 * odd multiple of 125 ms is 125 ms from each of them.
 */
export const ALARM_AFTER_ON_MS = 33_250;

/**
 * The part of {@link ALARM_AFTER_ON_MS} that one jump of both clocks crosses. The run before and
 * after it (0.75 s and 8.5 s) lets the ECG detector see the beats before the arming completes and
 * the heart rate settle at 80 per minute, so that no `Brady` is raised on the way.
 */
export const ALARM_JUMP_MS = 24_000;

/** What a scenario changes about the monitored patient and the device. */
export interface AlarmScreenOptions {
  /** The patient has the cuff on (for the NIBP air leakage alarm). */
  readonly nibp?: boolean;
  /** The built-in setup profile; `als-training` by default. */
  readonly profile?: MonitoredProfile;
}

/**
 * Starts MonitorB8 with the profile `als-training` and a patient in sinus rhythm at 80 per minute with
 * every sensor, switched on and {@link ALARM_AFTER_ON_MS} past the normal screen, with the page
 * clock paused (TE-03, TE-05).
 *
 * @param page - The page of the test.
 * @param serverControl - The clock control of the session server.
 * @param options - The cuff and the profile.
 * @returns The device, the instructor and the server control.
 */
export async function openAlarmScreen(
  page: Page,
  serverControl: ServerControl,
  options: AlarmScreenOptions = {},
): Promise<MonitoredScreenSetup> {
  return openMonitoredScreen(page, serverControl, ALARM_AFTER_ON_MS, {
    jumpMs: ALARM_JUMP_MS,
    ...(options.profile === undefined ? {} : { profile: options.profile }),
    ...(options.nibp === true ? { nibp: true } : {}),
  });
}

/** The patient's rhythm becomes asystole: the derived alarm `Asystole` starts 5 s later (B8-ALM-062). */
export async function startAsystole(setup: MonitoredScreenSetup): Promise<void> {
  await setup.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("asystole"),
    rateBpm: 0,
  });
}

/** The patient's rhythm is sinus rhythm at 80 per minute again. */
export async function startSinus(setup: MonitoredScreenSetup): Promise<void> {
  await setup.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus"),
    rateBpm: 80,
  });
}

/** The temperature is 41.0 degrees: `T1 high` against the limit 39.0 (B8-ALM-034). */
export async function startFever(setup: MonitoredScreenSetup): Promise<void> {
  await setup.instructor.command({
    type: "setVitals",
    vitals: { temperatureC: 41 },
    transitionMs: 0,
  });
}

/** The sampling line comes off: `Check sample line` once the CO2 measurement was active (B8-ALM-072). */
export async function takeOffSamplingLine(setup: MonitoredScreenSetup): Promise<void> {
  await setup.instructor.command({ type: "setAttachment", attachment: "co2Line", value: false });
}

/** The electrode RA comes off the five-wire cable: `Leads off` (B8-ALM-070). */
export async function takeOffElectrode(setup: MonitoredScreenSetup): Promise<void> {
  await setup.instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: ["RA"] },
  });
}

/** The instructor fails the running NIBP measurement at once with a kind (B8-NBP-060). */
export async function failRunningNibp(
  setup: MonitoredScreenSetup,
  kind: NibpFailureKind,
): Promise<void> {
  await expect.poll(() => setup.instructor.deviceInstanceId()).toBeDefined();
  const deviceInstanceId = setup.instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device has not joined the session");
  }
  await setup.instructor.command({ type: "failNibpNow", deviceInstanceId, kind });
}

/** A press on the audio pause key of the menu bar (B8-ALM-120). */
export async function pressAudioPause(device: MonitorB8Page): Promise<void> {
  await device.touchElement(device.menuKey("audioPause"));
}

/** Moves the server clock and the page clock together by `ms`. */
export async function moveBy(setup: MonitoredScreenSetup, ms: number): Promise<void> {
  await advanceTogether(setup.device, setup.serverControl, ms);
}
