import { afterEach, describe, expect, it } from "vitest";

import { POST_SHOCK_ISOELECTRIC_PAUSE_MS } from "@openresus/physiology";
import { EventLogEntrySchema, PatientSnapshotSchema, PresetIdSchema } from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry, ShockOutcome } from "@openresus/protocol";

import {
  FIRST_CLIENT_ID,
  deviceJoin,
  startGatewayServer,
} from "../realtime/fixtures.test-support.js";
import { TEST_START_ISO } from "../storage/fixtures.test-support.js";
import {
  FIXTURE_SESSION_ID,
  createRuntimeFixture,
  lastOf,
  tickFor,
} from "./fixtures.test-support.js";
import { TICK_INTERVAL_MS } from "./patient-session-runtime.js";
import { entriesAfter, rebuildPendingShockOutcome } from "./post-shock-restart.js";

import type { GatewayHarness, TestClient } from "../realtime/fixtures.test-support.js";
import type { Storage } from "../storage/index.js";

const PAUSE_MS = POST_SHOCK_ISOELECTRIC_PAUSE_MS;
const ROSC: ShockOutcome = { kind: "preset", presetId: PresetIdSchema.parse("rosc") };
const SHOCK_AT_MS = 5000;
const CREATED_AT_MS = Date.parse(TEST_START_ISO);
const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

function entry(
  seq: number,
  type: string,
  payload: object,
  source: "device" | "instructor" | "server" = "instructor",
  sessionTimeMs = SHOCK_AT_MS,
): EventLogEntry {
  return EventLogEntrySchema.parse({ seq, sessionTimeMs, source, type, payload });
}

/** The `shockOutcomeApplied` entry of a shock at 5000 ms (its `defibrillate` is entry 4, the outcome entry 5). */
function applied(pauseMs?: number): EventLogEntry {
  return entry(
    5,
    "shockOutcomeApplied",
    {
      shockSeq: 4,
      outcome: ROSC,
      via: "preset",
      ...(pauseMs === undefined ? {} : { isoelectricPauseMs: pauseMs }),
    },
    "server",
  );
}

const SHOCK_ENTRY = entry(
  6,
  "defibrillate",
  { energyJ: 200, synchronized: false, shockNumber: 2, at: 1 },
  "device",
);

const CANCELLING: readonly (readonly [string, EventLogEntry])[] = [
  ["setRhythm", entry(6, "setRhythm", { rhythmId: "vf" })],
  ["applyPreset", entry(6, "applyPreset", { presetId: "pea", transitionMs: 0 })],
  [
    "applyPreset with vitalsOnly",
    entry(6, "applyPreset", { presetId: "normal", transitionMs: 0, vitalsOnly: true }),
  ],
  ["setVitals", entry(6, "setVitals", { vitals: { spo2: 80 }, transitionMs: 0 })],
  ["a second defibrillate of any device", SHOCK_ENTRY],
];

const KEEPING: readonly (readonly [string, EventLogEntry])[] = [
  ["setFlags", entry(6, "setFlags", { flags: { motion: true } })],
  ["setAttachment", entry(6, "setAttachment", { attachment: "pads", value: true })],
  ["setPacingResponse", entry(6, "setPacingResponse", { captureThresholdMa: 60 })],
  ["setNextShockOutcome", entry(6, "setNextShockOutcome", { outcome: ROSC })],
  ["another device action", entry(6, "powerChanged", { on: true, at: 3 }, "device")],
  [
    "a server entry",
    entry(
      6,
      "pacingCaptureChanged",
      {
        deviceInstanceId: "00000006-0000-4000-8000-0000000000d1",
        captured: true,
        mechanical: false,
      },
      "server",
    ),
  ],
];

function readerOf(
  entries: readonly EventLogEntry[],
): (afterSeq: number) => Iterable<EventLogEntry> {
  return (afterSeq) => entries.filter((candidate) => candidate.seq > afterSeq);
}

describe("rebuildPendingShockOutcome", () => {
  it("rebuilds the outcome and its due time from the newest outcome entry with a pause", () => {
    expect(rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, readerOf([]))).toEqual({
      outcome: ROSC,
      dueAtMs: SHOCK_AT_MS + PAUSE_MS,
    });
  });

  it("reads the entries after the outcome entry only", () => {
    const afterSeqs: number[] = [];

    rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, (afterSeq) => {
      afterSeqs.push(afterSeq);
      return [];
    });

    expect(afterSeqs).toEqual([5]);
  });

  it("ignores the defibrillate of the shock itself, which comes before the outcome entry", () => {
    const own = entry(
      4,
      "defibrillate",
      { energyJ: 200, synchronized: false, shockNumber: 1, at: 1 },
      "device",
    );

    expect(rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, readerOf([own]))).toMatchObject({
      dueAtMs: 7000,
    });
  });

  it.each([
    ["no entry", undefined],
    ["an entry of another type", SHOCK_ENTRY],
    ["an outcome entry without a pause field", applied()],
    ["an outcome entry with a pause of 0", applied(0)],
  ])("rebuilds nothing from %s", (_name, newest) => {
    expect(rebuildPendingShockOutcome(newest, 0, readerOf([]))).toBeUndefined();
  });

  it.each([
    ["before", 6999, true],
    ["at", 7000, false],
    ["after", 7001, false],
  ])(
    "the end of the pause counts only when it lies after the logged time (%s the end)",
    (_name, loggedUntilMs, rebuilt) => {
      const pending = rebuildPendingShockOutcome(applied(PAUSE_MS), loggedUntilMs, readerOf([]));

      expect(pending !== undefined).toBe(rebuilt);
    },
  );

  it.each(CANCELLING)("rebuilds nothing when %s follows the outcome entry", (_name, later) => {
    expect(rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, readerOf([later]))).toBeUndefined();
  });

  it.each(KEEPING)("still rebuilds the outcome when %s follows it", (_name, later) => {
    expect(rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, readerOf([later]))).toEqual({
      outcome: ROSC,
      dueAtMs: 7000,
    });
  });

  it("finds a cancelling entry behind non-cancelling ones", () => {
    const later = [...KEEPING.map(([, kept]) => kept), SHOCK_ENTRY];

    expect(rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, readerOf(later))).toBeUndefined();
  });

  it("stops reading at the first cancelling entry", () => {
    let read = 0;

    rebuildPendingShockOutcome(applied(PAUSE_MS), 5000, function* (): Generator<EventLogEntry> {
      read += 1;
      yield SHOCK_ENTRY;
      read += 1;
      yield SHOCK_ENTRY;
    });

    expect(read).toBe(1);
  });
});

/** The paging arguments of a log read. */
interface PageRequest {
  readonly afterSeq?: number | undefined;
  readonly limit?: number | undefined;
}

describe("entriesAfter", () => {
  it("reads the log page by page until it is exhausted", () => {
    const log = Array.from({ length: 1201 }, (_, index) =>
      entry(index + 1, "setFlags", { flags: { motion: true } }),
    );
    const pages: PageRequest[] = [];
    const reader = {
      listBySession: (_sessionId: unknown, page: PageRequest = {}): readonly EventLogEntry[] => {
        pages.push(page);
        return log.filter((candidate) => candidate.seq > (page.afterSeq ?? 0)).slice(0, page.limit);
      },
    };

    const seen = [...entriesAfter(reader, FIXTURE_SESSION_ID, 100)];

    expect(seen.map((candidate) => candidate.seq)).toEqual(log.slice(100).map((c) => c.seq));
    expect(pages.map((page) => page.afterSeq)).toEqual([100, 600, 1100, 1201]);
    expect(new Set(pages.map((page) => page.limit))).toEqual(new Set([500]));
  });

  it("reads nothing from an empty tail", () => {
    const reader = { listBySession: (): readonly EventLogEntry[] => [] };

    expect([...entriesAfter(reader, FIXTURE_SESSION_ID, 7)]).toEqual([]);
  });
});

describe("the runtime after a restart", () => {
  it("applies the rebuilt outcome at its original due time, without showing asystole again", () => {
    const fixture = createRuntimeFixture({
      startMs: 6000,
      pendingShockOutcome: { outcome: ROSC, dueAtMs: 7000 },
    });

    tickFor(fixture, 1000 - TICK_INTERVAL_MS);
    expect(fixture.published.map((snapshot) => snapshot.rhythm.id)).not.toContain("asystole");
    expect(fixture.runtime.snapshot().vitals.spo2).toBe(98);
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(lastOf(fixture.published)).toMatchObject({
      sessionTimeMs: 7000,
      rhythm: { id: "sinus" },
      vitals: { hr: 100, spo2: 92 },
    });
    expect(fixture.published.map((snapshot) => snapshot.rhythm.id)).not.toContain("asystole");
  });

  it.each([7000, 7001, 9000])(
    "applies and changes nothing when the session restarts at %s, not before the due time of 7000",
    (startMs) => {
      const fixture = createRuntimeFixture({
        startMs,
        pendingShockOutcome: { outcome: ROSC, dueAtMs: 7000 },
      });

      tickFor(fixture, 5 * PAUSE_MS);

      expect(fixture.runtime.snapshot().vitals.spo2).toBe(98);
      expect(fixture.published.every((snapshot) => snapshot.vitals.spo2 === 98)).toBe(true);
    },
  );
});

interface Restart {
  readonly session: CreateSessionResponse;
  readonly storage: Storage;
}

/**
 * A session whose VF patient was shocked at 5000 ms with the armed outcome `rosc` (the pause ends
 * at 7000 ms); then `afterShock` runs on the instructor and the server stops.
 */
async function shockedAndStopped(
  afterShock?: (instructor: TestClient) => Promise<void>,
): Promise<Restart> {
  const before = await startGatewayServer();
  const session = await before.createSession();
  const device = await before.joinDevice(session);
  const instructor = await before.joinInstructor(session);
  await instructor.request("instructor:command", { type: "setRhythm", rhythmId: "vf" });
  await instructor.request("instructor:command", {
    type: "setNextShockOutcome",
    outcome: ROSC,
  });
  before.clock.advanceBy(SHOCK_AT_MS);
  await device.request("device:action", {
    type: "defibrillate",
    energyJ: 200,
    synchronized: false,
    shockNumber: 1,
    at: 1,
  });
  await afterShock?.(instructor);
  await before.app.close();
  DATABASES.push(before.storage);
  return { session, storage: before.storage };
}

/** Starts a second server on the stored session with its wall clock `sinceCreationMs` after the creation. */
async function restartedAt(restart: Restart, sinceCreationMs: number): Promise<TestClient> {
  const after = await startGatewayServer({
    storage: restart.storage,
    wallClockStartMs: CREATED_AT_MS + sinceCreationMs,
  });
  OPEN.push(after);
  const instructor = await after.joinInstructor(restart.session);
  const device = await after.connect();
  await device.join(deviceJoin(restart.session, FIRST_CLIENT_ID));
  return instructor;
}

function entriesOf(restart: Restart, type: string): readonly EventLogEntry[] {
  return restart.storage.eventLog
    .listBySession(restart.session.sessionId)
    .filter((candidate) => candidate.type === type);
}

function rhythmsOf(instructor: TestClient): readonly string[] {
  return instructor
    .payloads("patient:snapshot")
    .map((payload) => PatientSnapshotSchema.parse(payload).rhythm.id);
}

describe("a server restart during the pause", () => {
  it("applies the outcome at its original due time and writes nothing for it", async () => {
    const restart = await shockedAndStopped();
    const logged = restart.storage.eventLog.latestSeq(restart.session.sessionId);
    const instructor = await restartedAt(restart, 6000);
    const clock = OPEN[0]?.clock;
    expect(clock).toBeDefined();

    clock?.advanceBy(750);
    await instructor.roundTrip();
    expect(
      instructor
        .payloads("patient:snapshot")
        .map((payload) => PatientSnapshotSchema.parse(payload).vitals.spo2),
    ).not.toContain(92);
    clock?.advanceBy(250);
    await instructor.roundTrip();

    const newest = PatientSnapshotSchema.parse(instructor.payloads("patient:snapshot").at(-1));
    expect(newest).toMatchObject({
      sessionTimeMs: 7000,
      rhythm: { id: "sinus" },
      vitals: { spo2: 92 },
    });
    expect(rhythmsOf(instructor)).not.toContain("asystole");
    expect(restart.storage.eventLog.latestSeq(restart.session.sessionId)).toBeGreaterThanOrEqual(
      logged,
    );
    expect(entriesOf(restart, "shockOutcomeApplied")).toHaveLength(1);
    expect(entriesOf(restart, "setRhythm")).toHaveLength(1);
  });

  it("applies nothing and logs nothing when the session restarts after the due time", async () => {
    const restart = await shockedAndStopped();
    const logged = restart.storage.eventLog.latestSeq(restart.session.sessionId);
    const instructor = await restartedAt(restart, 8000);

    OPEN[0]?.clock.advanceBy(5000);
    await instructor.roundTrip();

    const spo2 = instructor
      .payloads("patient:snapshot")
      .map((payload) => PatientSnapshotSchema.parse(payload).vitals.spo2);
    expect(spo2.every((value) => value === 98)).toBe(true);
    expect(restart.storage.eventLog.latestSeq(restart.session.sessionId)).toBe(logged);
  });

  it("applies nothing when the session restarts exactly at the due time", async () => {
    const restart = await shockedAndStopped();
    const instructor = await restartedAt(restart, 7000);

    OPEN[0]?.clock.advanceBy(5000);
    await instructor.roundTrip();

    expect(
      instructor
        .payloads("patient:snapshot")
        .every((payload) => PatientSnapshotSchema.parse(payload).vitals.spo2 === 98),
    ).toBe(true);
  });

  it.each([
    ["setVitals", { type: "setVitals", vitals: { spo2: 80 }, transitionMs: 0 }],
    ["setRhythm", { type: "setRhythm", rhythmId: "pea" }],
    ["applyPreset", { type: "applyPreset", presetId: "pea", transitionMs: 0 }],
  ])("applies nothing when a %s followed the shock before the restart", async (_name, body) => {
    const restart = await shockedAndStopped(async (instructor) => {
      await instructor.request("instructor:command", body);
    });
    const instructor = await restartedAt(restart, 6000);

    OPEN[0]?.clock.advanceBy(5000);
    await instructor.roundTrip();

    expect(
      instructor
        .payloads("patient:snapshot")
        .every((payload) => PatientSnapshotSchema.parse(payload).vitals.spo2 !== 92),
    ).toBe(true);
  });

  it("applies nothing when a second shock followed the first before the restart", async () => {
    const restart = await shockedAndStopped();
    const second = await startGatewayServer({
      storage: restart.storage,
      wallClockStartMs: CREATED_AT_MS + 5500,
    });
    OPEN.push(second);
    const device = await second.connect();
    await device.join(deviceJoin(restart.session, FIRST_CLIENT_ID));
    await device.request("device:action", {
      type: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 2,
      at: 2,
    });
    await second.app.close();
    OPEN.splice(OPEN.indexOf(second), 1);

    const instructor = await restartedAt(restart, 6000);
    OPEN[0]?.clock.advanceBy(5000);
    await instructor.roundTrip();

    expect(
      instructor
        .payloads("patient:snapshot")
        .every((payload) => PatientSnapshotSchema.parse(payload).vitals.spo2 !== 92),
    ).toBe(true);
  });
});
