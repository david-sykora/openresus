import { describe, expect, it } from "vitest";

import {
  DeviceActionSchema,
  DeviceInstanceIdSchema,
  EventLogEntrySchema,
  InstructorCommandSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";

import {
  deviceActionEntry,
  instructorCommandEntry,
  pacingCaptureChangedEntry,
  sessionEndedEntry,
  sessionStartedEntry,
} from "./event-entry.js";
import { GatewayError } from "./gateway-error.js";

const AT = SessionTimeMsSchema.parse(1500);
const INSTANCE = DeviceInstanceIdSchema.parse("00000002-0000-4000-8000-000000000001");

describe("deviceActionEntry", () => {
  it("uses the action's type and fields, the source device and the sending instance", () => {
    const action = DeviceActionSchema.parse({ type: "powerChanged", on: true, at: 1000 });
    const entry = deviceActionEntry({ sessionTimeMs: AT, deviceInstanceId: INSTANCE }, action);
    expect(entry).toEqual({
      seq: 0,
      sessionTimeMs: 1500,
      source: "device",
      type: "powerChanged",
      deviceInstanceId: INSTANCE,
      payload: { on: true, at: 1000 },
    });
    expect(EventLogEntrySchema.safeParse(entry).success).toBe(true);
  });

  it("throws GatewayError when the entry would be invalid (a bug of the caller)", () => {
    const action = DeviceActionSchema.parse({ type: "powerChanged", on: true, at: 1000 });
    // A negative session time cannot be built with the branded type; call as untyped code would.
    const call = (): unknown =>
      Reflect.apply(deviceActionEntry, undefined, [{ sessionTimeMs: -1 }, action]);
    expect(call).toThrow(GatewayError);
    expect(call).toThrow(/Invalid powerChanged log entry/u);
  });
});

describe("instructorCommandEntry", () => {
  it("uses the command's type and fields and the source instructor, without a device", () => {
    const command = InstructorCommandSchema.parse({ type: "setFlags", flags: { motion: true } });
    expect(instructorCommandEntry({ sessionTimeMs: AT }, command)).toEqual({
      seq: 0,
      sessionTimeMs: 1500,
      source: "instructor",
      type: "setFlags",
      payload: { flags: { motion: true } },
    });
  });

  it("keeps the nested type of an attachment command in its payload", () => {
    const command = InstructorCommandSchema.parse({
      type: "setAttachment",
      attachment: "pads",
      value: true,
    });
    expect(instructorCommandEntry({ sessionTimeMs: AT }, command).payload).toEqual({
      attachment: "pads",
      value: true,
    });
  });
});

describe("sessionEndedEntry", () => {
  it("has the source server and an empty payload", () => {
    expect(sessionEndedEntry(AT)).toEqual({
      seq: 0,
      sessionTimeMs: 1500,
      source: "server",
      type: "sessionEnded",
      payload: {},
    });
  });
});

describe("sessionStartedEntry", () => {
  it("has the source server and an empty payload", () => {
    expect(sessionStartedEntry(AT)).toEqual({
      seq: 0,
      sessionTimeMs: 1500,
      source: "server",
      type: "sessionStarted",
      payload: {},
    });
  });
});

describe("pacingCaptureChangedEntry", () => {
  it("has the source server and the device, captured and mechanical in the payload", () => {
    expect(
      pacingCaptureChangedEntry(AT, {
        deviceInstanceId: INSTANCE,
        captured: true,
        mechanical: false,
      }),
    ).toEqual({
      seq: 0,
      sessionTimeMs: 1500,
      source: "server",
      type: "pacingCaptureChanged",
      payload: { deviceInstanceId: INSTANCE, captured: true, mechanical: false },
    });
  });
});
