import {
  ClientIdSchema,
  DeviceInstanceIdSchema,
  NO_ECG_PATHOLOGY,
  PatientSnapshotSchema,
  SessionCodeSchema,
  SessionIdSchema,
} from "@openresus/protocol";
import type { PatientSnapshot, SessionInfo } from "@openresus/protocol";

import type { LogFields, SessionLogger } from "./session-logger.js";

/** Fixed identifiers for tests. */
export const TEST_SESSION_ID = SessionIdSchema.parse("123e4567-e89b-42d3-a456-426614174000");
export const TEST_CLIENT_ID = ClientIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
export const TEST_DEVICE_INSTANCE_ID = DeviceInstanceIdSchema.parse(
  "323e4567-e89b-82d3-a456-426614174002",
);
export const TEST_SESSION_CODE = SessionCodeSchema.parse("AB3K9Q");

/** A snapshot as it arrives on the wire (plain data), with the given `seq`. */
export function snapshotWire(seq: number): Record<string, unknown> {
  return {
    seq,
    sessionTimeMs: 12_500,
    rhythm: {
      id: "sinus",
      category: "perfusing",
      generator: {
        id: "beat-template",
        params: { variability: 0.03, ectopy: false, template: "normal" },
      },
      rateBpm: 80,
      amplitudeMv: 1,
      seed: 1_234_567_890,
      startedAtMs: 12_000,
      shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 80, qrsMs: 90, pulseless: false },
    },
    vitals: {
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 16,
      temperatureC: 36.8,
      perfusionIndex: 4.5,
      cohb: 1,
      methb: 0.5,
    },
    attachments: {
      pads: true,
      spo2Probe: true,
      nibpCuff: false,
      co2Line: true,
      tempProbe: false,
      ecgLeads: { set: "limb5", off: [] },
    },
    flags: {
      cprInProgress: false,
      cprQuality: 0,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
      pulsePresent: true,
      pacingCaptured: false,
    },
    pacingResponse: {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
    ecgPathology: NO_ECG_PATHOLOGY,
    respiration: { seed: 987_654_321, startedAtMs: 4_000 },
  };
}

/** A valid snapshot with the given `seq`. */
export function testSnapshot(seq: number): PatientSnapshot {
  return PatientSnapshotSchema.parse(snapshotWire(seq));
}

/** The session of the fixtures as the server describes it. */
export function testSessionInfo(): SessionInfo {
  return {
    sessionId: TEST_SESSION_ID,
    sessionCode: TEST_SESSION_CODE,
    status: "running",
    allowedDevices: ["monitor-l15", "monitor-c3"],
  };
}

/** A `session:state` payload as it arrives on the wire (plain data): a running session in preparation without devices. */
export function sessionStateWire(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    status: "running",
    run: {
      phase: "preparation",
      startedAtMs: null,
      endedAtMs: null,
      cycleStartedAtMs: null,
      paused: false,
      pausedTotalMs: 0,
      pauseStartedAtMs: null,
    },
    devices: [],
    nextAnalysisOverride: "auto",
    checklistId: null,
    defaultSetupProfiles: {},
    scenario: null,
    ...overrides,
  };
}

/** A successful device join acknowledgement as it arrives on the wire. */
export function joinAckWire(snapshotSeq: number, sessionTimeMs: number): Record<string, unknown> {
  return {
    ok: true,
    role: "device",
    session: testSessionInfo(),
    sessionTimeMs,
    snapshot: snapshotWire(snapshotSeq),
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  };
}

/** One entry of a {@link RecordingLogger}. */
export interface LogEntry {
  readonly message: string;
  readonly fields: LogFields;
}

/** A logger that keeps its entries, so tests can assert what was logged. */
export interface RecordingLogger extends SessionLogger {
  readonly entries: LogEntry[];
}

/** Creates a logger that records its entries. */
export function createRecordingLogger(): RecordingLogger {
  const entries: LogEntry[] = [];
  return {
    entries,
    warn(message: string, fields?: LogFields): void {
      entries.push({ message, fields: fields ?? {} });
    },
  };
}
