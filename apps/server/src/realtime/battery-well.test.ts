import { afterEach, describe, expect, it } from "vitest";

import { DeviceConditionsEnvelopeSchema } from "@openresus/protocol";
import type { CreateSessionResponse, DeviceId } from "@openresus/protocol";

import { commandsOf } from "./device-command-fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import { FIRST_CLIENT_ID, SECOND_CLIENT_ID, startGatewayServer } from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

interface Room {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly instructor: TestClient;
  readonly l15: TestClient;
  readonly c3: TestClient;
}

/** A session that allows both models; the two devices are not both monitors of the session, which the command does not care about. */
async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-c3"]);
  const l15 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-l15");
  const c3 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-c3");
  const instructor = await harness.joinInstructor(session);
  return { harness, session, instructor, l15, c3 };
}

function instanceOf(room: Room, deviceId: DeviceId): string {
  const clientId = deviceId === "monitor-l15" ? FIRST_CLIENT_ID : SECOND_CLIENT_ID;
  return deriveDeviceInstanceId(room.session.sessionId, clientId, deviceId);
}

function setBattery(
  room: Room,
  deviceId: DeviceId,
  well: number,
  levelPercent: unknown,
): Promise<unknown> {
  return room.instructor.request("instructor:command", {
    type: "setBattery",
    deviceInstanceId: instanceOf(room, deviceId),
    well,
    levelPercent,
  });
}

function loggedTypes(room: Room): readonly string[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId).map((e) => e.type);
}

describe("setBattery names the slot of the model of the device (CP-04)", () => {
  it.each([1, 2, 3])("CP-04 sends well %s to a MonitorC3", async (well) => {
    const room = await setup();

    expect(await setBattery(room, "monitor-c3", well, 55)).toEqual({ ok: true });

    expect(await room.c3.next("device:command")).toEqual({
      type: "setBattery",
      well,
      levelPercent: 55,
    });
  });

  it("CP-04 keeps the level of slot 3 as the conditions of the MonitorC3 and tells the instructors", async () => {
    const room = await setup();
    await room.instructor.roundTrip();
    room.instructor.skipReceived("device:conditions");

    await setBattery(room, "monitor-c3", 3, "absent");

    const envelope = DeviceConditionsEnvelopeSchema.parse(
      await room.instructor.next("device:conditions"),
    );
    expect(envelope).toEqual({
      deviceInstanceId: instanceOf(room, "monitor-c3"),
      deviceId: "monitor-c3",
      conditions: { slot3: "absent" },
    });
  });

  it("CP-04 replays slot 3 to a MonitorC3 that joins later", async () => {
    const room = await setup();
    await setBattery(room, "monitor-c3", 3, 12);
    await setBattery(room, "monitor-c3", 1, 80);

    const rejoined = await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-c3");

    await rejoined.roundTrip();
    expect(commandsOf(rejoined)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 80 },
      { type: "setBattery", well: 3, levelPercent: 12 },
    ]);
  });

  it.each([1, 2])("CP-04 accepts well %s for a MonitorL15", async (well) => {
    const room = await setup();

    expect(await setBattery(room, "monitor-l15", well, 40)).toEqual({ ok: true });

    expect(await room.l15.next("device:command")).toEqual({
      type: "setBattery",
      well,
      levelPercent: 40,
    });
  });

  it("CP-04 refuses well 3 for a MonitorL15 with invalidPayload before routing", async () => {
    const room = await setup();
    const before = loggedTypes(room);
    await room.instructor.roundTrip();
    const conditionsBefore = room.instructor.payloads("device:conditions").length;

    expect(await setBattery(room, "monitor-l15", 3, 40)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });

    await room.l15.roundTrip();
    await room.instructor.roundTrip();
    expect(commandsOf(room.l15)).toEqual([]);
    expect(room.instructor.payloads("device:conditions")).toHaveLength(conditionsBefore);
    expect(loggedTypes(room)).toEqual(before);
  });

  it("CP-04 refuses well 4, which the schema does not know, and well 0", async () => {
    const room = await setup();

    expect(await setBattery(room, "monitor-c3", 4, 40)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(await setBattery(room, "monitor-c3", 0, 40)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });

  it("CP-04 still answers notFound for a device the session does not have, before the well", async () => {
    const room = await setup();

    const ack = await room.instructor.request("instructor:command", {
      type: "setBattery",
      deviceInstanceId: "00000009-0000-4000-8000-000000000009",
      well: 3,
      levelPercent: 40,
    });

    expect(ack).toMatchObject({ ok: false, error: "notFound" });
  });
});
