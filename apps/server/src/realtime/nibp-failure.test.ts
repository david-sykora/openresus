import { afterEach, describe, expect, it } from "vitest";

import { DeviceConditionsEnvelopeSchema, EventLogEntrySchema } from "@openresus/protocol";
import type { DeviceConditionsEnvelope } from "@openresus/protocol";

import { commandsOf, setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { FIRST_CLIENT_ID, TEST_DEVICE_ID } from "./fixtures.test-support.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

function command(room: DeviceRoom, payload: object): Promise<unknown> {
  return room.instructor.request("instructor:command", payload);
}

function arm(
  room: DeviceRoom,
  kind: string | null,
  which: "first" | "second" = "first",
): Promise<unknown> {
  const deviceInstanceId = which === "first" ? room.firstId : room.secondId;
  return command(room, { type: "setNextNibpFailure", deviceInstanceId, kind });
}

function conditionsSent(client: TestClient): readonly DeviceConditionsEnvelope[] {
  return client.payloads("device:conditions").map((p) => DeviceConditionsEnvelopeSchema.parse(p));
}

function failed(kind: string, at = 5000): object {
  return { type: "nibpFailed", kind, at };
}

/** Lets everything the server sent so far arrive; returns how many `device:conditions` the instructor has had. */
async function settle(room: DeviceRoom): Promise<number> {
  await room.first.roundTrip();
  await room.second.roundTrip();
  await room.instructor.roundTrip();
  room.instructor.skipReceived("device:conditions");
  return room.instructor.payloads("device:conditions").length;
}

describe("arming the failure of the next NIBP measurement", () => {
  it("stores the kind for that device, sends the device command to it only and tells the instructors", async () => {
    const room = await setupDeviceRoom(OPEN);
    await settle(room);

    expect(await arm(room, "motion")).toEqual({ ok: true });

    expect(
      DeviceConditionsEnvelopeSchema.parse(await room.instructor.next("device:conditions")),
    ).toEqual({
      deviceInstanceId: room.firstId,
      deviceId: TEST_DEVICE_ID,
      conditions: { nextNibpFailure: "motion" },
    });
    await room.first.waitForCount("device:command", 1);
    await room.second.roundTrip();
    await room.instructor.roundTrip();
    expect(commandsOf(room.first)).toEqual([{ type: "setNextNibpFailure", kind: "motion" }]);
    expect(commandsOf(room.second)).toEqual([]);
    expect(room.instructor.payloads("device:command")).toEqual([]);
  });

  it.each(["weakPulse", "motion", "timeOut", "overpressure", "airLeak"])(
    "accepts the failure kind %s",
    async (kind) => {
      const room = await setupDeviceRoom(OPEN);

      expect(await arm(room, kind)).toEqual({ ok: true });
      await room.first.waitForCount("device:command", 1);

      expect(commandsOf(room.first)).toEqual([{ type: "setNextNibpFailure", kind }]);
    },
  );

  it("logs the command with its payload as an instructor entry", async () => {
    const room = await setupDeviceRoom(OPEN);
    const { sessionId } = room.session;

    await arm(room, "airLeak");

    const entry = room.harness.storage.eventLog.latestEntryOfType(sessionId, "setNextNibpFailure");
    expect(EventLogEntrySchema.parse(entry)).toMatchObject({
      source: "instructor",
      type: "setNextNibpFailure",
      payload: { deviceInstanceId: room.firstId, kind: "airLeak" },
    });
  });

  it("clears the armed failure with kind null, on the device and in the conditions", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "timeOut");
    await settle(room);

    expect(await arm(room, null)).toEqual({ ok: true });

    expect(
      DeviceConditionsEnvelopeSchema.parse(await room.instructor.next("device:conditions")),
    ).toMatchObject({ deviceInstanceId: room.firstId, conditions: {} });
    await room.first.waitForCount("device:command", 2);
    expect(commandsOf(room.first).at(-1)).toEqual({ type: "setNextNibpFailure", kind: null });
  });

  it("keeps the last kind when it is armed twice and keeps the devices apart", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await arm(room, "weakPulse");
    await arm(room, "overpressure", "second");
    await settle(room);

    const late = await room.harness.joinInstructor(room.session);
    const sent = conditionsSent(late);
    expect(sent.map((envelope) => envelope.conditions.nextNibpFailure).sort()).toEqual([
      "overpressure",
      "weakPulse",
    ]);
  });

  it("refuses an unknown device instance with notFound and changes nothing", async () => {
    const room = await setupDeviceRoom(OPEN);
    const baseline = await settle(room);
    const logBefore = room.harness.storage.eventLog.listBySession(room.session.sessionId);

    const result = await command(room, {
      type: "setNextNibpFailure",
      deviceInstanceId: "00000003-0000-4000-8000-0000000000ff",
      kind: "motion",
    });

    expect(result).toMatchObject({ ok: false, error: "notFound" });
    await room.first.roundTrip();
    await room.instructor.roundTrip();
    expect(commandsOf(room.first)).toEqual([]);
    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
    expect(room.harness.storage.eventLog.listBySession(room.session.sessionId)).toEqual(logBefore);
  });

  it("refuses a missing or invalid kind with invalidPayload", async () => {
    const room = await setupDeviceRoom(OPEN);
    const deviceInstanceId = room.firstId;

    for (const payload of [
      { type: "setNextNibpFailure", deviceInstanceId },
      { type: "setNextNibpFailure", deviceInstanceId, kind: "automatic" },
      { type: "setNextNibpFailure", kind: "motion" },
    ]) {
      expect(await command(room, payload)).toMatchObject({ ok: false, error: "invalidPayload" });
    }
  });

  it("refuses the command from a device with unauthorized", async () => {
    const room = await setupDeviceRoom(OPEN);

    const result = await room.first.request("instructor:command", {
      type: "setNextNibpFailure",
      deviceInstanceId: room.firstId,
      kind: "motion",
    });

    expect(result).toMatchObject({ ok: false, error: "unauthorized" });
  });

  it("gives a device that joins the armed failure with its other conditions, before the override", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room, {
      type: "setTherapyCable",
      deviceInstanceId: room.firstId,
      connected: false,
    });
    await arm(room, "weakPulse");
    await command(room, { type: "setNextAnalysisOverride", decision: "shock" });
    room.first.close();
    await room.first.closed();

    const again = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await again.waitForCount("device:command", 3);

    expect(commandsOf(again)).toEqual([
      { type: "setTherapyCable", connected: false },
      { type: "setNextNibpFailure", kind: "weakPulse" },
      { type: "setNextAnalysisOverride", decision: "shock" },
    ]);
  });

  it("replays nothing for a failure that was cleared, and nothing for another device", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await arm(room, null);
    await arm(room, "airLeak", "second");
    room.first.close();
    await room.first.closed();

    const again = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await again.roundTrip();

    expect(commandsOf(again)).toEqual([]);
  });

  it("gives a joining instructor the armed failure in the conditions of that device", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "overpressure");

    const late = await room.harness.joinInstructor(room.session);
    await late.waitForCount("device:conditions", 2);

    const byDevice = new Map(
      conditionsSent(late).map((envelope) => [envelope.deviceInstanceId, envelope.conditions]),
    );
    expect(byDevice.get(room.firstId)).toEqual({ nextNibpFailure: "overpressure" });
    expect(byDevice.get(room.secondId)).toEqual({});
  });

  it("refuses a device that was removed with notFound, and a joining instructor is told nothing of it", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await command(room, { type: "removeDevice", deviceInstanceId: room.firstId });
    await room.first.closed();

    expect(await arm(room, "weakPulse")).toMatchObject({ ok: false, error: "notFound" });
    const late = await room.harness.joinInstructor(room.session);
    await late.waitForCount("device:conditions", 1);
    expect(conditionsSent(late).map((envelope) => envelope.deviceInstanceId)).toEqual([
      room.secondId,
    ]);
  });
});

describe("consuming the armed failure", () => {
  it("clears the armed failure and tells the instructors when the device reports nibpFailed", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await settle(room);
    const commandsBefore = commandsOf(room.first).length;

    expect(await room.first.request("device:action", failed("motion"))).toEqual({ ok: true });

    expect(
      DeviceConditionsEnvelopeSchema.parse(await room.instructor.next("device:conditions")),
    ).toEqual({ deviceInstanceId: room.firstId, deviceId: TEST_DEVICE_ID, conditions: {} });
    await room.first.roundTrip();
    expect(commandsOf(room.first)).toHaveLength(commandsBefore);
  });

  it("clears the armed failure whichever kind the device reports", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await settle(room);

    await room.first.request("device:action", failed("timeOut"));

    expect(
      DeviceConditionsEnvelopeSchema.parse(await room.instructor.next("device:conditions")),
    ).toMatchObject({ conditions: {} });
  });

  it("does not replay a consumed failure to a device that joins afterwards", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await room.first.request("device:action", failed("motion"));
    room.first.close();
    await room.first.closed();

    const again = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await again.roundTrip();

    expect(commandsOf(again)).toEqual([]);
  });

  it("changes no condition for a nibpFailed without an armed failure (fail now)", async () => {
    const room = await setupDeviceRoom(OPEN);
    const baseline = await settle(room);

    expect(await room.first.request("device:action", failed("airLeak"))).toEqual({ ok: true });

    await room.instructor.roundTrip();
    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
  });

  it("clears the failure also when failNibpNow caused the nibpFailed", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "weakPulse");
    await command(room, { type: "failNibpNow", deviceInstanceId: room.firstId, kind: "motion" });
    await settle(room);

    await room.first.request("device:action", failed("motion"));

    expect(
      DeviceConditionsEnvelopeSchema.parse(await room.instructor.next("device:conditions")),
    ).toMatchObject({ conditions: {} });
  });

  it("never clears the armed failure on nibpMeasured", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    const baseline = await settle(room);

    await room.first.request("device:action", {
      type: "nibpMeasured",
      systolic: 120,
      diastolic: 80,
      mean: 93,
      at: 6000,
    });
    await room.instructor.roundTrip();

    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
    room.first.close();
    await room.first.closed();
    const again = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await again.waitForCount("device:command", 1);
    expect(commandsOf(again)).toEqual([{ type: "setNextNibpFailure", kind: "motion" }]);
  });

  it("keeps the armed failure of another device", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion", "second");
    const baseline = await settle(room);

    await room.first.request("device:action", failed("motion"));
    await room.instructor.roundTrip();

    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
    const late = await room.harness.joinInstructor(room.session);
    await late.waitForCount("device:conditions", 2);
    const second = conditionsSent(late).find(
      (envelope) => envelope.deviceInstanceId === room.secondId,
    );
    expect(second?.conditions).toEqual({ nextNibpFailure: "motion" });
  });

  it("consumes the failure once when the device sends the same action again", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    await room.first.request("device:action", failed("motion"));
    await arm(room, "airLeak");
    const baseline = await settle(room);

    expect(await room.first.request("device:action", failed("motion"))).toEqual({ ok: true });
    await room.instructor.roundTrip();

    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
  });

  it("refuses an invalid nibpFailed and keeps the armed failure", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    const baseline = await settle(room);

    expect(await room.first.request("device:action", failed("automatic"))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    await room.instructor.roundTrip();

    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
  });
});

describe("failing the running measurement now", () => {
  it("sends the device command to that instance only and logs the command", async () => {
    const room = await setupDeviceRoom(OPEN);
    await settle(room);

    const result = await command(room, {
      type: "failNibpNow",
      deviceInstanceId: room.secondId,
      kind: "overpressure",
    });

    expect(result).toEqual({ ok: true });
    await room.second.waitForCount("device:command", 1);
    await room.first.roundTrip();
    await room.instructor.roundTrip();
    expect(commandsOf(room.second)).toEqual([{ type: "failNibpNow", kind: "overpressure" }]);
    expect(commandsOf(room.first)).toEqual([]);
    expect(room.instructor.payloads("device:command")).toEqual([]);
    expect(
      EventLogEntrySchema.parse(
        room.harness.storage.eventLog.latestEntryOfType(room.session.sessionId, "failNibpNow"),
      ),
    ).toMatchObject({
      source: "instructor",
      payload: { deviceInstanceId: room.secondId, kind: "overpressure" },
    });
  });

  it("keeps nothing: no condition changes and a device that joins gets no replay", async () => {
    const room = await setupDeviceRoom(OPEN);
    await arm(room, "motion");
    const baseline = await settle(room);

    await command(room, { type: "failNibpNow", deviceInstanceId: room.firstId, kind: "airLeak" });
    await room.instructor.roundTrip();

    expect(room.instructor.payloads("device:conditions")).toHaveLength(baseline);
    room.second.close();
    await room.second.closed();
    const again = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await again.waitForCount("device:command", 1);
    expect(commandsOf(again)).toEqual([{ type: "setNextNibpFailure", kind: "motion" }]);
  });

  it("does not check whether the device is measuring", async () => {
    const room = await setupDeviceRoom(OPEN);

    for (const kind of ["weakPulse", "motion", "timeOut", "overpressure", "airLeak"]) {
      expect(
        await command(room, { type: "failNibpNow", deviceInstanceId: room.firstId, kind }),
      ).toEqual({
        ok: true,
      });
    }
    await room.first.waitForCount("device:command", 5);
    expect(commandsOf(room.first).map((sent) => sent.type)).toEqual(Array(5).fill("failNibpNow"));
  });

  it("refuses an unknown device instance with notFound and sends nothing", async () => {
    const room = await setupDeviceRoom(OPEN);

    const result = await command(room, {
      type: "failNibpNow",
      deviceInstanceId: "00000003-0000-4000-8000-0000000000ff",
      kind: "motion",
    });

    expect(result).toMatchObject({ ok: false, error: "notFound" });
    await room.first.roundTrip();
    expect(commandsOf(room.first)).toEqual([]);
    expect(
      room.harness.storage.eventLog.latestEntryOfType(room.session.sessionId, "failNibpNow"),
    ).toBeUndefined();
  });

  it("refuses a null or missing kind with invalidPayload", async () => {
    const room = await setupDeviceRoom(OPEN);
    const deviceInstanceId = room.firstId;

    for (const payload of [
      { type: "failNibpNow", deviceInstanceId, kind: null },
      { type: "failNibpNow", deviceInstanceId },
    ]) {
      expect(await command(room, payload)).toMatchObject({ ok: false, error: "invalidPayload" });
    }
  });
});
