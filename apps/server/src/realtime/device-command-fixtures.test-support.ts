import { ClientIdSchema, AnyDeviceCommandSchema } from "@openresus/protocol";
import type { CreateSessionResponse, DeviceCommand, DeviceInstanceId } from "@openresus/protocol";

import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  TEST_DEVICE_ID,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

/** A third simulated browser tab (the first two are in {@link ./fixtures.js}). */
export const THIRD_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000003");

/** A session with two devices and an instructor, all joined (tests only). */
export interface DeviceRoom {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly first: TestClient;
  readonly second: TestClient;
  readonly instructor: TestClient;
  readonly firstId: DeviceInstanceId;
  readonly secondId: DeviceInstanceId;
}

/**
 * Starts a server and joins two devices and an instructor. The instructor has set nothing, so a
 * joining device gets no `device:command`.
 *
 * @param open - The list the caller closes after each test.
 * @returns The room.
 */
export async function setupDeviceRoom(open: GatewayHarness[]): Promise<DeviceRoom> {
  const harness = await startGatewayServer();
  open.push(harness);
  const session = await harness.createSession();
  const first = await harness.joinDevice(session, FIRST_CLIENT_ID);
  const second = await harness.joinDevice(session, SECOND_CLIENT_ID);
  const instructor = await harness.joinInstructor(session);
  return {
    harness,
    session,
    first,
    second,
    instructor,
    firstId: deriveDeviceInstanceId(session.sessionId, FIRST_CLIENT_ID, TEST_DEVICE_ID),
    secondId: deriveDeviceInstanceId(session.sessionId, SECOND_CLIENT_ID, TEST_DEVICE_ID),
  };
}

/**
 * The device commands a client has received so far, parsed with the protocol schema.
 *
 * @param client - A joined test client.
 * @returns The commands, oldest first.
 */
export function commandsOf(client: TestClient): readonly DeviceCommand[] {
  return client.payloads("device:command").map((payload) => AnyDeviceCommandSchema.parse(payload));
}
