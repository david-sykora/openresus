import { afterEach, describe, expect, it } from "vitest";

import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const MARK = {
  seq: 0,
  sessionTimeMs: 5,
  source: "device",
  type: "eventMarked",
  payload: { eventKey: "ready", at: 5 },
};

function deviceEntries(room: Awaited<ReturnType<typeof setupDeviceRoom>>): readonly string[] {
  return room.harness.storage.eventLog
    .listBySession(room.session.sessionId)
    .filter((entry) => entry.source === "device")
    .map((entry) => entry.type);
}

describe("repeated device events", () => {
  it("acknowledges a repeated event entry but logs it once", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(await room.first.request("device:event", MARK)).toEqual({ ok: true });
    room.harness.clock.advanceBy(500);
    expect(await room.first.request("device:event", MARK)).toEqual({ ok: true });
    expect(deviceEntries(room)).toEqual(["eventMarked"]);
    await room.instructor.waitForCount("event:logged", 1);
    await room.instructor.roundTrip();
    expect(room.instructor.payloads("event:logged")).toHaveLength(1);
  });

  it("logs an entry with another time, key or type", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:event", MARK);
    await room.first.request("device:event", { ...MARK, sessionTimeMs: 6 });
    await room.first.request("device:event", { ...MARK, seq: 1 });
    await room.first.request("device:event", {
      ...MARK,
      payload: { eventKey: "other", at: 5 },
    });
    await room.first.request("device:event", {
      ...MARK,
      type: "powerChanged",
      payload: { on: true, at: 5 },
    });
    expect(deviceEntries(room)).toHaveLength(5);
  });

  it("logs the same entry of two device instances", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:event", MARK);
    await room.second.request("device:event", MARK);
    expect(deviceEntries(room)).toHaveLength(2);
  });

  it("logs nothing for a refused entry, however often it is sent", async () => {
    const room = await setupDeviceRoom(OPEN);
    const foreign = { ...MARK, source: "instructor" };
    expect(await room.first.request("device:event", foreign)).toMatchObject({ ok: false });
    expect(await room.first.request("device:event", foreign)).toMatchObject({ ok: false });
    expect(deviceEntries(room)).toEqual([]);
  });
});
