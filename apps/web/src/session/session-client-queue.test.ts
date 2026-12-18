import { describe, expect, it } from "vitest";

import {
  FACTORY_SETUP_PROFILE_ID,
  SessionTimeMsSchema,
  findBuiltinSetupProfile,
} from "@openresus/protocol";
import type { DeviceAction, DeviceCommand, EventLogEntry } from "@openresus/protocol";

import { createHarness, flush, joinHarness } from "./client-harness.test-support.js";
import { MAX_BUFFERED_COMMANDS } from "./command-bus.js";
import { MAX_QUEUED_MESSAGES, RATE_LIMIT_RETRY_MS } from "./outgoing-queue.js";

const AT = SessionTimeMsSchema.parse(61_000);

function action(shockNumber: number): DeviceAction {
  return { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber, at: AT };
}

const EVENT: EventLogEntry = {
  seq: 1,
  sessionTimeMs: AT,
  source: "device",
  type: "powerChanged",
  payload: { on: true, at: AT },
};

describe("session client queue", () => {
  it("holds actions sent before the join and sends them in order after it", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => ({ ok: true }));
    harness.client.sendAction(action(1));
    harness.client.sendAction(action(2));
    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
    await joinHarness(harness);
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      action(1),
      action(2),
    ]);
  });

  it("sends actions and events in the order they were given, one at a time", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.sendAction(action(1));
    harness.client.logEvent(EVENT);
    harness.client.sendAction(action(2));
    expect(harness.socket.sentOf("device:action")).toHaveLength(1);
    expect(harness.socket.sentOf("device:event")).toHaveLength(0);
    harness.socket.sentOf("device:action")[0]?.acknowledge({ ok: true });
    await flush();
    expect(harness.socket.sentOf("device:event")).toHaveLength(1);
    expect(harness.socket.sentOf("device:action")).toHaveLength(1);
    harness.socket.sentOf("device:event")[0]?.acknowledge({ ok: true });
    await flush();
    expect(harness.socket.sentOf("device:action")).toHaveLength(2);
  });

  it("sends the unanswered action again first after a reconnect", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.sendAction(action(1));
    harness.client.sendAction(action(2));
    harness.socket.simulateDisconnect("transport close");
    harness.client.sendAction(action(3));
    expect(harness.socket.sentOf("device:action")).toHaveLength(1);
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      action(1),
      action(1),
    ]);
    for (const index of [1, 2, 3]) {
      harness.socket.sentOf("device:action").at(index)?.acknowledge({ ok: true });
      await flush();
    }
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      action(1),
      action(1),
      action(2),
      action(3),
    ]);
  });

  it("does not send again an action the server refused", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => ({ ok: false, error: "unauthorized" }));
    await joinHarness(harness);
    harness.client.sendAction(action(1));
    harness.client.sendAction(action(2));
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      action(1),
      action(2),
    ]);
  });

  it("keeps an action refused with rateLimited and sends it again after a second", async () => {
    const harness = createHarness();
    let refusals = 1;
    harness.socket.respondTo("device:action", () => {
      if (refusals > 0) {
        refusals -= 1;
        return { ok: false, error: "rateLimited", message: "Too many messages" };
      }
      return { ok: true };
    });
    await joinHarness(harness);
    harness.client.sendAction(action(1));
    harness.client.sendAction(action(2));
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      action(1),
    ]);
    harness.clock.advanceBy(RATE_LIMIT_RETRY_MS);
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      action(1),
      action(1),
      action(2),
    ]);
  });

  it("keeps at most 512 messages while it waits and drops the oldest with a warning", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => ({ ok: true }));
    for (let shot = 1; shot <= MAX_QUEUED_MESSAGES + 1; shot += 1) {
      harness.client.sendAction(action(shot));
    }
    expect(harness.logger.entries).toContainEqual({
      message: "Dropped the oldest queued message",
      fields: { limit: MAX_QUEUED_MESSAGES },
    });
    await joinHarness(harness);
    for (let round = 0; round < MAX_QUEUED_MESSAGES; round += 1) {
      await flush();
    }
    const sent = harness.socket.sentOf("device:action");
    expect(sent).toHaveLength(MAX_QUEUED_MESSAGES);
    expect(sent[0]?.payload).toEqual(action(2));
    expect(sent.at(-1)?.payload).toEqual(action(MAX_QUEUED_MESSAGES + 1));
  });

  it("drops a message sent after the client was closed", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.leave();
    harness.client.sendAction(action(1));
    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
    expect(harness.logger.entries).toContainEqual({
      message: "Dropped a message after the client closed",
      fields: { event: "device:action" },
    });
  });

  it("does not send the held messages after the client was closed", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.client.sendAction(action(1));
    harness.client.leave();
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
  });

  it("drops the status while the connection is down and does not queue it", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.client.reportStatus({ powered: true });
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("device:status")).toHaveLength(0);
    expect(harness.logger.entries).toContainEqual({
      message: "Dropped a message while not connected",
      fields: { event: "device:status" },
    });
  });
});

describe("session client commands", () => {
  it("hands a valid device:command to the subscriber", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const received: DeviceCommand[] = [];
    harness.client.commands.subscribe((command) => {
      received.push(command);
    });
    harness.socket.receive("device:command", { type: "setBattery", well: 2, levelPercent: 55 });
    expect(received).toEqual([{ type: "setBattery", well: 2, levelPercent: 55 }]);
  });

  it("holds the commands that arrive before the first subscriber, up to 64", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    for (let level = 0; level <= MAX_BUFFERED_COMMANDS; level += 1) {
      harness.socket.receive("device:command", {
        type: "setBattery",
        well: 1,
        levelPercent: level,
      });
    }
    const received: DeviceCommand[] = [];
    harness.client.commands.subscribe((command) => {
      received.push(command);
    });
    expect(received).toHaveLength(MAX_BUFFERED_COMMANDS);
    expect(received[0]).toEqual({ type: "setBattery", well: 1, levelPercent: 1 });
  });

  it("drops a device:command that does not match the schema and logs it", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const received: DeviceCommand[] = [];
    harness.client.commands.subscribe((command) => {
      received.push(command);
    });
    harness.socket.receive("device:command", { type: "setBattery", well: 3, levelPercent: 50 });
    harness.socket.receive("device:command", { type: "selfDestruct" });
    harness.socket.receive("device:command", { type: "setAuxPower", on: "secret-value" });
    expect(received).toEqual([]);
    expect(harness.logger.entries).toHaveLength(3);
    expect(JSON.stringify(harness.logger.entries)).not.toContain("secret-value");
  });

  it("validates a device:command with the schema of the joined model", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const received: DeviceCommand[] = [];
    harness.client.commands.subscribe((command) => {
      received.push(command);
    });
    const factory = findBuiltinSetupProfile("monitor-l15", FACTORY_SETUP_PROFILE_ID);
    if (factory === undefined) {
      throw new Error("The factory profile is a built-in");
    }
    const { profile } = factory;
    const profileId = FACTORY_SETUP_PROFILE_ID;
    harness.socket.receive("device:command", { type: "applySetupProfile", profileId, profile });
    harness.socket.receive("device:command", {
      type: "applySetupProfile",
      profileId,
      profile: { ...profile, unknownGroup: 42 },
    });
    expect(received).toEqual([{ type: "applySetupProfile", profileId, profile }]);
    expect(harness.logger.entries).toHaveLength(1);
  });

  it("drops a device:command that arrives before the join", () => {
    const harness = createHarness();
    const received: DeviceCommand[] = [];
    harness.client.commands.subscribe((command) => {
      received.push(command);
    });
    harness.socket.receive("device:command", { type: "setAuxPower", on: true });
    expect(received).toEqual([]);
    expect(harness.logger.entries).toHaveLength(1);
  });

  it("keeps giving the commands after a reconnect", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const received: DeviceCommand[] = [];
    harness.client.commands.subscribe((command) => {
      received.push(command);
    });
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    harness.socket.receive("device:command", { type: "setTherapyCable", connected: false });
    expect(received).toEqual([{ type: "setTherapyCable", connected: false }]);
  });
});
