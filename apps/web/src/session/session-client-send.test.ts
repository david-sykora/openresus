import { describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";
import type { DeviceAction, EventLogEntry } from "@openresus/protocol";

import {
  HARNESS_ACK_TIMEOUT_MS,
  createHarness,
  flush,
  joinHarness,
} from "./client-harness.test-support.js";
import { TEST_DEVICE_INSTANCE_ID } from "./fixtures.test-support.js";

import type { LogEntry } from "./fixtures.test-support.js";

const AT = SessionTimeMsSchema.parse(61_000);

const SHOCK: DeviceAction = {
  type: "defibrillate",
  energyJ: 200,
  synchronized: false,
  shockNumber: 1,
  at: AT,
};

/** Fits the type of an action, but not the schema: an event key starts with a letter. */
const BAD_ACTION: DeviceAction = { type: "eventMarked", eventKey: "1 bad key", at: AT };

const EVENT: EventLogEntry = {
  seq: 1,
  sessionTimeMs: AT,
  source: "device",
  type: "powerChanged",
  payload: { on: true, at: AT },
};

function warnings(messages: readonly LogEntry[]): readonly string[] {
  return messages.map((entry) => entry.message);
}

describe("session client sending", () => {
  it("sends a valid action as device:action", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => ({ ok: true }));
    await joinHarness(harness);
    harness.client.sendAction(SHOCK);
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      SHOCK,
    ]);
    await flush();
    expect(harness.logger.entries).toEqual([]);
  });

  it("drops an action that does not match the schema and logs it", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.sendAction(BAD_ACTION);
    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
    expect(harness.logger.entries).toContainEqual({
      message: "Dropped an invalid payload",
      fields: { source: "device:action", invalidFields: "eventKey" },
    });
  });

  it("sends a valid event log entry as device:event", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.logEvent(EVENT);
    expect(harness.socket.sentOf("device:event").map((message) => message.payload)).toEqual([
      EVENT,
    ]);
  });

  it("drops an event log entry that does not match the schema", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.logEvent({ ...EVENT, source: "server" });
    harness.client.logEvent({ ...EVENT, seq: -1 });
    expect(harness.socket.sentOf("device:event")).toHaveLength(1);
    expect(warnings(harness.logger.entries)).toContain("Dropped an invalid payload");
  });

  it("sends the status in an envelope with the device and its instance", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.reportStatus({ powered: true, setupProfileId: "factory" });
    expect(harness.socket.sentOf("device:status").map((message) => message.payload)).toEqual([
      {
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        deviceId: "monitor-l15",
        status: { powered: true, setupProfileId: "factory" },
      },
    ]);
  });

  it("drops a status that does not match the device's status schema", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.reportStatus({ powered: "yes" });
    harness.client.reportStatus(undefined);
    expect(harness.socket.sentOf("device:status")).toHaveLength(0);
    expect(harness.logger.entries.map((entry) => entry.fields["source"])).toEqual([
      "device:status",
      "device:status",
    ]);
  });

  it("drops a status that is sent before the join", () => {
    const harness = createHarness();
    harness.client.reportStatus({ powered: true });
    expect(harness.socket.sent).toHaveLength(0);
    expect(warnings(harness.logger.entries)).toContain("Dropped a status before the join");
  });

  it("holds a message while the connection is down and sends it after the re-join", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => ({ ok: true }));
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.client.sendAction(SHOCK);
    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      SHOCK,
    ]);
  });

  it("logs a message the server refused", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => ({ ok: false, error: "unauthorized" }));
    await joinHarness(harness);
    harness.client.sendAction(SHOCK);
    await flush();
    expect(harness.logger.entries).toContainEqual({
      message: "The server refused a message",
      fields: { event: "device:action", error: "unauthorized" },
    });
  });

  it("sends a message again when the server never acknowledged it", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.sendAction(SHOCK);
    harness.clock.advanceBy(HARNESS_ACK_TIMEOUT_MS);
    await flush();
    expect(harness.logger.entries).toContainEqual({
      message: "No acknowledgement in time",
      fields: { event: "device:action" },
    });
    expect(harness.socket.sentOf("device:action")).toHaveLength(2);
  });
});
