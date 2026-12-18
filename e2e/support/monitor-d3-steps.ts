import { z } from "zod";

import {
  CustomSetupProfileSummarySchema,
  RhythmIdSchema,
  SetupProfileDetailResponseSchema,
} from "@openresus/protocol";
import type { NibpFailureKind } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { PAGE_START_MS } from "../pages/monitor-b8.page.js";
import { MonitorD3Page } from "../pages/monitor-d3.page.js";
import { PATIENT_TICK_MS } from "./instructor-connection.js";
import { startSession } from "./monitor-b8-steps.js";

import type { InstructorConnection } from "./instructor-connection.js";
import type { StartedSession } from "./monitor-b8-steps.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/** A MonitorD3 joins the session on a page of its own, and the server lists its instance; `profileId` is the built-in profile it starts with. */
export async function joinD3(
  page: Page,
  started: StartedSession,
  profileId?: string,
): Promise<MonitorD3Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorD3Page(devicePage);
  await device.open(started.created.sessionCode, profileId);
  await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
  return device;
}

/** A session whose only device is a MonitorD3 and a device page that joined it, for the screenshot tests. */
export async function openD3Device(
  page: Page,
  serverControl: ServerControl,
  profileId?: string,
): Promise<MonitorD3Page> {
  const started = await startSession(page, serverControl, false);
  // The removed model command moved the patient clock by one tick before the device joined; the baselines were taken with that tick.
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const device = new MonitorD3Page(page);
  await device.open(started.created.sessionCode, profileId);
  return device;
}

/**
 * Moves the server clock and the page clock of the device by the same time, in one step each. The
 * web app measures the session clock again once a minute; with both clocks moving the measurement
 * finds no offset and the session time of the device stays right.
 */
export async function advanceTogether(
  device: MonitorD3Page,
  serverControl: ServerControl,
  ms: number,
): Promise<void> {
  await serverControl.advanceClock(ms);
  await device.advance(ms);
}

/** A device page of a session whose only device is a MonitorD3, with the connection of the instructor that the test reads the run record from. */
export interface OpenedD3 {
  readonly device: MonitorD3Page;
  readonly instructor: InstructorConnection;
}

/**
 * A session whose only device is a MonitorD3 with the run started, and a device page that joined it with
 * the built-in profile `profileId`; the instructor connection is returned so that a test can read
 * the run record (`powerChanged`) and send conditions.
 */
export async function openD3WithInstructor(
  page: Page,
  serverControl: ServerControl,
  profileId?: string,
): Promise<OpenedD3> {
  const started = await startSession(page, serverControl, true);
  // The removed model command moved the patient clock by one tick before the device joined; the baselines were taken with that tick.
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const device = new MonitorD3Page(page);
  await device.open(started.created.sessionCode, profileId);
  await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
  return { device, instructor: started.instructor };
}

/** The instructor sets the battery of the one slot of the device that joined: a charge in percent or `absent` (D3-PWR-040). */
export async function setD3Battery(
  instructor: InstructorConnection,
  levelPercent: number | "absent",
): Promise<void> {
  const deviceInstanceId = instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device has not joined the session");
  }
  await instructor.command({ type: "setBattery", deviceInstanceId, well: 1, levelPercent });
}

/** The instructor plugs the pads cable of the device that joined in or out (D3-SET-042, D3-MAN-053). */
export async function setD3TherapyCable(
  instructor: InstructorConnection,
  connected: boolean,
): Promise<void> {
  const deviceInstanceId = instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device has not joined the session");
  }
  await instructor.command({ type: "setTherapyCable", deviceInstanceId, connected });
}

/**
 * Moves the server clock and the page clock together in steps of `stepMs` and one last shorter step,
 * so the sweeps of the screen are drawn incrementally as on a running device.
 */
export async function advanceInSteps(
  device: MonitorD3Page,
  serverControl: ServerControl,
  totalMs: number,
  stepMs: number,
): Promise<void> {
  for (let done = 0; done < totalMs; done += stepMs) {
    await advanceTogether(device, serverControl, Math.min(stepMs, totalMs - done));
  }
}

/** The rate of the sinus rhythm of the ECG journeys and baselines: a beat every 800 ms. */
export const D3_SINUS_RATE_BPM = 75;

/** Which sensors a step puts on the patient: both by default. */
export interface SensorChoice {
  readonly probe?: boolean;
  readonly line?: boolean;
}

/** The instructor puts the SpO2 probe and the CO2 sampling line on the patient, or takes them off (D3-SPO-004, D3-CO2-006). */
export async function attachD3Sensors(
  instructor: InstructorConnection,
  sensors: SensorChoice = {},
): Promise<void> {
  await instructor.command({
    type: "setAttachment",
    attachment: "spo2Probe",
    value: sensors.probe ?? true,
  });
  await instructor.command({
    type: "setAttachment",
    attachment: "co2Line",
    value: sensors.line ?? true,
  });
}

/** Sets a sinus rhythm of {@link D3_SINUS_RATE_BPM} on the patient and puts the 3-wire cable on it (the lead set `limb3`, D3-ECG-003). */
export async function attachD3Ecg(
  instructor: InstructorConnection,
  off: readonly ("RA" | "LA" | "LL")[] = [],
): Promise<void> {
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus"),
    rateBpm: D3_SINUS_RATE_BPM,
  });
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb3", off: [...off] },
  });
}

/** The instructor sets a rhythm on the patient and puts the pads on it, for the AED mode (D3-AED-020, D3-AED-034). */
export async function attachD3Pads(
  instructor: InstructorConnection,
  rhythmId: string,
  rateBpm?: number,
): Promise<void> {
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse(rhythmId),
    ...(rateBpm === undefined ? {} : { rateBpm }),
  });
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
}

/** The instructor puts the NIBP cuff on the patient, or takes it off (D3-NBP-043, D3-NBP-044). */
export async function attachD3Cuff(instructor: InstructorConnection, on = true): Promise<void> {
  await instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: on });
}

/** The instructor arms a failure for the next NIBP measurement of the device, or clears it with `null` (D3-NBP-040). */
export async function armD3NibpFailure(
  instructor: InstructorConnection,
  kind: NibpFailureKind | null,
): Promise<void> {
  const deviceInstanceId = instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The device has not joined the session");
  }
  await instructor.command({ type: "setNextNibpFailure", deviceInstanceId, kind });
}

/** The steps in which a journey waits for a NIBP measurement: nothing is drawn in a capture. */
const NIBP_WAIT_STEP_MS = 2000;

/**
 * Runs the device and the server clock in steps until the run record holds `count` entries of a
 * NIBP action, at most `maxMs`; the test fails when it does not.
 */
export async function runUntilNibpLogged(
  device: MonitorD3Page,
  serverControl: ServerControl,
  instructor: InstructorConnection,
  type: "nibpMeasured" | "nibpFailed",
  count: number,
  maxMs = 90_000,
): Promise<void> {
  for (let done = 0; done < maxMs; done += NIBP_WAIT_STEP_MS) {
    if (instructor.eventsOfType(type).length >= count) {
      return;
    }
    await advanceTogether(device, serverControl, NIBP_WAIT_STEP_MS);
  }
  await expect.poll(() => instructor.eventsOfType(type).length).toBeGreaterThanOrEqual(count);
}

/** The groups of a MonitorD3 profile that a custom profile of a test changes (D3-SET-010, D3-SET-200 to D3-SET-222, D3-SET-400 to D3-SET-413, D3-SET-450 to D3-SET-491, D3-SET-460, D3-SET-500 to D3-SET-504). */
export interface D3ProfilePatch {
  readonly general?: Readonly<Record<string, unknown>>;
  readonly manual?: Readonly<Record<string, unknown>>;
  readonly aed?: Readonly<Record<string, unknown>>;
  readonly simulation?: Readonly<Record<string, unknown>>;
  readonly display?: Readonly<Record<string, unknown>>;
  readonly pacer?: Readonly<Record<string, unknown>>;
  readonly alarms?: Readonly<Record<string, unknown>>;
}

/** A setup profile of MonitorD3, read as far as the groups a test changes. */
const D3ProfileSchema = z.looseObject({
  general: z.looseObject({}),
  manual: z.looseObject({}),
  aed: z.looseObject({}),
  simulation: z.looseObject({}),
  display: z.looseObject({}),
  pacer: z.looseObject({}),
  alarms: z.looseObject({}),
});

/** The time of day at which a device with a custom profile starts: a quarter second later than with a built-in one, as its session clock does. */
const CUSTOM_PROFILE_START_MS = PAGE_START_MS + 750;

/**
 * A session whose only device is a MonitorD3 with the run started, a custom setup profile made from
 * `als-training` with the changes of `patch`, as the control panel would, made the default of the
 * model, and a device page that joined with it (as the Ukrainian baselines of the other models do).
 */
export async function openD3WithCustomProfile(
  page: Page,
  serverControl: ServerControl,
  patch: D3ProfilePatch,
): Promise<OpenedD3> {
  const started = await startSession(page, serverControl, true);
  // The removed model command moved the patient clock by one tick before the device joined; the baselines were taken with that tick.
  await serverControl.advanceClock(PATIENT_TICK_MS);
  await page.goto("/");
  const base = `/api/sessions/${started.created.sessionId}/setup-profiles`;
  const headers = {
    authorization: `Bearer ${started.created.instructorToken}`,
    "content-type": "application/json",
  };
  const detail = SetupProfileDetailResponseSchema.parse(
    await page.evaluate(
      async ({ url, requestHeaders }): Promise<unknown> =>
        (await fetch(url, { headers: requestHeaders })).json(),
      { url: `${base}/als-training?deviceId=monitor-d3`, requestHeaders: headers },
    ),
  );
  const parsed = D3ProfileSchema.parse(detail.profile);
  const profile = {
    ...parsed,
    general: { ...parsed.general, ...patch.general },
    manual: { ...parsed.manual, ...patch.manual },
    aed: { ...parsed.aed, ...patch.aed },
    simulation: { ...parsed.simulation, ...patch.simulation },
    display: { ...parsed.display, ...patch.display },
    pacer: { ...parsed.pacer, ...patch.pacer },
    alarms: { ...parsed.alarms, ...patch.alarms },
  };
  const created = CustomSetupProfileSummarySchema.parse(
    await page.evaluate(
      async ({ url, requestHeaders, data }): Promise<unknown> =>
        (
          await fetch(url, { method: "POST", headers: requestHeaders, body: JSON.stringify(data) })
        ).json(),
      {
        url: base,
        requestHeaders: headers,
        data: { deviceId: "monitor-d3", name: "Therapy", baseProfileId: "als-training", profile },
      },
    ),
  );
  await started.instructor.command({
    type: "setDefaultSetupProfile",
    deviceId: "monitor-d3",
    profileId: created.id,
  });
  const device = new MonitorD3Page(page);
  await device.open(started.created.sessionCode, undefined, CUSTOM_PROFILE_START_MS);
  await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
  return { device, instructor: started.instructor };
}
