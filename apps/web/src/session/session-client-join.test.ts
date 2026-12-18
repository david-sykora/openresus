import { createEffect, createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { PROTOCOL_VERSION } from "@openresus/protocol";

import {
  HARNESS_ACK_TIMEOUT_MS,
  createHarness,
  flush,
  joinHarness,
} from "./client-harness.test-support.js";
import {
  TEST_CLIENT_ID,
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_CODE,
  TEST_SESSION_ID,
  joinAckWire,
  snapshotWire,
} from "./fixtures.test-support.js";
import { SERVER_DISCONNECT_REASON } from "./session-socket.js";

import type { ConnectionState } from "./session-types.js";

describe("session client join", () => {
  it("joins as a device with the protocol version, code, device and client ID", async () => {
    const harness = createHarness();
    const result = await joinHarness(harness);
    expect(harness.socket.connectCalls).toBe(1);
    expect(harness.socket.sentOf("session:join").map((message) => message.payload)).toEqual([
      {
        protocolVersion: PROTOCOL_VERSION,
        role: "device",
        sessionCode: TEST_SESSION_CODE,
        deviceId: "monitor-l15",
        clientId: TEST_CLIENT_ID,
      },
    ]);
    expect(result.ok).toBe(true);
    expect(harness.client.deviceInstanceId()).toBe(TEST_DEVICE_INSTANCE_ID);
    expect(harness.client.session()?.sessionId).toBe(TEST_SESSION_ID);
  });

  it("does not connect before a join is requested", () => {
    const harness = createHarness();
    expect(harness.socket.connectCalls).toBe(0);
    expect(harness.client.state()).toBe("idle");
  });

  it("takes the snapshot of the join acknowledgement as the first patient", async () => {
    const harness = createHarness();
    harness.server.joinSnapshotSeq = 7;
    await joinHarness(harness);
    expect(harness.client.patient()?.seq).toBe(7);
  });

  it("publishes the connection state as a signal", async () => {
    const harness = createHarness();
    const seen: ConnectionState[] = [];
    const dispose = createRoot((disposeRoot) => {
      createEffect(() => {
        seen.push(harness.client.state());
      });
      return disposeRoot;
    });
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    harness.client.leave();
    dispose();
    expect(seen).toEqual([
      "idle",
      "connecting",
      "connected",
      "reconnecting",
      "connected",
      "closed",
    ]);
  });

  it("answers a refused join with the server's error and closes", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "notFound" }));
    const result = await joinHarness(harness);
    expect(result).toStrictEqual({ ok: false, error: "notFound" });
    expect(harness.client.state()).toBe("closed");
    expect(harness.socket.disconnectCalls).toBe(1);
    expect(harness.client.patient()).toBeUndefined();
  });

  it("hands on the message of a refused join", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({
      ok: false,
      error: "conflict",
      message: "removed from the session",
    }));
    const result = await joinHarness(harness);
    expect(result).toStrictEqual({
      ok: false,
      error: "conflict",
      message: "removed from the session",
    });
    expect(harness.client.state()).toBe("closed");
  });

  it("treats a join acknowledgement that does not match the schema as invalid", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({ ok: true, role: "device" }));
    const result = await joinHarness(harness);
    expect(result).toEqual({ ok: false, error: "invalidAck" });
    expect(harness.logger.entries.map((entry) => entry.message)).toContain(
      "Dropped an invalid payload",
    );
  });

  it("refuses the acknowledgement of another role", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({
      ok: true,
      role: "instructor",
      session: joinAckWire(0, 0)["session"],
      sessionTimeMs: 0,
      snapshot: snapshotWire(0),
    }));
    expect(await joinHarness(harness)).toEqual({ ok: false, error: "invalidAck" });
  });

  it("gives up when the join is not answered in time", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => undefined);
    const joining = joinHarness(harness);
    harness.clock.advanceBy(HARNESS_ACK_TIMEOUT_MS);
    expect(await joining).toEqual({ ok: false, error: "timeout" });
    expect(harness.client.state()).toBe("closed");
  });

  it("fails the join when the first connection attempt fails", async () => {
    const harness = createHarness();
    const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    harness.socket.simulateConnectError();
    expect(await joining).toEqual({ ok: false, error: "unavailable" });
    expect(harness.client.state()).toBe("closed");
    expect(harness.socket.disconnectCalls).toBe(1);
  });

  it("refuses a second join on the same client", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const second = await harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    expect(second).toEqual({ ok: false, error: "conflict" });
    expect(harness.socket.sentOf("session:join")).toHaveLength(1);
  });

  it("answers a pending join with a failure when the client leaves", async () => {
    const harness = createHarness();
    const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    harness.client.leave();
    expect(await joining).toEqual({ ok: false, error: "unavailable" });
    expect(harness.client.state()).toBe("closed");
    expect(harness.socket.disconnectCalls).toBe(1);
  });

  it("ignores a connection event after the client left", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.leave();
    harness.socket.simulateConnect();
    harness.socket.simulateDisconnect("io client disconnect");
    await flush();
    expect(harness.socket.sentOf("session:join")).toHaveLength(1);
    expect(harness.client.state()).toBe("closed");
  });

  it("ignores a connection event before a join was requested", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    harness.socket.simulateDisconnect("transport close");
    await flush();
    expect(harness.socket.sent).toHaveLength(0);
    expect(harness.client.state()).toBe("idle");
  });

  it("keeps connecting when the transport drops before the join was answered", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => undefined);
    const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    harness.socket.simulateConnect();
    harness.socket.simulateDisconnect("transport close");
    expect(harness.client.state()).toBe("connecting");
    harness.socket.respondTo("session:join", () => joinAckWire(0, 5000));
    harness.socket.simulateConnect();
    expect((await joining).ok).toBe(true);
    expect(harness.client.state()).toBe("connected");
  });

  it("closes for good when the server closes the connection before the first join", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => undefined);
    const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    harness.socket.simulateConnect();
    harness.socket.simulateDisconnect(SERVER_DISCONNECT_REASON);
    expect(harness.client.state()).toBe("closed");
    expect(await joining).toEqual({ ok: false, error: "unavailable" });
  });
});
