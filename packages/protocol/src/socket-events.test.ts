import { describe, expect, expectTypeOf, it } from "vitest";

import { monitorL15FactoryProfile } from "./devices/index.js";
import { deviceActionInputs, snapshotInput } from "./fixtures.test-support.js";
import { SessionTimeMsSchema } from "./identifiers.js";
import { SOCKET_EVENTS } from "./socket-events.js";

import type { DeviceAction } from "./device-action.js";
import type { DeviceCommand } from "./device-command.js";
import type { DeviceStatusEnvelope } from "./device-status.js";
import type { AckFailure } from "./errors.js";
import type { EventLogEntry } from "./event-log.js";
import type { InstructorCommand } from "./instructor-command.js";
import type { PatientSnapshot } from "./patient-snapshot.js";
import type { ScenarioProgress } from "./scenario-progress.js";
import type { SessionJoin, SessionJoinAckResult } from "./session-join.js";
import type { SessionState } from "./session.js";
import type { ClientToServerEvents, ServerToClientEvents } from "./socket-events.js";
import type { TimeSyncAck, TimeSyncRequest } from "./time-sync.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const CLIENT_ID = "323e4567-e89b-42d3-a456-426614174002";

const session = {
  sessionId: SESSION_ID,
  sessionCode: "K7M2QX",
  status: "running",
  allowedDevices: ["monitor-l15"],
};

describe("SOCKET_EVENTS", () => {
  it("defines exactly the events of protocol.md", () => {
    expect(Object.keys(SOCKET_EVENTS.clientToServer)).toEqual([
      "session:join",
      "time:sync",
      "device:action",
      "device:status",
      "device:event",
      "instructor:command",
      "instructor:locale",
    ]);
    expect(Object.keys(SOCKET_EVENTS.serverToClient)).toEqual([
      "patient:snapshot",
      "session:state",
      "device:status",
      "event:logged",
      "scenario:progress",
      "device:command",
      "device:conditions",
      "patient:trends",
      "device:removed",
      "shock:state",
    ]);
  });

  it("session:join maps to the join payload and a join ack", () => {
    const event = SOCKET_EVENTS.clientToServer["session:join"];
    const join = {
      protocolVersion: 1,
      role: "device",
      sessionCode: "K7M2QX",
      deviceId: "monitor-l15",
      clientId: CLIENT_ID,
    };

    expect(event.payload.safeParse(join).success).toBe(true);
    expect(event.payload.safeParse({ ...join, role: "observer" }).success).toBe(false);
    expect(
      event.ack.safeParse({
        ok: true,
        role: "device",
        session,
        sessionTimeMs: 10,
        snapshot: snapshotInput(),
        deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
      }).success,
    ).toBe(true);
    expect(
      event.ack.safeParse({
        ok: true,
        role: "instructor",
        session,
        sessionTimeMs: 10,
        snapshot: snapshotInput(),
      }).success,
    ).toBe(true);
    expect(event.ack.safeParse({ ok: false, error: "protocolMismatch" }).success).toBe(true);
    expect(event.ack.safeParse({ ok: true, session }).success).toBe(false);
  });

  it("SL-06 instructor:locale takes one language of TEXT_LOCALES and is acknowledged", () => {
    const event = SOCKET_EVENTS.clientToServer["instructor:locale"];

    expect(event.payload.safeParse({ locale: "cs" }).success).toBe(true);
    expect(event.payload.safeParse({ locale: "en" }).success).toBe(true);
    expect(event.payload.safeParse({ locale: "uk" }).success).toBe(true);
    expect(event.payload.safeParse({ locale: "ua" }).success).toBe(false);
    expect(event.payload.safeParse({ locale: "de" }).success).toBe(false);
    expect(event.payload.safeParse({}).success).toBe(false);
    expect(event.payload.safeParse({ locale: "cs", extra: 1 }).success).toBe(false);
    expect(event.ack.safeParse({ ok: true }).success).toBe(true);
    expect(event.ack.safeParse({ ok: false, error: "unauthorized" }).success).toBe(true);
  });

  it("time:sync maps to the time sync request and its ack", () => {
    const event = SOCKET_EVENTS.clientToServer["time:sync"];

    expect(event.payload.safeParse({ clientSentAt: 5 }).success).toBe(true);
    expect(event.payload.safeParse({}).success).toBe(false);
    expect(event.ack.safeParse({ ok: true, clientSentAt: 5, sessionTimeMs: 7 }).success).toBe(true);
    expect(event.ack.safeParse({ ok: false, error: "rateLimited" }).success).toBe(true);
    expect(event.ack.safeParse({ ok: true, clientSentAt: 5 }).success).toBe(false);
  });

  it("session:state is a server event without an acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["session:state"];

    expect(
      event.payload.safeParse({
        status: "paused",
        run: { phase: "running", startedAtMs: 5, endedAtMs: null, cycleStartedAtMs: 5 },
        devices: [],
        nextAnalysisOverride: "auto",
        checklistId: null,
        defaultSetupProfiles: {},
        scenario: null,
      }).success,
    ).toBe(true);
    expect(event.payload.safeParse({ status: "paused", devices: [] }).success).toBe(false);
    expect("ack" in event).toBe(false);
  });
});

describe("instructor state events", () => {
  it("device:conditions carries the conditions envelope and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["device:conditions"];
    const envelope = {
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: { well1: 50, auxPower: true },
    };

    expect(event.payload.safeParse(envelope).success).toBe(true);
    expect(event.payload.safeParse({ ...envelope, conditions: { well1: 101 } }).success).toBe(
      false,
    );
    expect("ack" in event).toBe(false);
  });

  it("patient:trends carries the trends and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["patient:trends"];

    expect(
      event.payload.safeParse({ trends: [{ vital: "hr", to: 0, endsAtMs: 62_000 }] }).success,
    ).toBe(true);
    expect(event.payload.safeParse({ trends: [] }).success).toBe(true);
    expect(event.payload.safeParse({}).success).toBe(false);
    expect("ack" in event).toBe(false);
  });

  it("SO-04 shock:state carries the armed outcome and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["shock:state"];

    expect(event.payload.safeParse({ nextOutcome: null }).success).toBe(true);
    expect(
      event.payload.safeParse({ nextOutcome: { kind: "preset", presetId: "rosc" } }).success,
    ).toBe(true);
    expect(event.payload.safeParse({}).success).toBe(false);
    expect(event.payload.safeParse({ nextOutcome: { kind: "card" } }).success).toBe(false);
    expect(event.payload.safeParse({ nextOutcome: null, extra: 1 }).success).toBe(false);
    expect("ack" in event).toBe(false);
  });

  it("device:removed carries the instance and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["device:removed"];

    expect(event.payload.safeParse({ deviceInstanceId: INSTANCE_ID }).success).toBe(true);
    expect(event.payload.safeParse({}).success).toBe(false);
    expect(event.payload.safeParse({ deviceInstanceId: "not-a-uuid" }).success).toBe(false);
    expect(event.payload.safeParse({ deviceInstanceId: INSTANCE_ID, extra: 1 }).success).toBe(
      false,
    );
    expect("ack" in event).toBe(false);
  });
});

describe("Socket.IO event interfaces", () => {
  it("ClientToServerEvents are derived from the payload and ack schemas", () => {
    expectTypeOf<
      Parameters<ClientToServerEvents["session:join"]>[0]
    >().toEqualTypeOf<SessionJoin>();
    expectTypeOf<
      Parameters<ClientToServerEvents["time:sync"]>[0]
    >().toEqualTypeOf<TimeSyncRequest>();
    expectTypeOf<
      Parameters<Parameters<ClientToServerEvents["session:join"]>[1]>[0]
    >().toEqualTypeOf<SessionJoinAckResult>();
  });

  it("an acknowledged event handler receives the ack callback", () => {
    const received: TimeSyncAck[] = [];
    const handler: ClientToServerEvents["time:sync"] = (request, ack) => {
      ack({ ok: false, error: "internal" });
      received.push({
        clientSentAt: request.clientSentAt,
        sessionTimeMs: SessionTimeMsSchema.parse(0),
      });
    };

    handler({ clientSentAt: 1 }, (result) => {
      expect(result.ok).toBe(false);
    });

    expect(received).toHaveLength(1);
  });

  it("ServerToClientEvents are derived from the payload schemas", () => {
    expectTypeOf<
      Parameters<ServerToClientEvents["session:state"]>[0]
    >().toEqualTypeOf<SessionState>();
    expectTypeOf<Parameters<ServerToClientEvents["session:state"]>["length"]>().toEqualTypeOf<1>();
  });
});

interface EmptyAckSuccess {
  ok: true;
}

const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";

const statusEnvelope = {
  deviceInstanceId: INSTANCE_ID,
  deviceId: "monitor-l15",
  status: { powered: true, setupProfileId: "factory" },
};
const logEntry = {
  seq: 7,
  sessionTimeMs: 61_000,
  source: "device",
  type: "defibrillate",
  deviceInstanceId: INSTANCE_ID,
  payload: { energyJ: 200, synchronized: false, shockNumber: 1, at: 61_000 },
};

describe("domain socket events", () => {
  it.each([
    ["device:action", SOCKET_EVENTS.clientToServer["device:action"]],
    ["device:status", SOCKET_EVENTS.clientToServer["device:status"]],
    ["device:event", SOCKET_EVENTS.clientToServer["device:event"]],
    ["instructor:command", SOCKET_EVENTS.clientToServer["instructor:command"]],
  ] as const)("%s from a client is acknowledged with ok or a failure", (_name, event) => {
    expect(event.ack.safeParse({ ok: true }).success).toBe(true);
    expect(event.ack.safeParse({ ok: false, error: "unauthorized" }).success).toBe(true);
    expect(event.ack.safeParse({ ok: true, extra: 1 }).success).toBe(false);
    expect(event.ack.safeParse({ ok: false, error: "nope" }).success).toBe(false);
  });

  it("device:action carries a device action", () => {
    const event = SOCKET_EVENTS.clientToServer["device:action"];
    const [action] = deviceActionInputs();

    expect(event.payload.safeParse(action).success).toBe(true);
    expect(event.payload.safeParse({ type: "defibrillate" }).success).toBe(false);
    expect(event.payload.safeParse({ type: "setRhythm", rhythmId: "sinus" }).success).toBe(false);
  });

  it("instructor:command carries an instructor command", () => {
    const event = SOCKET_EVENTS.clientToServer["instructor:command"];

    expect(event.payload.safeParse({ type: "endSession" }).success).toBe(true);
    expect(event.payload.safeParse({ type: "powerChanged", on: true, at: 1 }).success).toBe(false);
  });

  it("device:status and device:event from a device carry an envelope and a log entry", () => {
    expect(
      SOCKET_EVENTS.clientToServer["device:status"].payload.safeParse(statusEnvelope).success,
    ).toBe(true);
    expect(
      SOCKET_EVENTS.clientToServer["device:status"].payload.safeParse({
        ...statusEnvelope,
        status: { powered: 1 },
      }).success,
    ).toBe(false);
    expect(SOCKET_EVENTS.clientToServer["device:event"].payload.safeParse(logEntry).success).toBe(
      true,
    );
    expect(
      SOCKET_EVENTS.clientToServer["device:event"].payload.safeParse({ ...logEntry, seq: -1 })
        .success,
    ).toBe(false);
  });

  it("patient:snapshot carries a snapshot and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["patient:snapshot"];

    expect(event.payload.safeParse(snapshotInput()).success).toBe(true);
    expect(event.payload.safeParse({ ...snapshotInput(), seq: -1 }).success).toBe(false);
    expect("ack" in event).toBe(false);
  });

  it("device:status and event:logged to instructors carry an envelope and a log entry", () => {
    expect(
      SOCKET_EVENTS.serverToClient["device:status"].payload.safeParse(statusEnvelope).success,
    ).toBe(true);
    expect(SOCKET_EVENTS.serverToClient["event:logged"].payload.safeParse(logEntry).success).toBe(
      true,
    );
    expect(SOCKET_EVENTS.serverToClient["event:logged"].payload.safeParse({}).success).toBe(false);
  });

  it("scenario:progress carries the progress view and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["scenario:progress"];

    expect("ack" in event).toBe(false);
    expect(event.payload.safeParse({}).success).toBe(false);
    expect(Object.keys(SOCKET_EVENTS.serverToClient)).not.toContain("scenario:prompt");
  });

  it("device:command carries a device command and has no acknowledgement", () => {
    const event = SOCKET_EVENTS.serverToClient["device:command"];

    expect(event.payload.safeParse({ type: "setAuxPower", on: true }).success).toBe(true);
    expect(
      event.payload.safeParse({ type: "setBattery", well: 2, levelPercent: "absent" }).success,
    ).toBe(true);
    expect(event.payload.safeParse({ type: "setAuxPower" }).success).toBe(false);
    expect(event.payload.safeParse({ type: "endSession" }).success).toBe(false);
    expect(
      event.payload.safeParse({
        type: "applySetupProfile",
        profileId: "factory",
        profile: monitorL15FactoryProfile,
      }).success,
    ).toBe(true);
    expect("ack" in event).toBe(false);
  });

  it("the device:command listener receives a DeviceCommand", () => {
    expectTypeOf<
      Parameters<ServerToClientEvents["device:command"]>[0]
    >().toEqualTypeOf<DeviceCommand>();
    expectTypeOf<Parameters<ServerToClientEvents["device:command"]>["length"]>().toEqualTypeOf<1>();
  });

  it("the event interfaces are derived for the domain events", () => {
    expectTypeOf<
      Parameters<ClientToServerEvents["device:action"]>[0]
    >().toEqualTypeOf<DeviceAction>();
    expectTypeOf<
      Parameters<ClientToServerEvents["instructor:command"]>[0]
    >().toEqualTypeOf<InstructorCommand>();
    expectTypeOf<
      Parameters<ClientToServerEvents["device:event"]>[0]
    >().toEqualTypeOf<EventLogEntry>();
    expectTypeOf<
      Parameters<Parameters<ClientToServerEvents["device:action"]>[1]>[0]
    >().toEqualTypeOf<AckFailure | EmptyAckSuccess>();
    expectTypeOf<
      Parameters<ServerToClientEvents["patient:snapshot"]>[0]
    >().toEqualTypeOf<PatientSnapshot>();
    expectTypeOf<
      Parameters<ServerToClientEvents["device:status"]>[0]
    >().toEqualTypeOf<DeviceStatusEnvelope>();
    expectTypeOf<
      Parameters<ServerToClientEvents["event:logged"]>[0]
    >().toEqualTypeOf<EventLogEntry>();
    expectTypeOf<
      Parameters<ServerToClientEvents["scenario:progress"]>[0]
    >().toEqualTypeOf<ScenarioProgress>();
  });
});
