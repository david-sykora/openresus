import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import {
  InstructorTokenSchema,
  PROTOCOL_VERSION,
  PhaseIdSchema,
  TextLocaleSchema,
  TimeSyncRequestSchema,
} from "@openresus/protocol";
import type { InstructorToken } from "@openresus/protocol";
import { findBuiltinScenario } from "@openresus/scenario-engine";

import { FakeSessionSocket } from "../../session/fake-session-socket.test-support.js";
import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_ID,
  createRecordingLogger,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import {
  RECONNECT_AFTER_SERVER_CLOSE_MS,
  REJOIN_RETRY_BASE_MS,
  REJOIN_RETRY_MAX_MS,
} from "../../session/reconnect-schedule.js";
import { DEFAULT_ACK_TIMEOUT_MS } from "../../session/session-client.js";
import {
  scenarioChecklist,
  scenarioDefinition,
  setImportedDefinitions,
} from "../checklist/scenario-checklist.js";
import { createInstructorSessionClient } from "./instructor-session-client.js";

import type { HttpGet } from "../../services/app-services.js";
import type { RecordingLogger } from "../../session/fixtures.test-support.js";
import type { InstructorSessionClient } from "./instructor-session-client.js";

/** 43 characters, the instructor token length. */
const TOKEN: InstructorToken = InstructorTokenSchema.parse("A".repeat(43));

interface Harness {
  readonly client: InstructorSessionClient;
  readonly socket: FakeSessionSocket;
  readonly clock: FakeClock;
  readonly logger: RecordingLogger;
  readonly paths: string[];
  readonly headers: string[];
  setHistory(handler: (afterSeq: number) => unknown): void;
  /** Decides what `GET /api/sessions/:id/imported-scenarios` answers (SI-67). */
  setImports(body: unknown): void;
}

function instructorAck(seq: number, sessionTimeMs = 5_000): Record<string, unknown> {
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs,
    snapshot: snapshotWire(seq),
  };
}

/** A `scenario:progress` payload as it arrives on the wire: `als-adult`, selected, in its first phase. */
const SCENARIO_PROGRESS = {
  scenarioId: "als-adult",
  title: "ALS dospělý",
  clockName: "od kolapsu",
  scenarioMs: 0,
  status: "selected",
  mode: "auto",
  overridden: false,
  phases: [
    {
      id: "vf-first-cycle",
      title: "VF – 1. cyklus",
      index: 0,
      state: "current",
      deterioration: false,
      taskCount: 1,
      metCount: 0,
    },
  ],
  current: {
    id: "vf-first-cycle",
    title: "VF – 1. cyklus",
    description: "Pacient bez vědomí.",
    enteredMs: 0,
    inPhaseMs: 0,
    isEnd: false,
    deterioration: false,
    tasks: [],
    transitions: [],
  },
  pending: null,
  proposal: null,
  extraCategories: [],
  summary: { met: 0, total: 1, late: 0 },
  endText: null,
};

/** The `session:state.scenario` that goes with {@link SCENARIO_PROGRESS}. */
const SCENARIO_SUMMARY = {
  scenarioId: "als-adult",
  phaseId: "vf-first-cycle",
  phaseIndex: 0,
  phaseCount: 1,
  mode: "auto",
  ended: false,
  overridden: false,
};

function record(seq: number, doseText: string): Record<string, unknown> {
  return {
    seq,
    sessionTimeMs: seq * 1_000,
    source: "instructor",
    type: "recordEvent",
    payload: { catalogueItemId: "adrenaline", doseText, route: "iv" },
  };
}

function historyBody(
  entries: readonly Record<string, unknown>[],
  nextAfterSeq: number | null,
): Record<string, unknown> {
  return { entries, nextAfterSeq };
}

async function settle(): Promise<void> {
  for (let step = 0; step < 40; step += 1) {
    await Promise.resolve();
  }
}

function createHarness(): Harness {
  const socket = new FakeSessionSocket();
  const clock = createFakeClock(1_000);
  const logger = createRecordingLogger();
  const paths: string[] = [];
  const headers: string[] = [];
  let history: (afterSeq: number) => unknown = () => historyBody([], null);
  let imports: unknown = { imports: [] };
  socket.respondTo("session:join", () => instructorAck(1));
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    return { ok: true, clientSentAt: request.clientSentAt, sessionTimeMs: 5_000 };
  });
  socket.respondTo("instructor:command", () => ({ ok: true }));
  const httpGet: HttpGet = (path, options) => {
    paths.push(path);
    const authorization = options?.headers["Authorization"];
    if (authorization !== undefined) {
      headers.push(authorization);
    }
    if (path.endsWith("/imported-scenarios")) {
      return Promise.resolve({ status: 200, json: () => Promise.resolve(imports) });
    }
    const afterSeq = Number(new URL(path, "http://localhost").searchParams.get("afterSeq"));
    return Promise.resolve({ status: 200, json: () => Promise.resolve(history(afterSeq)) });
  };
  const client = createInstructorSessionClient({
    socket,
    clock,
    logger,
    httpGet,
    sessionId: TEST_SESSION_ID,
    token: TOKEN,
    locale: "en",
  });
  return {
    client,
    socket,
    clock,
    logger,
    paths,
    headers,
    setHistory(handler: (afterSeq: number) => unknown): void {
      history = handler;
    },
    setImports(body: unknown): void {
      imports = body;
    },
  };
}

const JoinLocaleSchema = z.looseObject({ locale: TextLocaleSchema });

function loggedText(logger: RecordingLogger): string {
  return JSON.stringify(logger.entries);
}

describe("instructor session client", () => {
  it("joins as an instructor and keeps the session and the snapshot", async () => {
    const harness = createHarness();
    expect(harness.client.state()).toBe("connecting");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("joined");
    expect(harness.client.session()).toEqual(testSessionInfo());
    expect(harness.client.snapshot()?.seq).toBe(1);
    expect(harness.socket.sentOf("session:join").map((message) => message.payload)).toEqual([
      {
        protocolVersion: PROTOCOL_VERSION,
        role: "instructor",
        sessionId: TEST_SESSION_ID,
        instructorToken: TOKEN,
        locale: "en",
      },
    ]);
    expect(loggedText(harness.logger)).not.toContain(TOKEN);
    expect(harness.headers).toEqual([`Bearer ${TOKEN}`, `Bearer ${TOKEN}`]);
    expect(harness.paths[0]).toContain(`/api/sessions/${TEST_SESSION_ID}/events`);
  });

  it("sends the language on every join and the new one through instructor:locale", async () => {
    const harness = createHarness();
    harness.socket.respondTo("instructor:locale", () => ({ ok: true }));
    harness.socket.simulateConnect();
    await settle();

    harness.client.setLocale("cs");
    await settle();
    harness.client.setLocale("cs");
    await settle();

    expect(harness.socket.sentOf("instructor:locale").map((message) => message.payload)).toEqual([
      { locale: "cs" },
    ]);
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(
      harness.socket
        .sentOf("session:join")
        .map((message) => JoinLocaleSchema.parse(message.payload).locale),
    ).toEqual(["en", "cs"]);
  });

  it("a language chosen before the join goes with the join and sends no event", async () => {
    const harness = createHarness();

    harness.client.setLocale("cs");
    harness.socket.simulateConnect();
    await settle();

    expect(harness.socket.sentOf("instructor:locale")).toEqual([]);
    expect(
      harness.socket
        .sentOf("session:join")
        .map((message) => JoinLocaleSchema.parse(message.payload).locale),
    ).toEqual(["cs"]);
  });

  it("announces a language chosen while the join is on its way once the join is acknowledged", async () => {
    const harness = createHarness();
    harness.socket.respondTo("instructor:locale", () => ({ ok: true }));
    harness.socket.respondTo("session:join", () => {
      harness.client.setLocale("cs");
      return instructorAck(1);
    });

    harness.socket.simulateConnect();
    await settle();

    expect(harness.client.state()).toBe("joined");
    expect(harness.socket.sentOf("instructor:locale").map((message) => message.payload)).toEqual([
      { locale: "cs" },
    ]);
    harness.client.setLocale("cs");
    await settle();
    expect(harness.socket.sentOf("instructor:locale")).toHaveLength(1);
  });

  it("logs a language the server refused and keeps working", async () => {
    const harness = createHarness();
    harness.socket.respondTo("instructor:locale", () => ({ ok: false, error: "invalidPayload" }));
    harness.socket.simulateConnect();
    await settle();

    harness.client.setLocale("cs");
    await settle();

    expect(harness.client.state()).toBe("joined");
    expect(loggedText(harness.logger)).toContain("did not take the instructor language");
  });

  it("a refused join stops and does not retry", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "unauthorized" }));
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("refused");
    expect(harness.socket.disconnectCalls).toBe(1);
    expect(harness.socket.connectCalls).toBe(1);
    expect(loggedText(harness.logger)).not.toContain(TOKEN);
  });

  it("reconnects and joins again", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.simulateDisconnect("transport close");
    expect(harness.client.state()).toBe("reconnecting");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("joined");
    expect(harness.socket.sentOf("session:join")).toHaveLength(2);
  });

  it("MX-85 joins again after the server closed the connection without ending the training", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.simulateDisconnect("io server disconnect");
    expect(harness.client.state()).toBe("reconnecting");
    expect(harness.socket.connectCalls).toBe(1);
    harness.clock.advanceBy(RECONNECT_AFTER_SERVER_CLOSE_MS);
    expect(harness.socket.connectCalls).toBe(2);
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("joined");
    expect(harness.socket.sentOf("session:join")).toHaveLength(2);
  });

  it("MX-85 closes when the server closed the connection after the training ended", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.receive("session:state", sessionStateWire({ status: "ended" }));
    harness.socket.simulateDisconnect("io server disconnect");
    expect(harness.client.state()).toBe("closed");
    harness.clock.advanceBy(RECONNECT_AFTER_SERVER_CLOSE_MS * 10);
    expect(harness.socket.connectCalls).toBe(1);
  });

  it("MX-85 stops with full when the training already has the most instructors", async () => {
    const harness = createHarness();
    harness.socket.respondTo("session:join", () => ({ ok: false, error: "conflict" }));
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("full");
    expect(harness.socket.disconnectCalls).toBe(1);
    harness.clock.advanceBy(REJOIN_RETRY_MAX_MS * 2);
    expect(harness.socket.connectCalls).toBe(1);
  });

  it.each(["rateLimited", "internal"])(
    "MX-85 waits longer after each %s before it tries to join again",
    async (error) => {
      const harness = createHarness();
      harness.socket.respondTo("session:join", () => ({ ok: false, error }));
      harness.socket.simulateConnect();
      await settle();
      expect(harness.client.state()).toBe("connecting");
      expect(harness.socket.connectCalls).toBe(1);
      harness.clock.advanceBy(REJOIN_RETRY_BASE_MS - 1);
      expect(harness.socket.connectCalls).toBe(1);
      harness.clock.advanceBy(1);
      expect(harness.socket.connectCalls).toBe(2);
      harness.socket.simulateConnect();
      await settle();
      harness.clock.advanceBy(REJOIN_RETRY_BASE_MS * 2 - 1);
      expect(harness.socket.connectCalls).toBe(2);
      harness.clock.advanceBy(1);
      expect(harness.socket.connectCalls).toBe(3);
      harness.socket.respondTo("session:join", () => instructorAck(1));
      harness.socket.simulateConnect();
      await settle();
      expect(harness.client.state()).toBe("joined");
    },
  );

  it("MX-85 does not connect again after leave() while it waits", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.simulateDisconnect("io server disconnect");
    harness.client.leave();
    harness.clock.advanceBy(RECONNECT_AFTER_SERVER_CLOSE_MS * 10);
    expect(harness.socket.connectCalls).toBe(1);
  });

  it("registers socket listeners once across three reconnects", async () => {
    const socket = new FakeSessionSocket();
    let registrations = 0;
    const original = socket.onEvent.bind(socket);
    socket.onEvent = (event, listener): void => {
      registrations += 1;
      original(event, listener);
    };
    const harness = createHarness();
    const counting = createInstructorSessionClient({
      socket,
      clock: harness.clock,
      logger: harness.logger,
      httpGet: () =>
        Promise.resolve({ status: 200, json: () => Promise.resolve(historyBody([], null)) }),
      sessionId: TEST_SESSION_ID,
      token: TOKEN,
      locale: "en",
    });
    const once = registrations;
    socket.respondTo("session:join", () => instructorAck(1));
    socket.respondTo("time:sync", (payload) => {
      const request = TimeSyncRequestSchema.parse(payload);
      return { ok: true, clientSentAt: request.clientSentAt, sessionTimeMs: 5_000 };
    });
    socket.simulateConnect();
    await settle();
    socket.simulateDisconnect("transport close");
    socket.simulateConnect();
    await settle();
    socket.simulateDisconnect("transport close");
    socket.simulateConnect();
    await settle();
    expect(counting.state()).toBe("joined");
    expect(registrations).toBe(once);
    expect(once).toBe(8);
  });

  it("drops an invalid payload and logs a warning without the token", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.receive("patient:snapshot", { seq: "nope" });
    expect(harness.client.snapshot()?.seq).toBe(1);
    expect(
      harness.logger.entries.some((entry) => entry.message === "Dropped an invalid payload"),
    ).toBe(true);
    expect(loggedText(harness.logger)).not.toContain(TOKEN);
  });

  it("keeps a snapshot only when its seq is higher, and a join replaces it", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.receive("patient:snapshot", snapshotWire(4));
    harness.socket.receive("patient:snapshot", snapshotWire(3));
    expect(harness.client.snapshot()?.seq).toBe(4);
    harness.socket.respondTo("session:join", () => instructorAck(2));
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.snapshot()?.seq).toBe(2);
  });

  it("pages history across a gap, a duplicate and an out-of-order page", async () => {
    const harness = createHarness();
    harness.setHistory((afterSeq) => {
      if (afterSeq === 0) {
        return historyBody([record(1, "first"), record(1, "duplicate"), record(4, "fourth")], 4);
      }
      return historyBody([record(3, "third"), record(2, "second")], null);
    });
    harness.socket.simulateConnect();
    await settle();
    harness.socket.receive("event:logged", record(2, "live"));
    expect(harness.client.events().map((entry) => entry.seq)).toEqual([1, 2, 3, 4]);
    const kept = harness.client.events().find((entry) => entry.seq === 1);
    expect(kept?.type === "recordEvent" ? kept.payload.doseText : undefined).toBe("first");
    const live = harness.client.events().find((entry) => entry.seq === 2);
    expect(live?.type === "recordEvent" ? live.payload.doseText : undefined).toBe("second");
  });

  it("drops an invalid history page", async () => {
    const harness = createHarness();
    harness.setHistory(() => ({ entries: [] }));
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("joined");
    expect(harness.client.events()).toEqual([]);
    expect(harness.logger.entries.some((entry) => entry.fields["source"] === "event history")).toBe(
      true,
    );
  });

  it("OQ-329 reports the event history as loading until the first read ends, then ready", async () => {
    const harness = createHarness();
    expect(harness.client.history()).toBe("loading");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.history()).toBe("ready");
  });

  it("OQ-329 reports the event history as failed when the first read cannot be done, and ready after a later read", async () => {
    const harness = createHarness();
    harness.setHistory(() => ({ entries: [] }));
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("joined");
    expect(harness.client.history()).toBe("failed");
    harness.setHistory(() => historyBody([record(1, "first")], null));
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.history()).toBe("ready");
    expect(harness.client.events().map((entry) => entry.seq)).toEqual([1]);
  });

  it("OQ-329 keeps the history ready when a later read fails", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.history()).toBe("ready");
    harness.setHistory(() => ({ entries: [] }));
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.state()).toBe("joined");
    expect(harness.client.history()).toBe("ready");
  });

  it("maps a command to accepted or refused and sends nothing unless joined", async () => {
    const harness = createHarness();
    const early = await harness.client.send({ type: "endRun" });
    expect(early).toEqual({ ok: false, error: "unavailable" });
    expect(harness.socket.sentOf("instructor:command")).toHaveLength(0);
    harness.socket.simulateConnect();
    await settle();
    const accepted = await harness.client.send({
      type: "setFlags",
      flags: { cprInProgress: true },
    });
    expect(accepted).toEqual({ ok: true });
    harness.socket.respondTo("instructor:command", () => ({ ok: false, error: "conflict" }));
    const refused = await harness.client.send({ type: "restartCycle" });
    expect(refused).toEqual({ ok: false, error: "conflict" });
    harness.socket.simulateDisconnect("transport close");
    const dropped = await harness.client.send({ type: "endSession" });
    expect(dropped).toEqual({ ok: false, error: "unavailable" });
    expect(harness.socket.sentOf("instructor:command")).toHaveLength(2);
  });

  it.each([
    { type: "pauseRun" },
    { type: "resumeRun" },
    { type: "recordAnalysis" },
    { type: "setHemodynamics", value: "unstable", transitionMs: 5_000 },
  ] as const)("RP-01 RP-04 RP-05 sends the command %j as it is", async (command) => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();

    expect(await harness.client.send(command)).toEqual({ ok: true });

    expect(harness.socket.sentOf("instructor:command").at(-1)?.payload).toEqual(command);
  });

  it("RP-01 RP-05 stores a paused run and the hemodynamic state of the snapshot", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    const paused = {
      phase: "running",
      startedAtMs: 1_000,
      endedAtMs: null,
      cycleStartedAtMs: 1_000,
      paused: true,
      pausedTotalMs: 4_000,
      pauseStartedAtMs: 30_000,
    };

    harness.socket.receive("session:state", sessionStateWire({ run: paused }));
    harness.socket.receive("patient:snapshot", { ...snapshotWire(9), hemodynamics: "unstable" });

    expect(harness.client.sessionState()?.run).toEqual(paused);
    expect(harness.client.snapshot()?.hemodynamics).toBe("unstable");
  });

  it("RP-03 RP-04 RP-05 stores the entries of the pause, the analysis and the hemodynamic state", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    const instance = TEST_DEVICE_INSTANCE_ID;
    const entries = [
      { seq: 2, sessionTimeMs: 2_000, source: "instructor", type: "runPaused", payload: {} },
      { seq: 3, sessionTimeMs: 3_000, source: "instructor", type: "runResumed", payload: {} },
      {
        seq: 4,
        sessionTimeMs: 4_000,
        source: "device",
        type: "rhythmAnalysed",
        deviceInstanceId: instance,
        payload: { source: "device", deviceInstanceId: instance },
      },
      {
        seq: 5,
        sessionTimeMs: 5_000,
        source: "instructor",
        type: "hemodynamicsChanged",
        payload: { value: "stable" },
      },
    ];

    for (const entry of entries) {
      harness.socket.receive("event:logged", entry);
    }

    expect(harness.client.events().map((entry) => [entry.seq, entry.type])).toEqual([
      [2, "runPaused"],
      [3, "runResumed"],
      [4, "rhythmAnalysed"],
      [5, "hemodynamicsChanged"],
    ]);
  });

  it("stores device status, conditions and trends", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: { powered: false, setupProfileId: "factory" },
    });
    harness.socket.receive("device:conditions", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: { therapyCable: false },
    });
    harness.socket.receive("patient:trends", { trends: [] });
    harness.socket.receive("device:status", { deviceInstanceId: "nope" });
    expect(harness.client.statuses()).toHaveLength(1);
    expect(harness.client.conditions()[0]?.conditions).toEqual({ therapyCable: false });
    expect(harness.client.trends()).toEqual({ trends: [] });
  });

  it("SO-04 keeps the latest shock:state and drops an invalid one", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.shockState()).toBeUndefined();

    harness.socket.receive("shock:state", {
      nextOutcome: { kind: "preset", presetId: "rosc" },
    });
    expect(harness.client.shockState()).toEqual({
      nextOutcome: { kind: "preset", presetId: "rosc" },
    });
    harness.socket.receive("shock:state", { nextOutcome: { kind: "card" } });
    expect(harness.client.shockState()?.nextOutcome).toEqual({ kind: "preset", presetId: "rosc" });
    harness.socket.receive("shock:state", { nextOutcome: null });
    expect(harness.client.shockState()).toEqual({ nextOutcome: null });
  });
  it("keeps the latest scenario:progress and drops an invalid one", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.scenarioProgress()).toBeUndefined();

    harness.socket.receive("scenario:progress", SCENARIO_PROGRESS);
    expect(harness.client.scenarioProgress()?.scenarioId).toBe("als-adult");
    harness.socket.receive("scenario:progress", { ...SCENARIO_PROGRESS, status: "paused" });
    harness.socket.receive("scenario:progress", { ...SCENARIO_PROGRESS, title: "Jiný" });

    expect(harness.client.scenarioProgress()?.title).toBe("Jiný");
    expect(harness.logger.entries.length).toBeGreaterThan(0);
  });

  it("forgets the view of the scenario when session:state says there is no scenario", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    harness.socket.receive("session:state", sessionStateWire());
    harness.socket.receive("scenario:progress", SCENARIO_PROGRESS);
    expect(harness.client.scenarioProgress()).toBeDefined();

    harness.socket.receive("session:state", sessionStateWire({ scenario: SCENARIO_SUMMARY }));
    expect(harness.client.scenarioProgress()).toBeDefined();
    harness.socket.receive("session:state", sessionStateWire());

    expect(harness.client.scenarioProgress()).toBeUndefined();
  });

  it("MX-84 MX-88 tells the refusal listeners about a refused command, a command that was not sent, one that fails its schema and one without an answer, never about an accepted one", async () => {
    const harness = createHarness();
    const heard: string[] = [];
    harness.client.onRefused((command, outcome) => {
      heard.push(`${command.type}:${outcome.error}`);
    });
    // Not joined: the command is not sent and the listener hears it (MX-88).
    await harness.client.send({ type: "endRun" });
    harness.socket.simulateConnect();
    await settle();
    await harness.client.send({ type: "recordAnalysis" });
    harness.socket.respondTo("instructor:command", () => ({
      ok: false,
      error: "conflict",
      message: "wrongPhase",
    }));
    await harness.client.send({ type: "goToPhase", phaseId: PhaseIdSchema.parse("rosc") });
    // A value above the range of the schema is not sent at all.
    await harness.client.send({ type: "setVitals", vitals: { hr: 9_999 }, transitionMs: 0 });
    expect(harness.socket.sentOf("instructor:command")).toHaveLength(2);
    // No answer in time: the request ends with a timeout after the acknowledgement time.
    harness.socket.respondTo("instructor:command", () => undefined);
    const unanswered = harness.client.send({ type: "pauseRun" });
    harness.clock.advanceBy(DEFAULT_ACK_TIMEOUT_MS);
    expect(await unanswered).toEqual({ ok: false, error: "timeout" });
    expect(heard).toEqual([
      "endRun:unavailable",
      "goToPhase:conflict",
      "setVitals:invalidPayload",
      "pauseRun:timeout",
    ]);
  });

  it("MX-84 stops telling a listener that was removed and tells the others in the order they were added", async () => {
    const harness = createHarness();
    const heard: string[] = [];
    const stopFirst = harness.client.onRefused(() => {
      heard.push("first");
    });
    harness.client.onRefused(() => {
      heard.push("second");
    });
    await harness.client.send({ type: "endRun" });
    stopFirst();
    await harness.client.send({ type: "endRun" });
    expect(heard).toEqual(["first", "second", "second"]);
  });

  it("passes the reason of a refused scenario command on, and no reason when the server gave none", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();

    harness.socket.respondTo("instructor:command", () => ({
      ok: false,
      error: "conflict",
      message: "notPending",
    }));
    expect(await harness.client.send({ type: "confirmTransition" })).toEqual({
      ok: false,
      error: "conflict",
      message: "notPending",
    });
    harness.socket.respondTo("instructor:command", () => ({ ok: false, error: "conflict" }));
    expect(await harness.client.send({ type: "confirmTransition" })).toEqual({
      ok: false,
      error: "conflict",
    });
  });

  it("reads the built-in scenarios from the server once, with the instructor token", async () => {
    const harness = createHarness();
    harness.setHistory(() => []);
    harness.socket.simulateConnect();
    await settle();
    const first = await harness.client.scenarios.list("en");
    const second = await harness.client.scenarios.list("en");
    expect(first).toEqual([]);
    expect(second).toBe(first);
    expect(harness.paths.filter((path) => path === "/api/scenarios?locale=en")).toHaveLength(1);
    expect(harness.headers.filter((header) => header === `Bearer ${TOKEN}`).length).toBeGreaterThan(
      1,
    );
  });
});

describe("SI-67 the imports of the training", () => {
  /** The list of the imports as the server answers it: the built-in ALS scenario under an import id. */
  function importsBody(): unknown {
    const definition = findBuiltinScenario("als-adult");
    if (definition === undefined) {
      throw new Error("The built-in scenario als-adult does not exist");
    }
    return {
      imports: [
        {
          scenarioId: "import-0a1b2c3d",
          fileName: "my-case.yaml",
          languages: ["cs"],
          warnings: [
            { code: "unreachablePhase", path: "phases.1", params: { id: "x" } },
            { code: "deteriorationWithoutRecovery", path: "phases.2", params: { id: "y" } },
          ],
          definition: { ...definition, id: "import-0a1b2c3d" },
        },
      ],
    };
  }

  afterEach(() => {
    setImportedDefinitions([]);
  });

  it("SI-67 reads the list when the panel has joined, with the token in the header only, and keeps the entries", async () => {
    const harness = createHarness();
    harness.setImports(importsBody());
    expect(harness.client.imports.entries()).toEqual([]);
    harness.socket.simulateConnect();
    await settle();
    expect(harness.paths).toContain(`/api/sessions/${TEST_SESSION_ID}/imported-scenarios`);
    const [entry] = harness.client.imports.entries();
    expect(entry?.scenarioId).toBe("import-0a1b2c3d");
    expect(entry?.fileName).toBe("my-case.yaml");
    expect(entry?.warnings.map((warning) => warning.code)).toEqual(["unreachablePhase"]);
    expect(harness.client.imports.definitionOf("import-0a1b2c3d")?.phases.length).toBeGreaterThan(
      1,
    );
    expect(harness.client.imports.entryOf("import-unknown")).toBeUndefined();
    expect(loggedText(harness.logger)).not.toContain(TOKEN);
  });

  it("SI-68 hands the definitions to the lookups of the panel, which find the checklist of the import", async () => {
    const harness = createHarness();
    harness.setImports(importsBody());
    harness.socket.simulateConnect();
    await settle();
    const checklistId = `scenario:import-0a1b2c3d:v2`;
    expect(scenarioDefinition(checklistId)?.id).toBe("import-0a1b2c3d");
    expect(scenarioChecklist(checklistId)?.id).toBe(checklistId);
    harness.client.leave();
    expect(harness.client.imports.entries()).toEqual([]);
    expect(scenarioDefinition(checklistId)).toBeUndefined();
  });

  it("SI-67 reads the list again after a reconnect and keeps what it has when a read fails", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.imports.entries()).toEqual([]);
    harness.setImports(importsBody());
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.imports.entries()).toHaveLength(1);
    harness.setImports({ imports: "not a list" });
    harness.socket.simulateDisconnect("transport close");
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.imports.entries()).toHaveLength(1);
    expect(loggedText(harness.logger)).toContain("Dropped an invalid payload");
  });

  it("SI-67 reads the list when another panel chose an import this client does not know", async () => {
    const harness = createHarness();
    harness.socket.simulateConnect();
    await settle();
    const reads = (): number =>
      harness.paths.filter((path) => path.endsWith("/imported-scenarios")).length;
    expect(reads()).toBe(1);
    harness.setImports(importsBody());
    harness.socket.receive(
      "session:state",
      sessionStateWire({
        scenario: {
          scenarioId: "import-0a1b2c3d",
          phaseId: "vf-first-cycle",
          phaseIndex: 0,
          phaseCount: 8,
          mode: "auto",
          ended: false,
          overridden: false,
        },
      }),
    );
    await settle();
    expect(reads()).toBe(2);
    expect(harness.client.imports.entryOf("import-0a1b2c3d")?.fileName).toBe("my-case.yaml");
  });

  it("SI-67 leaves out an import whose definition is no valid scenario file", async () => {
    const harness = createHarness();
    harness.setImports({
      imports: [
        {
          scenarioId: "import-0a1b2c3d",
          fileName: "broken.yaml",
          languages: ["cs"],
          warnings: [],
          definition: { schemaVersion: 1 },
        },
      ],
    });
    harness.socket.simulateConnect();
    await settle();
    expect(harness.client.imports.entries()).toEqual([]);
  });
});
