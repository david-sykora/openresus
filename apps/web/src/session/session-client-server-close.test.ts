import { describe, expect, it } from "vitest";

import { createHarness, flush, joinHarness } from "./client-harness.test-support.js";
import { joinAckWire, sessionStateWire } from "./fixtures.test-support.js";
import {
  REJOIN_RETRY_BASE_MS,
  REJOIN_RETRY_MAX_MS,
  RECONNECT_AFTER_SERVER_CLOSE_MS,
} from "./reconnect-schedule.js";
import { SERVER_DISCONNECT_REASON } from "./session-socket.js";

import type { ClientHarness } from "./client-harness.test-support.js";

/** The server closes the connection, and after the given wait the transport is back. */
async function serverClosesAndReturns(harness: ClientHarness, waitMs: number): Promise<void> {
  harness.socket.simulateDisconnect(SERVER_DISCONNECT_REASON);
  harness.clock.advanceBy(waitMs);
  harness.socket.simulateConnect();
  await flush();
}

describe("session client after the server closed the connection", () => {
  it("joins again when the server closed the connection without ending the training, as on a restart", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect(SERVER_DISCONNECT_REASON);
    expect(harness.client.state()).toBe("reconnecting");
    expect(harness.socket.connectCalls).toBe(1);
    harness.clock.advanceBy(RECONNECT_AFTER_SERVER_CLOSE_MS);
    expect(harness.socket.connectCalls).toBe(2);
    harness.socket.simulateConnect();
    await flush();
    const joins = harness.socket.sentOf("session:join");
    expect(joins).toHaveLength(2);
    expect(joins[1]?.payload).toEqual(joins[0]?.payload);
    expect(harness.client.state()).toBe("connected");
  });

  it("closes for good when the server closed the connection after the training ended", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.receive("session:state", sessionStateWire({ status: "ended" }));
    harness.socket.simulateDisconnect(SERVER_DISCONNECT_REASON);
    expect(harness.client.state()).toBe("closed");
    harness.clock.advanceBy(RECONNECT_AFTER_SERVER_CLOSE_MS * 10);
    expect(harness.socket.connectCalls).toBe(1);
  });

  it("closes when the restarted server no longer knows the training", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "notFound" }));
    await serverClosesAndReturns(harness, RECONNECT_AFTER_SERVER_CLOSE_MS);
    expect(harness.client.state()).toBe("closed");
  });

  it("does not connect again after leave() while it waits", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect(SERVER_DISCONNECT_REASON);
    harness.client.leave();
    harness.clock.advanceBy(RECONNECT_AFTER_SERVER_CLOSE_MS * 10);
    expect(harness.socket.connectCalls).toBe(1);
    expect(harness.client.state()).toBe("closed");
  });
});

describe("session client when a join again is refused for a while", () => {
  it.each(["rateLimited", "internal", "timeout"])(
    "waits and tries again after %s, longer each time, and joins when the server lets it",
    async (error) => {
      const harness = createHarness();
      await joinHarness(harness);
      harness.socket.respondTo("session:join", () =>
        error === "timeout" ? undefined : { ok: false, error },
      );
      harness.socket.simulateDisconnect("transport close");
      harness.socket.simulateConnect();
      if (error === "timeout") {
        harness.clock.advanceBy(5000);
      }
      await flush();
      expect(harness.client.state()).toBe("reconnecting");
      expect(harness.socket.disconnectCalls).toBe(1);
      const connects = harness.socket.connectCalls;
      harness.clock.advanceBy(REJOIN_RETRY_BASE_MS - 1);
      expect(harness.socket.connectCalls).toBe(connects);
      harness.clock.advanceBy(1);
      expect(harness.socket.connectCalls).toBe(connects + 1);
      harness.socket.simulateConnect();
      if (error === "timeout") {
        harness.clock.advanceBy(5000);
      }
      await flush();
      harness.clock.advanceBy(REJOIN_RETRY_BASE_MS * 2 - 1);
      expect(harness.socket.connectCalls).toBe(connects + 1);
      harness.clock.advanceBy(1);
      expect(harness.socket.connectCalls).toBe(connects + 2);
      harness.socket.respondTo("session:join", () =>
        joinAckWire(0, harness.clock.now() + harness.server.offsetMs),
      );
      harness.socket.simulateConnect();
      await flush();
      expect(harness.client.state()).toBe("connected");
    },
  );

  it("waits at most the longest delay between two attempts", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "rateLimited" }));
    harness.socket.simulateDisconnect("transport close");
    for (let attempt = 0; attempt < 8; attempt += 1) {
      harness.socket.simulateConnect();
      await flush();
      harness.clock.advanceBy(REJOIN_RETRY_MAX_MS);
    }
    const connects = harness.socket.connectCalls;
    harness.socket.simulateConnect();
    await flush();
    harness.clock.advanceBy(REJOIN_RETRY_MAX_MS);
    expect(harness.socket.connectCalls).toBe(connects + 1);
    expect(harness.client.state()).toBe("reconnecting");
  });

  it("closes for a refusal that does not pass, such as a removed device", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "unauthorized" }));
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    expect(harness.client.state()).toBe("closed");
  });
});
