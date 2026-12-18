import { describe, expect, it } from "vitest";

import { snapshotInput } from "./fixtures.test-support.js";
import {
  DeviceJoinAckSchema,
  DeviceJoinSchema,
  InstructorJoinAckSchema,
  InstructorJoinSchema,
  SessionJoinAckResultSchema,
  SessionJoinAckSchema,
  SessionJoinSchema,
} from "./session-join.js";

import type { SessionJoin, SessionJoinAck } from "./session-join.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";
const CLIENT_ID = "323e4567-e89b-42d3-a456-426614174002";
const TOKEN = "B".repeat(43);

const deviceJoin = {
  protocolVersion: 1,
  role: "device",
  sessionCode: "K7M2QX",
  deviceId: "monitor-l15",
  clientId: CLIENT_ID,
};
const instructorJoin = {
  protocolVersion: 1,
  role: "instructor",
  sessionId: SESSION_ID,
  instructorToken: TOKEN,
};

function describeJoin(join: SessionJoin): string {
  switch (join.role) {
    case "device":
      return `device ${join.sessionCode}`;
    case "instructor":
      return `instructor ${join.sessionId}`;
  }
}

describe("SessionJoinSchema", () => {
  it("accepts a device join", () => {
    expect(SessionJoinSchema.parse(deviceJoin)).toEqual(deviceJoin);
    expect(DeviceJoinSchema.parse(deviceJoin)).toEqual(deviceJoin);
  });

  it("accepts an instructor join", () => {
    expect(SessionJoinSchema.parse(instructorJoin)).toEqual(instructorJoin);
    expect(InstructorJoinSchema.parse(instructorJoin)).toEqual(instructorJoin);
  });

  it.each(["en", "cs", "uk"])("SL-06 accepts the language %s in an instructor join", (locale) => {
    expect(InstructorJoinSchema.parse({ ...instructorJoin, locale })).toEqual({
      ...instructorJoin,
      locale,
    });
  });

  it.each(["de", "EN", "ua", "", null, 1])(
    "SL-06 rejects the language %j in an instructor join",
    (locale) => {
      expect(InstructorJoinSchema.safeParse({ ...instructorJoin, locale }).success).toBe(false);
    },
  );

  it("SL-06 does not take a language in a device join", () => {
    expect(DeviceJoinSchema.safeParse({ ...deviceJoin, locale: "en" }).success).toBe(false);
  });

  it("narrows on the role", () => {
    expect(describeJoin(SessionJoinSchema.parse(deviceJoin))).toBe("device K7M2QX");
    expect(describeJoin(SessionJoinSchema.parse(instructorJoin))).toBe(`instructor ${SESSION_ID}`);
  });

  it("accepts another protocol version so the server can answer protocolMismatch", () => {
    expect(SessionJoinSchema.safeParse({ ...deviceJoin, protocolVersion: 99 }).success).toBe(true);
  });

  it.each([
    ["an unknown role", { ...deviceJoin, role: "observer" }],
    ["a missing role", { ...deviceJoin, role: undefined }],
    ["a missing protocol version", { ...deviceJoin, protocolVersion: undefined }],
    ["protocol version 0", { ...deviceJoin, protocolVersion: 0 }],
    ["a device join without a session code", { ...deviceJoin, sessionCode: undefined }],
    ["a device join with an invalid session code", { ...deviceJoin, sessionCode: "ABC" }],
    ["a device join with an unknown device", { ...deviceJoin, deviceId: "monitor-x9" }],
    ["a device join without a client id", { ...deviceJoin, clientId: undefined }],
    ["a device join with a session id", { ...deviceJoin, sessionId: SESSION_ID }],
    ["a device join with a token", { ...deviceJoin, instructorToken: TOKEN }],
    ["an instructor join without a token", { ...instructorJoin, instructorToken: undefined }],
    ["an instructor join with a short token", { ...instructorJoin, instructorToken: "short" }],
    ["an instructor join without a session id", { ...instructorJoin, sessionId: undefined }],
    ["an instructor join with a session code", { ...instructorJoin, sessionCode: "K7M2QX" }],
    ["an instructor join with a client id", { ...instructorJoin, clientId: CLIENT_ID }],
    ["null", null],
    ["a string", "device"],
  ])("rejects %s", (_label, value) => {
    expect(SessionJoinSchema.safeParse(value).success).toBe(false);
  });
});

describe("SessionJoinAckSchema", () => {
  const session = {
    sessionId: SESSION_ID,
    sessionCode: "K7M2QX",
    status: "running",
    allowedDevices: ["monitor-l15"],
  };
  const deviceAck = {
    role: "device",
    session,
    sessionTimeMs: 12_345,
    snapshot: snapshotInput(),
    deviceInstanceId: INSTANCE_ID,
  };
  const instructorAck = {
    role: "instructor",
    session,
    sessionTimeMs: 12_345,
    snapshot: snapshotInput(),
  };

  it("accepts a device ack with the assigned deviceInstanceId and the snapshot", () => {
    expect(SessionJoinAckSchema.parse(deviceAck)).toEqual(deviceAck);
    expect(DeviceJoinAckSchema.parse(deviceAck)).toEqual(deviceAck);
  });

  it("accepts an instructor ack with the snapshot and without a deviceInstanceId", () => {
    expect(SessionJoinAckSchema.parse(instructorAck)).toEqual(instructorAck);
    expect(InstructorJoinAckSchema.parse(instructorAck)).toEqual(instructorAck);
  });

  it("accepts session time 0", () => {
    expect(SessionJoinAckSchema.parse({ ...instructorAck, sessionTimeMs: 0 }).sessionTimeMs).toBe(
      0,
    );
  });

  it("narrows the ack on the role", () => {
    const ack: SessionJoinAck = SessionJoinAckSchema.parse(deviceAck);

    expect(ack.role === "device" ? ack.deviceInstanceId : undefined).toBe(INSTANCE_ID);
  });

  it.each([
    ["a device ack without a deviceInstanceId", { ...deviceAck, deviceInstanceId: undefined }],
    ["a device ack with an invalid deviceInstanceId", { ...deviceAck, deviceInstanceId: "1" }],
    [
      "an instructor ack with a deviceInstanceId",
      { ...instructorAck, deviceInstanceId: INSTANCE_ID },
    ],
    ["an unknown role", { ...instructorAck, role: "observer" }],
    ["a missing role", { session, sessionTimeMs: 1, snapshot: snapshotInput() }],
    ["a missing session", { role: "instructor", sessionTimeMs: 1, snapshot: snapshotInput() }],
    ["a missing session time", { role: "instructor", session, snapshot: snapshotInput() }],
    ["a device ack without a snapshot", { ...deviceAck, snapshot: undefined }],
    ["an instructor ack without a snapshot", { ...instructorAck, snapshot: undefined }],
    [
      "an ack with an invalid snapshot",
      { ...instructorAck, snapshot: { ...snapshotInput(), seq: -1 } },
    ],
    ["a negative session time", { ...instructorAck, sessionTimeMs: -1 }],
    ["invalid session info", { ...instructorAck, session: { ...session, status: "open" } }],
    ["an unknown field", { ...instructorAck, extra: true }],
  ])("rejects %s", (_label, value) => {
    expect(SessionJoinAckSchema.safeParse(value).success).toBe(false);
  });
});

describe("SessionJoinAckResultSchema", () => {
  const session = {
    sessionId: SESSION_ID,
    sessionCode: "K7M2QX",
    status: "idle",
    allowedDevices: ["monitor-l15"],
  };
  const deviceResult = {
    ok: true,
    role: "device",
    session,
    sessionTimeMs: 5,
    snapshot: snapshotInput(),
    deviceInstanceId: INSTANCE_ID,
  };
  const instructorResult = {
    ok: true,
    role: "instructor",
    session,
    sessionTimeMs: 5,
    snapshot: snapshotInput(),
  };

  it("accepts a device success, an instructor success and a failure", () => {
    expect(SessionJoinAckResultSchema.parse(deviceResult)).toEqual(deviceResult);
    expect(SessionJoinAckResultSchema.parse(instructorResult)).toEqual(instructorResult);
    expect(
      SessionJoinAckResultSchema.parse({ ok: false, error: "protocolMismatch", message: "v2" }),
    ).toEqual({ ok: false, error: "protocolMismatch", message: "v2" });
  });

  it.each([
    ["a success without ok", { ...instructorResult, ok: undefined }],
    [
      "a device success without a deviceInstanceId",
      { ...deviceResult, deviceInstanceId: undefined },
    ],
    [
      "an instructor success with a deviceInstanceId",
      { ...instructorResult, deviceInstanceId: INSTANCE_ID },
    ],
    [
      "a success without a role",
      { ok: true, session, sessionTimeMs: 5, snapshot: snapshotInput() },
    ],
    ["a success without a snapshot", { ...instructorResult, snapshot: undefined }],
    ["a success with an invalid snapshot", { ...deviceResult, snapshot: { seq: 1 } }],
    ["a failure with an unknown code", { ok: false, error: "nope" }],
    ["a failure carrying a role", { ok: false, error: "internal", role: "device" }],
    ["an unknown field", { ...deviceResult, extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(SessionJoinAckResultSchema.safeParse(value).success).toBe(false);
  });
});
