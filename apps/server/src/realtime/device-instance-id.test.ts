import { describe, expect, it } from "vitest";

import { ClientIdSchema, DeviceInstanceIdSchema, SessionIdSchema } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";

const SESSION = SessionIdSchema.parse("00000001-0000-4000-8000-000000000001");
const OTHER_SESSION = SessionIdSchema.parse("00000001-0000-4000-8000-000000000002");
const CLIENT = ClientIdSchema.parse("00000004-0000-4000-8000-000000000001");
const OTHER_CLIENT = ClientIdSchema.parse("00000004-0000-4000-8000-000000000002");

describe("deriveDeviceInstanceId", () => {
  it("gives the same id for the same session, client and device", () => {
    expect(deriveDeviceInstanceId(SESSION, CLIENT, FIXTURE_DEVICE_ID)).toBe(
      deriveDeviceInstanceId(SESSION, CLIENT, FIXTURE_DEVICE_ID),
    );
  });

  it("gives another id for another session or another client", () => {
    const base = deriveDeviceInstanceId(SESSION, CLIENT, FIXTURE_DEVICE_ID);
    expect(deriveDeviceInstanceId(OTHER_SESSION, CLIENT, FIXTURE_DEVICE_ID)).not.toBe(base);
    expect(deriveDeviceInstanceId(SESSION, OTHER_CLIENT, FIXTURE_DEVICE_ID)).not.toBe(base);
  });

  it("is a valid device instance id with the version 8 and variant markers", () => {
    const id = deriveDeviceInstanceId(SESSION, CLIENT, FIXTURE_DEVICE_ID);
    expect(DeviceInstanceIdSchema.safeParse(id).success).toBe(true);
    expect(id.charAt(14)).toBe("8");
    expect("89ab").toContain(id.charAt(19));
  });

  it("does not contain the client id or the session id", () => {
    const id = deriveDeviceInstanceId(SESSION, CLIENT, FIXTURE_DEVICE_ID);
    expect(id).not.toContain(CLIENT);
    expect(id).not.toBe(SESSION);
  });
});
