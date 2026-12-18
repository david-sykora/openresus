import { describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";

import { createHarness, flush, joinHarness } from "./client-harness.test-support.js";
import { TEST_DEVICE_INSTANCE_ID, TEST_SESSION_CODE } from "./fixtures.test-support.js";
import { SERVER_DISCONNECT_REASON } from "./session-socket.js";

const OTHER_INSTANCE_ID = "00000000-0000-4000-8000-0000000000ee";

describe("session client removal", () => {
  it("closes for good and says removed when the server reports the removal", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    expect(harness.client.removed()).toBe(false);

    harness.socket.receive("device:removed", { deviceInstanceId: TEST_DEVICE_INSTANCE_ID });

    expect(harness.client.removed()).toBe(true);
    expect(harness.client.state()).toBe("closed");
    expect(harness.socket.disconnectCalls).toBe(1);
  });

  it("does not join again after the server closed the connection that follows", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.receive("device:removed", { deviceInstanceId: TEST_DEVICE_INSTANCE_ID });

    harness.socket.simulateDisconnect(SERVER_DISCONNECT_REASON);
    harness.socket.simulateConnect();
    await flush();

    expect(harness.client.state()).toBe("closed");
    expect(harness.socket.sentOf("session:join")).toHaveLength(1);
    expect(harness.socket.connectCalls).toBe(1);
  });

  it("drops what it still had to send after the removal", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.receive("device:removed", { deviceInstanceId: TEST_DEVICE_INSTANCE_ID });

    harness.client.sendAction({ type: "powerChanged", on: true, at: SessionTimeMsSchema.parse(1) });
    await flush();

    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
    expect(harness.logger.entries.map((entry) => entry.message)).toContain(
      "Dropped a message after the client closed",
    );
  });

  it("ignores a removal notice for another device instance", async () => {
    const harness = createHarness();
    await joinHarness(harness);

    harness.socket.receive("device:removed", { deviceInstanceId: OTHER_INSTANCE_ID });

    expect(harness.client.removed()).toBe(false);
    expect(harness.client.state()).toBe("connected");
  });

  it("drops a removal notice that is not valid", async () => {
    const harness = createHarness();
    await joinHarness(harness);

    harness.socket.receive("device:removed", { deviceInstanceId: "not-a-uuid" });
    harness.socket.receive("device:removed", undefined);

    expect(harness.client.removed()).toBe(false);
    expect(harness.client.state()).toBe("connected");
    expect(harness.logger.entries.map((entry) => entry.message)).toContain(
      "Dropped an invalid payload",
    );
  });

  it("ignores a removal notice before the join has been answered", () => {
    const harness = createHarness();
    void harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");

    harness.socket.receive("device:removed", { deviceInstanceId: TEST_DEVICE_INSTANCE_ID });

    expect(harness.client.removed()).toBe(false);
  });
});
