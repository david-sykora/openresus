import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema, EventLogEntrySchema } from "@openresus/protocol";
import type { DeviceAction, PatientSnapshot } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import {
  command,
  createRuntimeFixture,
  deviceAction,
  FIXTURE_SENDER,
  setVitals,
  tickFor,
} from "./fixtures.test-support.js";
import { PacingCaptureTracker, rebuildPacingCapture } from "./pacing-capture.js";
import { HEARTBEAT_INTERVAL_MS, TICK_INTERVAL_MS } from "./patient-session-runtime.js";

import type { DeviceSender } from "../realtime/session-runtime.js";
import type { RuntimeFixture } from "./fixtures.test-support.js";

const OTHER_SENDER: DeviceSender = {
  deviceInstanceId: DeviceInstanceIdSchema.parse("00000006-0000-4000-8000-0000000000d2"),
  deviceId: FIXTURE_DEVICE_ID,
};

/** The default patient: sinus rhythm at 80 bpm, capture threshold 70 mA, mechanical capture, paced 90/55. */
const INTRINSIC_RATE = 80;
const THRESHOLD_MA = 70;

interface Pacing {
  readonly on?: boolean;
  readonly rateBpm?: number;
  readonly currentMa?: number;
  readonly paused?: boolean;
  readonly overdrive?: boolean;
  readonly pauseKind?: "quarterRate" | "stopped";
}

function pacingAction(pacing: Pacing): DeviceAction {
  return deviceAction({
    type: "pacingChanged",
    on: pacing.on ?? true,
    rateBpm: pacing.rateBpm ?? 100,
    currentMa: pacing.currentMa ?? 80,
    mode: "demand",
    paused: pacing.paused ?? false,
    ...(pacing.overdrive === undefined ? {} : { overdrive: pacing.overdrive }),
    ...(pacing.pauseKind === undefined ? {} : { pauseKind: pacing.pauseKind }),
    at: 0,
  });
}

/** Sends a pacing report and lets one tick publish it. */
function pace(
  fixture: RuntimeFixture,
  pacing: Pacing,
  sender: DeviceSender = FIXTURE_SENDER,
): void {
  fixture.runtime.handleDeviceAction(sender, pacingAction(pacing));
  tickFor(fixture, TICK_INTERVAL_MS);
}

/** Sends an instructor command and lets one tick publish its effect. */
function instruct(fixture: RuntimeFixture, input: object): void {
  expect(fixture.runtime.handleInstructorCommand(command(input))).toEqual({ ok: true });
  tickFor(fixture, TICK_INTERVAL_MS);
}

/** A fixture whose patient has the therapy pads attached. */
function padsOn(): RuntimeFixture {
  const fixture = createRuntimeFixture();
  instruct(fixture, { type: "setAttachment", attachment: "pads", value: true });
  return fixture;
}

function capturesOf(fixture: RuntimeFixture): readonly (readonly [boolean, boolean])[] {
  return fixture.captureEvents.map((change) => [change.captured, change.mechanical] as const);
}

describe("the patient runtime tracks the pacing capture", () => {
  it("writes nothing for the initial state, also across heartbeats and unrelated changes", () => {
    const fixture = createRuntimeFixture();

    tickFor(fixture, 3 * HEARTBEAT_INTERVAL_MS);
    instruct(fixture, { type: "setAttachment", attachment: "pads", value: true });
    instruct(fixture, setVitals({ hr: 90 }));

    expect(fixture.published.length).toBeGreaterThan(1);
    expect(fixture.captureEvents).toEqual([]);
  });

  it("reports pacing that turns on, with the device, the values and the time of the snapshot", () => {
    const fixture = padsOn();

    pace(fixture, { on: true });

    expect(fixture.captureEvents).toEqual([
      {
        deviceInstanceId: FIXTURE_SENDER.deviceInstanceId,
        captured: true,
        mechanical: true,
        sessionTimeMs: 2 * TICK_INTERVAL_MS,
      },
    ]);
  });

  it("reports pacing that turns off", () => {
    const fixture = padsOn();
    pace(fixture, { on: true });

    pace(fixture, { on: false });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
    ]);
  });

  it("writes one entry per change: pacing that stays captured, heartbeats and repeated reports add none", () => {
    const fixture = padsOn();
    pace(fixture, { on: true });

    pace(fixture, { rateBpm: 110 });
    pace(fixture, { rateBpm: 110 });
    pace(fixture, { currentMa: 120 });
    tickFor(fixture, 3 * HEARTBEAT_INTERVAL_MS);

    expect(capturesOf(fixture)).toEqual([[true, true]]);
  });

  it("reports the current across the capture threshold, at 69 and 70 mA", () => {
    const fixture = padsOn();

    pace(fixture, { currentMa: THRESHOLD_MA - 1 });
    expect(fixture.captureEvents).toEqual([]);
    pace(fixture, { currentMa: THRESHOLD_MA });
    pace(fixture, { currentMa: THRESHOLD_MA - 1 });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
    ]);
  });

  it("reports the rate across the intrinsic rate, at 80 and 81 ppm", () => {
    const fixture = padsOn();

    pace(fixture, { rateBpm: INTRINSIC_RATE });
    expect(fixture.captureEvents).toEqual([]);
    pace(fixture, { rateBpm: INTRINSIC_RATE + 1 });
    pace(fixture, { rateBpm: INTRINSIC_RATE });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
    ]);
  });

  it("reports PAUSE as a loss of capture and the end of PAUSE as a regain", () => {
    const fixture = padsOn();
    pace(fixture, { rateBpm: 170 });

    pace(fixture, { rateBpm: 170, paused: true });
    pace(fixture, { rateBpm: 170, paused: false });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("C3-PAC-099 CP-08 reports a stopped pause as a loss of capture and its end as a regain", () => {
    const fixture = padsOn();
    pace(fixture, { rateBpm: 170 });

    pace(fixture, { rateBpm: 170, paused: true, pauseKind: "stopped" });
    pace(fixture, { rateBpm: 170, paused: false });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("CP-08 keeps the quarter rate for a pause without a kind and for quarterRate, and stops it only for stopped", () => {
    const fixture = padsOn();
    instruct(fixture, setVitals({ hr: 70 }));
    pace(fixture, { rateBpm: 300, paused: true });
    expect(capturesOf(fixture)).toEqual([[true, true]]);

    pace(fixture, { rateBpm: 300, paused: true, pauseKind: "quarterRate" });
    expect(capturesOf(fixture)).toEqual([[true, true]]);

    pace(fixture, { rateBpm: 300, paused: true, pauseKind: "stopped" });
    pace(fixture, { rateBpm: 300, paused: true, pauseKind: "quarterRate" });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("CP-08 accepts the rate of 300 per minute and captures at the existing threshold", () => {
    const fixture = padsOn();

    pace(fixture, { rateBpm: 300, currentMa: THRESHOLD_MA - 1 });
    expect(fixture.captureEvents).toEqual([]);
    pace(fixture, { rateBpm: 300, currentMa: THRESHOLD_MA });
    pace(fixture, { rateBpm: 30, currentMa: THRESHOLD_MA });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
    ]);
  });

  it("CP-08 changes nothing on the patient side for OVERDRIVE", () => {
    const plain = padsOn();
    const overdrive = padsOn();

    pace(plain, { rateBpm: 150 });
    pace(overdrive, { rateBpm: 150, overdrive: true });

    expect(capturesOf(overdrive)).toEqual(capturesOf(plain));
    expect(overdrive.runtime.snapshot()).toEqual(plain.runtime.snapshot());
  });

  it("reports a higher capture threshold set by the instructor (setPacingResponse)", () => {
    const fixture = padsOn();
    pace(fixture, { currentMa: 80 });

    instruct(fixture, { type: "setPacingResponse", captureThresholdMa: 81 });
    instruct(fixture, { type: "setPacingResponse", captureThresholdMa: 80 });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("reports electrical capture without a pulse when mechanical capture is switched off", () => {
    const fixture = padsOn();
    pace(fixture, {});

    instruct(fixture, { type: "setPacingResponse", mechanicalCapture: false });
    instruct(fixture, { type: "setPacingResponse", mechanicalCapture: true });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [true, false],
      [true, true],
    ]);
  });

  it("reports paced vitals that lose and regain the pulse, at a systolic pressure of 49 and 50 mmHg", () => {
    const fixture = padsOn();
    pace(fixture, {});
    const pacedVitals = (systolic: number): object => ({
      type: "setPacingResponse",
      pacedVitals: { systolic, diastolic: 30, spo2: 94 },
    });

    instruct(fixture, pacedVitals(49));
    instruct(fixture, pacedVitals(50));

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [true, false],
      [true, true],
    ]);
  });

  it("reports a rhythm change of the intrinsic rate across the pacing rate", () => {
    const fixture = padsOn();
    pace(fixture, { rateBpm: 100 });

    instruct(fixture, setVitals({ hr: 120 }));
    instruct(fixture, setVitals({ hr: 60 }));

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("reports a preset change of the intrinsic rate across the pacing rate", () => {
    const fixture = padsOn();
    pace(fixture, { rateBpm: 90 });

    instruct(fixture, { type: "applyPreset", presetId: "rosc", transitionMs: 0 });
    instruct(fixture, { type: "applyPreset", presetId: "asystole", transitionMs: 0 });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, false],
    ]);
  });

  it("reports pads that are removed and attached again", () => {
    const fixture = padsOn();
    pace(fixture, {});

    instruct(fixture, { type: "setAttachment", attachment: "pads", value: false });
    instruct(fixture, { type: "setAttachment", attachment: "pads", value: true });

    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
      [true, true],
    ]);
  });

  it("attributes a change to the device whose pacingChanged was applied last", () => {
    const fixture = padsOn();
    pace(fixture, {});

    pace(fixture, { on: false }, OTHER_SENDER);
    instruct(fixture, { type: "setAttachment", attachment: "pads", value: false });
    pace(fixture, { on: true }, OTHER_SENDER);
    instruct(fixture, { type: "setAttachment", attachment: "pads", value: true });

    expect(fixture.captureEvents.map((change) => change.deviceInstanceId)).toEqual([
      FIXTURE_SENDER.deviceInstanceId,
      OTHER_SENDER.deviceInstanceId,
      OTHER_SENDER.deviceInstanceId,
    ]);
  });

  it("stops reporting after the listener is removed and after dispose", () => {
    const fixture = padsOn();
    const received: boolean[] = [];
    const stop = fixture.runtime.subscribeCapture((change) => {
      received.push(change.captured);
    });
    pace(fixture, { on: true });
    stop();
    stop();
    pace(fixture, { on: false });
    fixture.runtime.dispose();

    expect(received).toEqual([true]);
    expect(capturesOf(fixture)).toEqual([
      [true, true],
      [false, false],
    ]);
  });
});

describe("the capture is rebuilt after a restart", () => {
  const LOGGED = {
    deviceInstanceId: OTHER_SENDER.deviceInstanceId,
    captured: true,
    mechanical: true,
  } as const;

  it("writes no duplicate entry when the restarted patient shows the logged capture at its first snapshot", () => {
    const fixture = createRuntimeFixture({ pacingCapture: LOGGED });
    fixture.runtime.handleInstructorCommand(
      command({ type: "setAttachment", attachment: "pads", value: true }),
    );
    fixture.runtime.handleDeviceAction(OTHER_SENDER, pacingAction({ on: true }));

    tickFor(fixture, 2 * HEARTBEAT_INTERVAL_MS);

    expect(fixture.published.length).toBeGreaterThan(0);
    expect(fixture.captureEvents).toEqual([]);
  });

  it("writes one entry for the logged device when the restarted patient is not captured", () => {
    const fixture = createRuntimeFixture({ pacingCapture: LOGGED });

    tickFor(fixture, 3 * HEARTBEAT_INTERVAL_MS);

    expect(fixture.captureEvents).toEqual([
      {
        deviceInstanceId: OTHER_SENDER.deviceInstanceId,
        captured: false,
        mechanical: false,
        sessionTimeMs: HEARTBEAT_INTERVAL_MS,
      },
    ]);
  });

  it("writes nothing for a logged loss of capture while the restarted patient is not captured", () => {
    const fixture = createRuntimeFixture({
      pacingCapture: { ...LOGGED, captured: false, mechanical: false },
    });

    tickFor(fixture, 3 * HEARTBEAT_INTERVAL_MS);

    expect(fixture.captureEvents).toEqual([]);
  });
});

function entryWith(type: string, payload: object): ReturnType<typeof EventLogEntrySchema.parse> {
  return EventLogEntrySchema.parse({
    seq: 4,
    sessionTimeMs: 9000,
    source: "server",
    type,
    payload,
  });
}

describe("rebuildPacingCapture", () => {
  it("gives the device and the values of the newest pacingCaptureChanged entry", () => {
    const payload = {
      deviceInstanceId: FIXTURE_SENDER.deviceInstanceId,
      captured: true,
      mechanical: false,
    };

    expect(rebuildPacingCapture(entryWith("pacingCaptureChanged", payload))).toEqual(payload);
  });

  it("gives nothing for a log without the entry or an entry of another type", () => {
    expect(rebuildPacingCapture(undefined)).toBeUndefined();
    expect(rebuildPacingCapture(entryWith("sessionStarted", {}))).toBeUndefined();
  });
});

describe("PacingCaptureTracker", () => {
  function snapshotWith(pacingCaptured: boolean, pulsePresent: boolean): PatientSnapshot {
    const fixture = createRuntimeFixture();
    const base = fixture.runtime.snapshot();
    return { ...base, flags: { ...base.flags, pacingCaptured, pulsePresent } };
  }

  it("defines mechanical as captured with a pulse, so a pulse without capture is not mechanical", () => {
    const tracker = new PacingCaptureTracker();
    tracker.noteDevice(FIXTURE_SENDER.deviceInstanceId);

    expect(tracker.observe(snapshotWith(false, true))).toBeUndefined();
    expect(tracker.observe(snapshotWith(true, false))).toMatchObject({
      captured: true,
      mechanical: false,
    });
    expect(tracker.observe(snapshotWith(true, true))).toMatchObject({
      captured: true,
      mechanical: true,
    });
    expect(tracker.observe(snapshotWith(true, true))).toBeUndefined();
  });

  it("reports nothing, but keeps the values, for a change no device can be blamed for", () => {
    const tracker = new PacingCaptureTracker();

    expect(tracker.observe(snapshotWith(true, true))).toBeUndefined();
    tracker.noteDevice(FIXTURE_SENDER.deviceInstanceId);
    expect(tracker.observe(snapshotWith(true, true))).toBeUndefined();
    expect(tracker.observe(snapshotWith(false, false))).toMatchObject({ captured: false });
  });
});
