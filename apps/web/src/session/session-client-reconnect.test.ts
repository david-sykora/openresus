import { describe, expect, it } from "vitest";

import { createHarness, flush, joinHarness } from "./client-harness.test-support.js";
import { sessionStateWire, snapshotWire } from "./fixtures.test-support.js";

describe("session client reconnect and incoming messages", () => {
  it("joins again with the same request after the connection came back", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    expect(harness.client.state()).toBe("reconnecting");
    harness.socket.simulateConnect();
    await flush();
    const joins = harness.socket.sentOf("session:join");
    expect(joins).toHaveLength(2);
    expect(joins[1]?.payload).toEqual(joins[0]?.payload);
    expect(harness.client.state()).toBe("connected");
    expect(harness.socket.connectCalls).toBe(1);
  });

  it("measures the time offset again after a re-join", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    expect(harness.socket.sentOf("time:sync")).toHaveLength(5);
    harness.server.offsetMs = 4500;
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("time:sync")).toHaveLength(10);
    expect(harness.client.timeOffsetMs()).toBe(4500);
  });

  it("takes the snapshot of a re-join even when its seq is lower, after a server restart", async () => {
    const harness = createHarness();
    harness.server.joinSnapshotSeq = 90;
    await joinHarness(harness);
    harness.socket.receive("patient:snapshot", snapshotWire(95));
    harness.server.joinSnapshotSeq = 1;
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    expect(harness.client.patient()?.seq).toBe(1);
    harness.socket.receive("patient:snapshot", snapshotWire(2));
    expect(harness.client.patient()?.seq).toBe(2);
  });

  it("closes when the re-join is refused", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "notFound" }));
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    expect(harness.client.state()).toBe("closed");
    expect(harness.socket.disconnectCalls).toBe(1);
    expect(harness.logger.entries.map((entry) => entry.message)).toContain("The join was refused");
  });

  it("ignores a connection error after the device has joined", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnectError();
    expect(harness.client.state()).toBe("reconnecting");
    expect(harness.socket.disconnectCalls).toBe(0);
  });

  it("stores a valid session state", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const state = sessionStateWire();
    harness.socket.receive("session:state", state);
    expect(harness.client.sessionState()).toEqual(state);
  });

  it("logs and drops a session state that does not match the schema", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.receive("session:state", sessionStateWire({ status: "bogus" }));
    expect(harness.client.sessionState()).toBeUndefined();
    expect(harness.logger.entries).toContainEqual({
      message: "Dropped an invalid payload",
      fields: { source: "session:state", invalidFields: "status" },
    });
  });

  it("logs and drops a snapshot that does not match the schema", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.receive("patient:snapshot", { ...snapshotWire(9), seq: -1 });
    harness.socket.receive("patient:snapshot", { ...snapshotWire(9), unexpected: true });
    harness.socket.receive("patient:snapshot", "not an object");
    expect(harness.client.patient()?.seq).toBe(0);
    expect(harness.logger.entries.map((entry) => entry.fields["source"])).toEqual([
      "patient:snapshot",
      "patient:snapshot",
      "patient:snapshot",
    ]);
  });

  it("never puts a payload value into the log", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    harness.socket.receive("patient:snapshot", { ...snapshotWire(9), seq: "secret-value" });
    expect(JSON.stringify(harness.logger.entries)).not.toContain("secret-value");
  });

  it("shows snapshots in seq order and drops late and repeated ones", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const shown: (number | undefined)[] = [];
    for (const seq of [5, 3, 5, 6, 2]) {
      harness.socket.receive("patient:snapshot", snapshotWire(seq));
      shown.push(harness.client.patient()?.seq);
    }
    expect(shown).toEqual([5, 5, 5, 6, 6]);
  });
});
