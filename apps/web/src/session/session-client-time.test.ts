import { describe, expect, it } from "vitest";

import {
  HARNESS_START_MS,
  createHarness,
  flush,
  joinHarness,
} from "./client-harness.test-support.js";
import { SYNC_INTERVAL_MS } from "./time-sync.js";

describe("session client time", () => {
  it("sends 5 time:sync samples on join", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    expect(harness.socket.sentOf("time:sync")).toHaveLength(5);
  });

  it("answers the join only after the first time sync", async () => {
    const harness = createHarness();
    harness.socket.respondTo("time:sync", () => undefined);
    let answered = false;
    const joining = joinHarness(harness).then(() => {
      answered = true;
    });
    await flush();
    expect(harness.client.state()).toBe("connected");
    expect(answered).toBe(false);
    harness.clock.advanceBy(5000);
    await flush();
    harness.clock.advanceBy(5000);
    await flush();
    harness.clock.advanceBy(5000);
    await flush();
    harness.clock.advanceBy(5000);
    await flush();
    harness.clock.advanceBy(5000);
    await joining;
    expect(answered).toBe(true);
  });

  it("estimates the offset and tells session time with the session clock", async () => {
    const harness = createHarness();
    harness.server.offsetMs = 123_456;
    await joinHarness(harness);
    expect(harness.client.timeOffsetMs()).toBe(123_456);
    expect(harness.client.clock.now()).toBe(HARNESS_START_MS + 123_456);
    harness.clock.advanceBy(250);
    expect(harness.client.clock.now()).toBe(HARNESS_START_MS + 123_456 + 250);
  });

  it("starts from the join round trip when no time sync succeeds", async () => {
    const harness = createHarness();
    harness.socket.respondTo("time:sync", () => ({ ok: false, error: "internal" }));
    await joinHarness(harness);
    expect(harness.client.timeOffsetMs()).toBe(4000);
    expect(harness.client.clock.now()).toBe(HARNESS_START_MS + 4000);
  });

  it("measures again every 60 s", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.server.offsetMs = 4200;
    harness.clock.advanceBy(SYNC_INTERVAL_MS - 1);
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(5);
    harness.clock.advanceBy(1);
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(10);
    expect(harness.client.timeOffsetMs()).toBe(4200);
    harness.server.offsetMs = 4300;
    harness.clock.advanceBy(SYNC_INTERVAL_MS);
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(15);
    expect(harness.client.timeOffsetMs()).toBe(4300);
  });

  it("does not measure while the connection is down", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.clock.advanceBy(SYNC_INTERVAL_MS);
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(5);
  });

  it("stops measuring after the client left", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.client.leave();
    harness.clock.advanceBy(SYNC_INTERVAL_MS * 3);
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(5);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("abandons a measurement when the connection changes", async () => {
    const harness = createHarness();
    harness.socket.respondTo("time:sync", () => {
      if (harness.socket.sentOf("time:sync").length === 2) {
        harness.socket.simulateDisconnect("transport close");
      }
      return { ok: true, clientSentAt: harness.clock.now(), sessionTimeMs: 9_999_999 };
    });
    await joinHarness(harness);
    expect(harness.socket.sentOf("time:sync")).toHaveLength(2);
    expect(harness.client.timeOffsetMs()).toBe(4000);
    expect(harness.client.state()).toBe("reconnecting");
  });

  it("does not start a second measurement while one is running", async () => {
    const longTimeoutMs = 30_000;
    const harness = createHarness(longTimeoutMs);
    await joinHarness(harness);
    harness.clock.advanceBy(50_000);
    harness.socket.respondTo("time:sync", () => undefined);
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(6);
    harness.clock.advanceBy(SYNC_INTERVAL_MS - 50_000);
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(6);
  });
});
