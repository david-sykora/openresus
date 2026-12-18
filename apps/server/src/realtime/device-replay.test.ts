import { afterEach, describe, expect, it } from "vitest";

import {
  THIRD_CLIENT_ID,
  commandsOf,
  setupDeviceRoom,
} from "./device-command-fixtures.test-support.js";
import {
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  deviceJoin,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const DECIDED = { type: "analysisDecided", decision: "shock", at: 5000 };

describe("device conditions kept by the server", () => {
  it("sends a joining device nothing when the instructor has set nothing", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session);
    await device.roundTrip();
    expect(commandsOf(device)).toEqual([]);
  });

  it("sends only the conditions the instructor set, not the defaults", async () => {
    const { harness, session, first, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setAuxPower",
      deviceInstanceId: firstId,
      on: true,
    });
    first.close();
    await first.closed();
    const again = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await again.waitForCount("device:command", 1);
    await again.roundTrip();
    expect(commandsOf(again)).toEqual([{ type: "setAuxPower", on: true }]);
  });

  it("sends the replay after the join acknowledgement, not to the instructors", async () => {
    const { harness, session, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setTherapyCable",
      deviceInstanceId: firstId,
      connected: false,
    });
    const late = await harness.connect();
    const events: string[] = [];
    late.socket.onAny((event: string) => events.push(event));
    await late.join(deviceJoin(session, FIRST_CLIENT_ID));
    await late.waitForCount("device:command", 1);
    expect(events.slice(0, 1)).toEqual(["device:command"]);
    await instructor.roundTrip();
    expect(instructor.payloads("device:command")).toEqual([]);
  });

  it("gives a re-joining device the conditions the instructor set, in order", async () => {
    const { harness, session, first, instructor, firstId } = await setupDeviceRoom(OPEN);
    for (const command of [
      { type: "setTherapyCable", deviceInstanceId: firstId, connected: false },
      { type: "setAuxPower", deviceInstanceId: firstId, on: true },
      { type: "setBattery", deviceInstanceId: firstId, well: 2, levelPercent: 80 },
      { type: "setBattery", deviceInstanceId: firstId, well: 1, levelPercent: 12.5 },
      { type: "setNextAnalysisOverride", decision: "noShock" },
    ]) {
      expect(await instructor.request("instructor:command", command)).toEqual({ ok: true });
    }
    first.close();
    await first.closed();
    const again = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await again.waitForCount("device:command", 5);
    expect(commandsOf(again)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 12.5 },
      { type: "setBattery", well: 2, levelPercent: 80 },
      { type: "setAuxPower", on: true },
      { type: "setTherapyCable", connected: false },
      { type: "setNextAnalysisOverride", decision: "noShock" },
    ]);
  });

  it("keeps the last value when a condition is set twice", async () => {
    const { harness, session, first, instructor, firstId } = await setupDeviceRoom(OPEN);
    for (const levelPercent of [30, "absent", 55]) {
      await instructor.request("instructor:command", {
        type: "setBattery",
        deviceInstanceId: firstId,
        well: 2,
        levelPercent,
      });
    }
    first.close();
    await first.closed();
    const again = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await again.waitForCount("device:command", 1);
    await again.roundTrip();
    expect(commandsOf(again)).toEqual([{ type: "setBattery", well: 2, levelPercent: 55 }]);
  });

  it("keeps the conditions of each device instance apart", async () => {
    const { harness, session, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setAuxPower",
      deviceInstanceId: firstId,
      on: true,
    });
    const third = await harness.connect();
    await third.join(deviceJoin(session, THIRD_CLIENT_ID));
    await third.roundTrip();
    expect(commandsOf(third)).toEqual([]);
  });

  it("keeps the pending override for a device that joins later", async () => {
    const { harness, session, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    const later = await harness.joinDevice(session, THIRD_CLIENT_ID);
    await later.waitForCount("device:command", 1);
    await later.roundTrip();
    expect(commandsOf(later)).toEqual([{ type: "setNextAnalysisOverride", decision: "noShock" }]);
  });

  it("keeps conditions per session", async () => {
    const { harness, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setAuxPower",
      deviceInstanceId: firstId,
      on: true,
    });
    const otherSession = await harness.createSession();
    const device = await harness.joinDevice(otherSession, FIRST_CLIENT_ID);
    await device.roundTrip();
    expect(commandsOf(device)).toEqual([]);
  });
});

describe("the override applies to one decision", () => {
  it("sets the pending override back to auto when a device decides", async () => {
    const { harness, session, first, second, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    expect(await first.request("device:action", DECIDED)).toEqual({ ok: true });
    second.close();
    await second.closed();
    const again = await harness.joinDevice(session, SECOND_CLIENT_ID);
    await again.roundTrip();
    expect(commandsOf(again)).toEqual([]);
  });

  it("resets the override when a device other than the one that waits decides", async () => {
    const { harness, session, first, second, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    await second.request("device:action", { ...DECIDED, decision: "noShock" });
    first.close();
    await first.closed();
    const again = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await again.roundTrip();
    expect(commandsOf(again)).toEqual([]);
  });

  it("keeps the override when another action is sent", async () => {
    const { harness, session, first, second, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    await first.request("device:action", { type: "powerChanged", on: true, at: 100 });
    second.close();
    await second.closed();
    const again = await harness.joinDevice(session, SECOND_CLIENT_ID);
    await again.waitForCount("device:command", 1);
    await again.roundTrip();
    expect(commandsOf(again)).toEqual([{ type: "setNextAnalysisOverride", decision: "shock" }]);
  });

  it("tells the other devices auto when a device decides and the override is reset", async () => {
    const { first, second, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    expect(await first.request("device:action", DECIDED)).toEqual({ ok: true });
    expect(await second.next("device:command")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    expect(await second.next("device:command")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "auto",
    });
    await instructor.roundTrip();
    expect(instructor.payloads("device:command")).toEqual([]);
  });

  it("sends the deciding device nothing for the reset", async () => {
    const { first, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    await first.request("device:action", DECIDED);
    await first.roundTrip();
    expect(commandsOf(first)).toEqual([{ type: "setNextAnalysisOverride", decision: "shock" }]);
  });

  it("sends no reset when no override was pending", async () => {
    const { first, second } = await setupDeviceRoom(OPEN);
    await first.request("device:action", DECIDED);
    await second.roundTrip();
    expect(commandsOf(second)).toEqual([]);
  });

  it("sends the reset once when the decision is sent again", async () => {
    const { first, second, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    await first.request("device:action", DECIDED);
    await first.request("device:action", DECIDED);
    await second.roundTrip();
    expect(commandsOf(second).map((command) => command.type)).toEqual([
      "setNextAnalysisOverride",
      "setNextAnalysisOverride",
    ]);
  });
});
