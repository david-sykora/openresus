import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { InstructorTokenSchema, PhaseIdSchema, TimeSyncRequestSchema } from "@openresus/protocol";

import { createRecordingSink } from "../../services/analytics/recording-sink.test-support.js";
import { FakeSessionSocket } from "../../session/fake-session-socket.test-support.js";
import {
  TEST_SESSION_ID,
  createRecordingLogger,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import { DEFAULT_ACK_TIMEOUT_MS } from "../../session/session-client.js";
import { announceLocale } from "./announce-locale.js";
import { createInstructorSessionClient } from "./instructor-session-client.js";

import type { RecordingSink } from "../../services/analytics/recording-sink.test-support.js";
import type { InstructorSessionClient } from "./instructor-session-client.js";

const TOKEN = InstructorTokenSchema.parse("A".repeat(43));

interface Harness {
  readonly client: InstructorSessionClient;
  readonly socket: FakeSessionSocket;
  readonly analytics: RecordingSink;
}

async function settle(): Promise<void> {
  for (let step = 0; step < 40; step += 1) {
    await Promise.resolve();
  }
}

function createHarness(withAnalytics = true): Harness {
  const socket = new FakeSessionSocket();
  const clock = createFakeClock(1_000);
  const analytics = createRecordingSink();
  socket.respondTo("session:join", () => ({
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: 5_000,
    snapshot: snapshotWire(1),
  }));
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    return { ok: true, clientSentAt: request.clientSentAt, sessionTimeMs: 5_000 };
  });
  socket.respondTo("instructor:command", () => ({ ok: true }));
  socket.respondTo("instructor:locale", () => ({ ok: true }));
  const client = createInstructorSessionClient({
    socket,
    clock,
    logger: createRecordingLogger(),
    httpGet: () =>
      Promise.resolve({
        status: 200,
        json: () => Promise.resolve({ entries: [], nextAfterSeq: null, imports: [] }),
      }),
    sessionId: TEST_SESSION_ID,
    token: TOKEN,
    locale: "en",
    ...(withAnalytics ? { analytics } : {}),
  });
  return { client, socket, analytics };
}

async function joined(): Promise<Harness> {
  const harness = createHarness();
  harness.socket.simulateConnect();
  await settle();
  return harness;
}

describe("the instructor client and analytics", () => {
  it("AE-02 reports a command that passed its schema, before the answer, as instructor:<type>", async () => {
    const harness = await joined();
    const sending = harness.client.send({ type: "setFlags", flags: { cprInProgress: true } });
    expect(harness.analytics.calls.at(-1)).toEqual({
      kind: "forward",
      family: "instructor",
      message: { type: "setFlags", flags: { cprInProgress: true } },
    });
    await sending;
    expect(harness.analytics.eventNames()).toEqual(["instructor-joined", "instructor:setFlags"]);
  });

  it("AE-02 reports a command the server refused, because the app sent it", async () => {
    const harness = await joined();
    harness.socket.respondTo("instructor:command", () => ({ ok: false, error: "conflict" }));
    await harness.client.send({ type: "goToPhase", phaseId: PhaseIdSchema.parse("rosc") });
    expect(harness.analytics.eventNames()).toEqual(["instructor-joined", "instructor:goToPhase"]);
  });

  it("AE-02 reports nothing for a command that was not sent: not joined, or not matching its schema", async () => {
    const harness = createHarness();
    await harness.client.send({ type: "endRun" });
    harness.socket.simulateConnect();
    await settle();
    await harness.client.send({ type: "setVitals", vitals: { hr: 9_999 }, transitionMs: 0 });
    expect(harness.socket.sentOf("instructor:command")).toHaveLength(0);
    expect(harness.analytics.eventNames()).toEqual(["instructor-joined"]);
  });

  it("AE-02 reports a language announcement as instructor:locale with the language, and none for the language of the join", async () => {
    const harness = createHarness();
    harness.client.setLocale("cs");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.analytics.eventNames()).toEqual(["instructor-joined"]);
    harness.client.setLocale("uk");
    await settle();
    harness.client.setLocale("uk");
    await settle();
    expect(harness.analytics.calls.at(-1)).toEqual({
      kind: "forward",
      family: "instructor",
      message: { type: "locale", locale: "uk" },
    });
    expect(harness.analytics.eventNames()).toEqual(["instructor-joined", "instructor:locale"]);
  });

  it("AE-02 announces a language without analytics when none is given", async () => {
    const harness = createHarness();
    await announceLocale(
      {
        socket: harness.socket,
        clock: createFakeClock(0),
        logger: createRecordingLogger(),
        timeoutMs: DEFAULT_ACK_TIMEOUT_MS,
      },
      "uk",
    );
    expect(harness.socket.sentOf("instructor:locale")).toHaveLength(1);
  });

  it("AE-04 reports the first join: the training of the session, then instructor-joined without properties", async () => {
    const harness = await joined();
    expect(harness.analytics.calls).toEqual([
      { kind: "joinTraining", role: "instructor", sessionId: TEST_SESSION_ID },
      { kind: "track", name: "instructor-joined", properties: undefined },
    ]);
    expect(JSON.stringify(harness.analytics.calls)).not.toContain(TOKEN);
  });

  it("AE-04 reports no join for a reconnect", async () => {
    const harness = await joined();
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.socket.sentOf("session:join")).toHaveLength(3);
    expect(harness.analytics.eventNames()).toEqual(["instructor-joined"]);
  });

  it("AE-04 reports no join for a join the server refused", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "unauthorized" }));
    harness.socket.simulateConnect();
    await settle();
    expect(harness.analytics.calls).toEqual([]);
  });

  it("AE-01 reports to nobody when the client has no analytics", async () => {
    const harness = createHarness(false);
    harness.socket.simulateConnect();
    await settle();
    expect(await harness.client.send({ type: "endRun" })).toEqual({ ok: true });
    expect(harness.analytics.calls).toEqual([]);
  });
});
