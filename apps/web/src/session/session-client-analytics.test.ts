import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { SessionTimeMsSchema, TimeSyncRequestSchema } from "@openresus/protocol";
import type { DeviceAction, EventLogEntry } from "@openresus/protocol";

import { createRecordingSink } from "../services/analytics/recording-sink.test-support.js";
import { FakeSessionSocket } from "./fake-session-socket.test-support.js";
import {
  TEST_CLIENT_ID,
  TEST_SESSION_CODE,
  TEST_SESSION_ID,
  createRecordingLogger,
  joinAckWire,
} from "./fixtures.test-support.js";
import { createSessionClient } from "./session-client.js";

import type { RecordingSink } from "../services/analytics/recording-sink.test-support.js";
import type { SessionClient } from "./session-types.js";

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

const ACK_TIMEOUT_MS = 5000;

interface Harness {
  readonly socket: FakeSessionSocket;
  readonly analytics: RecordingSink;
  readonly client: SessionClient;
  readonly clock: ReturnType<typeof createFakeClock>;
}

async function flush(): Promise<void> {
  for (let round = 0; round < 20; round += 1) {
    await Promise.resolve();
  }
}

function createHarness(): Harness {
  const clock = createFakeClock(1000);
  const socket = new FakeSessionSocket();
  const analytics = createRecordingSink();
  socket.respondTo("session:join", () => joinAckWire(0, clock.now() + 4000));
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    return { ok: true, clientSentAt: request.clientSentAt, sessionTimeMs: clock.now() + 4000 };
  });
  socket.respondTo("device:action", () => ({ ok: true }));
  socket.respondTo("device:event", () => ({ ok: true }));
  const client = createSessionClient({
    socket,
    clock,
    clientId: TEST_CLIENT_ID,
    logger: createRecordingLogger(),
    ackTimeoutMs: ACK_TIMEOUT_MS,
    analytics,
  });
  return { socket, analytics, client, clock };
}

async function join(harness: Harness): Promise<void> {
  const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
  harness.socket.simulateConnect();
  await joining;
}

describe("the session client and analytics", () => {
  it("AE-02 reports an action after it passed its schema, as device:<type>, once", async () => {
    const harness = createHarness();
    await join(harness);
    harness.client.sendAction(SHOCK);
    expect(harness.analytics.calls.at(-1)).toEqual({
      kind: "forward",
      family: "device",
      message: SHOCK,
    });
    expect(harness.analytics.eventNames()).toEqual(["device-joined", "device:defibrillate"]);
  });

  it("AE-02 reports an entry of the event log as device-event:<type>", async () => {
    const harness = createHarness();
    await join(harness);
    harness.client.logEvent(EVENT);
    expect(harness.analytics.calls.at(-1)).toEqual({
      kind: "forward",
      family: "device-event",
      message: EVENT,
    });
  });

  it("AE-02 reports nothing for a message that does not match its schema", async () => {
    const harness = createHarness();
    await join(harness);
    harness.client.sendAction(BAD_ACTION);
    harness.client.logEvent({ ...EVENT, seq: -1 });
    expect(harness.analytics.eventNames()).toEqual(["device-joined"]);
  });

  it("AE-02 reports nothing for a message sent after the client closed", async () => {
    const harness = createHarness();
    await join(harness);
    harness.client.leave();
    harness.client.sendAction(SHOCK);
    harness.client.logEvent(EVENT);
    expect(harness.analytics.eventNames()).toEqual(["device-joined"]);
  });

  it("AE-02 reports an action that waits for the join when the client is not joined yet, and not again when it is sent", async () => {
    const harness = createHarness();
    harness.client.sendAction(SHOCK);
    expect(harness.analytics.eventNames()).toEqual(["device:defibrillate"]);
    await join(harness);
    await flush();
    expect(harness.analytics.eventNames()).toEqual(["device:defibrillate", "device-joined"]);
  });

  it("AE-02 does not report a message again that is sent again because no answer came", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:action", () => undefined);
    await join(harness);
    harness.client.sendAction(SHOCK);
    harness.clock.advanceBy(ACK_TIMEOUT_MS);
    await flush();
    expect(harness.socket.sentOf("device:action")).toHaveLength(2);
    expect(
      harness.analytics.eventNames().filter((name) => name === "device:defibrillate"),
    ).toHaveLength(1);
  });

  it("AE-02 reports no status", async () => {
    const harness = createHarness();
    harness.socket.respondTo("device:status", () => ({ ok: true }));
    await join(harness);
    harness.client.reportStatus({});
    expect(harness.analytics.eventNames()).toEqual(["device-joined"]);
  });

  it("AE-05 makes every event of the client a participant's from the start of the join", async () => {
    const harness = createHarness();
    const joining = harness.client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    expect(harness.analytics.calls).toEqual([
      { kind: "setContext", context: { role: "participant" } },
    ]);
    harness.socket.simulateConnect();
    await joining;
  });

  it("AE-04 reports the first join: the training of the session, then device-joined with the model", async () => {
    const harness = createHarness();
    await join(harness);
    expect(harness.analytics.calls.slice(1)).toEqual([
      { kind: "joinTraining", role: "participant", sessionId: TEST_SESSION_ID },
      { kind: "track", name: "device-joined", properties: { deviceId: "monitor-l15" } },
    ]);
  });

  it("AE-04 reports no join for a reconnect", async () => {
    const harness = createHarness();
    await join(harness);
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await flush();
    expect(harness.socket.sentOf("session:join")).toHaveLength(3);
    expect(harness.analytics.eventNames()).toEqual(["device-joined"]);
  });

  it("AE-04 reports no join for a join the server refused", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "notFound" }));
    await join(harness);
    expect(harness.analytics.eventNames()).toEqual([]);
  });

  it("AE-01 works without analytics: a client made without it reports to nobody", async () => {
    const clock = createFakeClock(1000);
    const socket = new FakeSessionSocket();
    socket.respondTo("session:join", () => joinAckWire(0, clock.now() + 4000));
    socket.respondTo("time:sync", (payload) => {
      const request = TimeSyncRequestSchema.parse(payload);
      return { ok: true, clientSentAt: request.clientSentAt, sessionTimeMs: clock.now() };
    });
    socket.respondTo("device:action", () => ({ ok: true }));
    const client = createSessionClient({
      socket,
      clock,
      clientId: TEST_CLIENT_ID,
      logger: createRecordingLogger(),
    });
    const joining = client.joinAsDevice(TEST_SESSION_CODE, "monitor-l15");
    socket.simulateConnect();
    await joining;
    client.sendAction(SHOCK);
    expect(socket.sentOf("device:action")).toHaveLength(1);
  });
});
