import { afterEach, describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "@openresus/protocol";

import { commandsOf, setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { WARN_LEVEL, loggedAt } from "./fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

describe("device command routing", () => {
  it("sends setBattery to the named device instance only", async () => {
    const { first, second, instructor, firstId } = await setupDeviceRoom(OPEN);
    const ack = await instructor.request("instructor:command", {
      type: "setBattery",
      deviceInstanceId: firstId,
      well: 2,
      levelPercent: 40,
    });
    expect(ack).toEqual({ ok: true });
    expect(await first.next("device:command")).toEqual({
      type: "setBattery",
      well: 2,
      levelPercent: 40,
    });
    await second.roundTrip();
    await instructor.roundTrip();
    expect(commandsOf(second)).toEqual([]);
    expect(instructor.payloads("device:command")).toEqual([]);
  });

  it("sends setBattery with an absent battery as the string absent", async () => {
    const { first, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setBattery",
      deviceInstanceId: firstId,
      well: 1,
      levelPercent: "absent",
    });
    expect(await first.next("device:command")).toEqual({
      type: "setBattery",
      well: 1,
      levelPercent: "absent",
    });
  });

  it("sends setAuxPower to the named device instance only", async () => {
    const { first, second, instructor, secondId } = await setupDeviceRoom(OPEN);
    expect(
      await instructor.request("instructor:command", {
        type: "setAuxPower",
        deviceInstanceId: secondId,
        on: true,
      }),
    ).toEqual({ ok: true });
    expect(await second.next("device:command")).toEqual({ type: "setAuxPower", on: true });
    await first.roundTrip();
    expect(commandsOf(first)).toEqual([]);
  });

  it("sends setTherapyCable to the named device instance only", async () => {
    const { first, second, instructor, firstId } = await setupDeviceRoom(OPEN);
    expect(
      await instructor.request("instructor:command", {
        type: "setTherapyCable",
        deviceInstanceId: firstId,
        connected: false,
      }),
    ).toEqual({ ok: true });
    expect(await first.next("device:command")).toEqual({
      type: "setTherapyCable",
      connected: false,
    });
    await second.roundTrip();
    expect(commandsOf(second)).toEqual([]);
  });

  it("sends setNextAnalysisOverride to every device socket and to no instructor", async () => {
    const { first, second, instructor } = await setupDeviceRoom(OPEN);
    expect(
      await instructor.request("instructor:command", {
        type: "setNextAnalysisOverride",
        decision: "shock",
      }),
    ).toEqual({ ok: true });
    const expected = { type: "setNextAnalysisOverride", decision: "shock" };
    expect(await first.next("device:command")).toEqual(expected);
    expect(await second.next("device:command")).toEqual(expected);
    await instructor.roundTrip();
    expect(instructor.payloads("device:command")).toEqual([]);
  });

  it("replays the batteries to a device that joins in slot order, whatever order they were set in", async () => {
    const { harness, session, instructor, firstId } = await setupDeviceRoom(OPEN);
    for (const well of [2, 1]) {
      await instructor.request("instructor:command", {
        type: "setBattery",
        deviceInstanceId: firstId,
        well,
        levelPercent: well * 10,
      });
    }
    const reloaded = await harness.joinDevice(session);
    expect(await reloaded.waitForCount("device:command", 2)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 10 },
      { type: "setBattery", well: 2, levelPercent: 20 },
    ]);
  });

  it("sends the command to every socket of the named instance", async () => {
    const { harness, session, first, instructor, firstId } = await setupDeviceRoom(OPEN);
    const reloaded = await harness.joinDevice(session);
    await instructor.request("instructor:command", {
      type: "setAuxPower",
      deviceInstanceId: firstId,
      on: true,
    });
    expect(await first.next("device:command")).toEqual({ type: "setAuxPower", on: true });
    expect(await reloaded.next("device:command")).toEqual({ type: "setAuxPower", on: true });
  });

  it("logs an accepted device command like any instructor command", async () => {
    const { harness, session, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setTherapyCable",
      deviceInstanceId: firstId,
      connected: false,
    });
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    const entries = harness.storage.eventLog.listBySession(session.sessionId).slice(1);
    expect(entries.map((entry) => EventLogEntrySchema.parse(entry))).toEqual([
      expect.objectContaining({
        source: "instructor",
        type: "setTherapyCable",
        payload: { deviceInstanceId: firstId, connected: false },
      }),
      expect.objectContaining({
        source: "instructor",
        type: "setNextAnalysisOverride",
        payload: { decision: "noShock" },
      }),
    ]);
    const logged = await instructor.waitForCount("event:logged", 2);
    expect(logged).toHaveLength(2);
  });

  it.each([
    ["setBattery", { well: 1, levelPercent: 10 }],
    ["setAuxPower", { on: true }],
    ["setTherapyCable", { connected: true }],
  ])("refuses %s for a device the session has not seen with notFound", async (type, rest) => {
    const { harness, session, first, instructor } = await setupDeviceRoom(OPEN);
    const stranger = "223e4567-e89b-42d3-a456-426614174001";
    const ack = await instructor.request("instructor:command", {
      type,
      deviceInstanceId: stranger,
      ...rest,
    });
    expect(ack).toMatchObject({ ok: false, error: "notFound" });
    await first.roundTrip();
    expect(commandsOf(first)).toEqual([]);
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toHaveLength(1);
    expect(loggedAt(harness, WARN_LEVEL)).toEqual([
      expect.objectContaining({ event: "instructor:command", error: "notFound" }),
    ]);
  });

  it("does not let a device send an instructor command", async () => {
    const { first, firstId } = await setupDeviceRoom(OPEN);
    expect(
      await first.request("instructor:command", {
        type: "setAuxPower",
        deviceInstanceId: firstId,
        on: true,
      }),
    ).toMatchObject({ ok: false, error: "unauthorized" });
  });
});
