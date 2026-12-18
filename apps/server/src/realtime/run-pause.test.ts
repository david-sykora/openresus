import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  EventLogEntrySchema,
  PatientSnapshotSchema,
  PatientTrendsSchema,
  SessionIdSchema,
  SessionStateSchema,
} from "@openresus/protocol";
import type { EventLogEntry, PatientSnapshot, RunState } from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { instructorJoin, startGatewayServer } from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

/** The end of a trend, the part of `patient:trends` the tests read. */
interface TrendEnd {
  readonly endsAtMs: number;
}

const JoinAckSnapshotSchema = z.looseObject({ snapshot: z.unknown() });

const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];
const OTHER_SESSION = "00000009-0000-4000-8000-000000000009";

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

async function command(
  room: DeviceRoom,
  body: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  return room.instructor.request("instructor:command", body);
}

/** Moves the session clock tick by tick, so the patient is evaluated as often as in a real run. */
function advance(room: DeviceRoom, ms: number): void {
  for (let elapsed = 0; elapsed < ms; elapsed += TICK_INTERVAL_MS) {
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
  }
}

async function snapshots(room: DeviceRoom): Promise<readonly PatientSnapshot[]> {
  await room.instructor.roundTrip();
  return room.instructor
    .payloads("patient:snapshot")
    .map((payload) => PatientSnapshotSchema.parse(payload));
}

async function lastSnapshot(room: DeviceRoom): Promise<PatientSnapshot> {
  const all = await snapshots(room);
  const last = all.at(-1);
  if (last === undefined) {
    throw new Error("no snapshot was published");
  }
  return last;
}

async function runOf(room: DeviceRoom): Promise<RunState> {
  await room.instructor.roundTrip();
  const state = room.instructor.payloads("session:state").at(-1);
  return SessionStateSchema.parse(state).run;
}

function logOf(room: DeviceRoom, type: string): readonly EventLogEntry[] {
  return room.harness.storage.eventLog
    .listBySession(room.session.sessionId)
    .filter((entry) => entry.type === type);
}

async function runningRoom(): Promise<DeviceRoom> {
  const room = await setupDeviceRoom(OPEN);
  advance(room, 1000);
  expect(await command(room, { type: "startRun" })).toEqual({ ok: true });
  return room;
}

describe("RP-01 pauseRun and resumeRun", () => {
  it("RP-01 pauses a running run, tells every client and logs runPaused", async () => {
    const room = await runningRoom();
    advance(room, 4000);

    expect(await command(room, { type: "pauseRun" })).toEqual({ ok: true });

    const run = await runOf(room);
    expect(run).toMatchObject({ phase: "running", paused: true, pausedTotalMs: 0 });
    expect(run.pauseStartedAtMs).toBe((run.startedAtMs ?? 0) + 4000);
    await room.first.roundTrip();
    const seen = SessionStateSchema.parse(room.first.payloads("session:state").at(-1));
    expect(seen.run).toEqual(run);
    const [entry] = logOf(room, "runPaused");
    expect(entry).toMatchObject({
      source: "instructor",
      sessionTimeMs: run.pauseStartedAtMs,
      payload: {},
    });
  });

  it("RP-01 resumes a paused run, adds the pause to the paused time and logs runResumed", async () => {
    const room = await runningRoom();
    advance(room, 4000);
    await command(room, { type: "pauseRun" });
    advance(room, 30_000);

    expect(await command(room, { type: "resumeRun" })).toEqual({ ok: true });

    const run = await runOf(room);
    expect(run).toMatchObject({
      phase: "running",
      paused: false,
      pausedTotalMs: 30_000,
      pauseStartedAtMs: null,
    });
    expect(run.cycleStartedAtMs).toBe((run.startedAtMs ?? 0) + 30_000);
    expect(logOf(room, "runResumed")).toHaveLength(1);
  });

  it("RP-01 refuses a repeated pauseRun and a resumeRun without a pause with conflict, and does not log them", async () => {
    const room = await runningRoom();

    expect(await command(room, { type: "resumeRun" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    await command(room, { type: "pauseRun" });
    expect(await command(room, { type: "pauseRun" })).toMatchObject({
      ok: false,
      error: "conflict",
    });

    expect(logOf(room, "runPaused")).toHaveLength(1);
    expect(logOf(room, "runResumed")).toHaveLength(0);
  });

  it("RP-01 refuses pauseRun and resumeRun before the run starts and after it ended", async () => {
    const room = await setupDeviceRoom(OPEN);
    for (const type of ["pauseRun", "resumeRun"]) {
      expect(await command(room, { type })).toMatchObject({ ok: false, error: "conflict" });
    }
    await command(room, { type: "startRun" });
    await command(room, { type: "endRun" });
    for (const type of ["pauseRun", "resumeRun"]) {
      expect(await command(room, { type })).toMatchObject({ ok: false, error: "conflict" });
    }
    expect(logOf(room, "runPaused")).toHaveLength(0);
  });

  it("RP-01 ends a pause that goes on with the run", async () => {
    const room = await runningRoom();
    await command(room, { type: "pauseRun" });
    advance(room, 6000);

    expect(await command(room, { type: "endRun" })).toEqual({ ok: true });

    expect(await runOf(room)).toMatchObject({
      phase: "ended",
      paused: false,
      pausedTotalMs: 6000,
      pauseStartedAtMs: null,
    });
  });

  it("RP-01 does not let a device send pauseRun or resumeRun", async () => {
    const room = await runningRoom();

    for (const type of ["pauseRun", "resumeRun"]) {
      expect(await room.first.request("instructor:command", { type })).toMatchObject({
        ok: false,
        error: "unauthorized",
      });
    }
    expect(logOf(room, "runPaused")).toHaveLength(0);
  });

  it.each(["pauseRun", "resumeRun"])("RP-01 refuses %s with an extra field", async (type) => {
    const room = await runningRoom();

    expect(await command(room, { type, extra: 1 })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });
});

describe("RP-02 a paused run stands still", () => {
  it("RP-02 publishes the frozen session time while paused and continues from it after the resume", async () => {
    const room = await runningRoom();
    advance(room, 3000);
    await command(room, { type: "pauseRun" });
    const before = (await snapshots(room)).length;
    advance(room, 10_000);

    const during = (await snapshots(room)).slice(before);
    const frozenAt = (await runOf(room)).pauseStartedAtMs;
    expect(during.length).toBeGreaterThan(0);
    expect(new Set(during.map((snapshot) => snapshot.sessionTimeMs))).toEqual(new Set([frozenAt]));

    await command(room, { type: "resumeRun" });
    advance(room, 2000);
    const after = await lastSnapshot(room);
    expect(after.sessionTimeMs).toBe((frozenAt ?? 0) + 2000);
  });

  it("RP-02 holds a vital transition and the rhythm rate that follows it, and finishes them after the resume", async () => {
    const room = await runningRoom();
    await command(room, {
      type: "setVitals",
      vitals: { spo2: 80, hr: 125 },
      transitionMs: 10_000,
    });
    advance(room, 2000);
    await command(room, { type: "pauseRun" });
    const atPause = await lastSnapshot(room);

    advance(room, 20_000);

    const held = await lastSnapshot(room);
    expect(held.vitals.spo2).toBe(94);
    expect(held.vitals.hr).toBe(atPause.vitals.hr);
    expect(held.rhythm.rateBpm).toBe(atPause.rhythm.rateBpm);
    expect(held.rhythm.rateBpm).toBeLessThan(100);

    await command(room, { type: "resumeRun" });
    advance(room, 4000);
    const moving = await lastSnapshot(room);
    expect(moving.vitals.spo2).toBe(87);
    advance(room, 6000);
    const done = await lastSnapshot(room);
    expect(done.vitals.spo2).toBe(80);
    expect(done.vitals.hr).toBe(125);
    expect(done.rhythm.rateBpm).toBe(125);
  });

  it("RP-02 does not advance the cycle clock while paused", async () => {
    const room = await runningRoom();
    advance(room, 5000);
    await command(room, { type: "restartCycle" });
    const cycleStart = (await runOf(room)).cycleStartedAtMs ?? 0;
    advance(room, 20_000);
    await command(room, { type: "pauseRun" });
    const pausedAt = (await runOf(room)).pauseStartedAtMs ?? 0;
    advance(room, 90_000);

    await command(room, { type: "resumeRun" });

    const run = await runOf(room);
    expect(run.pausedTotalMs).toBe(90_000);
    expect(run.cycleStartedAtMs).toBe(cycleStart + 90_000);
    // The cycle clock reads the session time minus its start: 20 s at the resume, not 110 s.
    expect(pausedAt + 90_000 - (run.cycleStartedAtMs ?? 0)).toBe(20_000);
  });

  it("RP-02 applies a command of the instructor while paused at the frozen time", async () => {
    const room = await runningRoom();
    advance(room, 3000);
    await command(room, { type: "pauseRun" });
    const frozenAt = (await runOf(room)).pauseStartedAtMs ?? 0;
    advance(room, 8000);

    expect(await command(room, { type: "setRhythm", rhythmId: "vf" })).toEqual({ ok: true });
    advance(room, TICK_INTERVAL_MS);

    const snapshot = await lastSnapshot(room);
    expect(snapshot.rhythm).toMatchObject({ id: "vf", startedAtMs: frozenAt });
    expect(snapshot.sessionTimeMs).toBe(frozenAt);
  });

  it("RP-02 accepts a device action that changes the patient while paused and applies it at the frozen time", async () => {
    const room = await runningRoom();
    await command(room, { type: "setAttachment", attachment: "pads", value: true });
    advance(room, 3000);
    await command(room, { type: "pauseRun" });
    const frozenAt = (await runOf(room)).pauseStartedAtMs ?? 0;
    advance(room, 8000);

    expect(
      await room.first.request("device:action", {
        type: "pacingChanged",
        on: true,
        rateBpm: 120,
        currentMa: 100,
        mode: "nonDemand",
        paused: false,
        at: 5000,
      }),
    ).toEqual({ ok: true });
    advance(room, TICK_INTERVAL_MS);

    const snapshot = await lastSnapshot(room);
    expect(snapshot.sessionTimeMs).toBe(frozenAt);
    expect(snapshot.flags.pacingCaptured).toBe(true);
    expect(snapshot.vitals.hr).toBe(120);
  });

  it("RP-02 counts the isoelectric pause of a shock on the simulation time after an earlier pause", async () => {
    const room = await runningRoom();
    await command(room, { type: "setRhythm", rhythmId: "vf" });
    advance(room, 1000);
    await command(room, { type: "pauseRun" });
    advance(room, 60_000);
    await command(room, { type: "resumeRun" });
    await command(room, {
      type: "setNextShockOutcome",
      outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 70 },
    });

    await room.first.request("device:action", {
      type: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 1,
      at: 1,
    });
    advance(room, TICK_INTERVAL_MS);
    expect((await lastSnapshot(room)).rhythm.id).toBe("asystole");
    advance(room, 2500);

    expect((await lastSnapshot(room)).rhythm).toMatchObject({ id: "sinus", rateBpm: 70 });
  });
});

describe("RP-08 the pause in the record", () => {
  function parsed(room: DeviceRoom): readonly EventLogEntry[] {
    return room.harness.storage.eventLog
      .listBySession(room.session.sessionId)
      .map((entry) => EventLogEntrySchema.parse(entry));
  }

  it("RP-08 stores the pause entries in order and lists them in the record of the session", async () => {
    const room = await runningRoom();
    await command(room, { type: "pauseRun" });
    advance(room, 5000);
    await command(room, { type: "resumeRun" });

    const types = parsed(room).map((entry) => entry.type);

    expect(types.filter((type) => ["startRun", "runPaused", "runResumed"].includes(type))).toEqual([
      "startRun",
      "runPaused",
      "runResumed",
    ]);
    expect(types).not.toContain("pauseRun");
    expect(types).not.toContain("resumeRun");
  });

  async function restart(room: DeviceRoom): Promise<GatewayHarness> {
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({
      storage: room.harness.storage,
      wallClockStartMs: Date.parse("2026-10-11T16:14:00.000Z") + 600_000,
    });
    OPEN.push(after);
    return after;
  }

  it("RP-08 rebuilds the paused time and a pause that goes on when the session is activated again", async () => {
    const room = await runningRoom();
    await command(room, { type: "pauseRun" });
    advance(room, 5000);
    await command(room, { type: "resumeRun" });
    advance(room, 2000);
    await command(room, { type: "pauseRun" });
    const before = await runOf(room);

    const after = await restart(room);
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();

    const rebuilt = SessionStateSchema.parse(instructor.payloads("session:state").at(-1)).run;
    expect(before).toMatchObject({ paused: true, pausedTotalMs: 5000 });
    expect(rebuilt).toEqual(before);
  });

  it("RP-08 rebuilds a run that was resumed with its paused time", async () => {
    const room = await runningRoom();
    await command(room, { type: "pauseRun" });
    advance(room, 7000);
    await command(room, { type: "resumeRun" });
    const before = await runOf(room);

    const after = await restart(room);
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();

    const rebuilt = SessionStateSchema.parse(instructor.payloads("session:state").at(-1)).run;
    expect(rebuilt).toEqual(before);
    expect(rebuilt).toMatchObject({ paused: false, pausedTotalMs: 7000 });
  });

  it("RP-08 lists the pause entries in the event listing of the session", async () => {
    const room = await runningRoom();
    await command(room, { type: "pauseRun" });
    await command(room, { type: "resumeRun" });

    const listed = room.harness.storage.eventLog.pauseEntries(room.session.sessionId);

    expect(listed.map((entry) => entry.type)).toEqual(["runPaused", "runResumed"]);
    expect(
      room.harness.storage.eventLog.pauseEntries(SessionIdSchema.parse(OTHER_SESSION)),
    ).toEqual([]);
  });
});

describe("the times clients see after a pause are session times", () => {
  async function trendsOf(room: DeviceRoom): Promise<readonly TrendEnd[]> {
    await room.instructor.roundTrip();
    const last = room.instructor.payloads("patient:trends").at(-1);
    return PatientTrendsSchema.parse(last).trends;
  }

  it("RP-02 gives a rhythm set after a pause the session time of the command as its anchor", async () => {
    const room = await runningRoom();
    advance(room, 2000);
    await command(room, { type: "pauseRun" });
    advance(room, 30_000);
    await command(room, { type: "resumeRun" });
    advance(room, 1000);

    await command(room, { type: "setRhythm", rhythmId: "vf" });
    advance(room, TICK_INTERVAL_MS);

    const snapshot = await lastSnapshot(room);
    const [entry] = logOf(room, "setRhythm");
    expect(snapshot.rhythm.id).toBe("vf");
    expect(snapshot.rhythm.startedAtMs).toBe(entry?.sessionTimeMs);
    expect(snapshot.sessionTimeMs).toBe((entry?.sessionTimeMs ?? 0) - 30_000 + TICK_INTERVAL_MS);
  });

  it("RP-02 re-anchors the first rate step after two pauses on a beat the devices draw", async () => {
    const room = await runningRoom();
    advance(room, 2000);
    const first = await lastSnapshot(room);
    advance(room, 300);
    await command(room, { type: "pauseRun" });
    advance(room, 30_250);
    await command(room, { type: "resumeRun" });
    advance(room, 1000);
    await command(room, { type: "pauseRun" });
    advance(room, 5_000);
    await command(room, { type: "resumeRun" });
    advance(room, 1000);
    const old = await lastSnapshot(room);

    await command(room, { type: "setVitals", vitals: { hr: 120 }, transitionMs: 0 });
    advance(room, TICK_INTERVAL_MS);
    const stepped = await lastSnapshot(room);

    // 80 bpm is a beat every 750 ms; the devices draw the old anchor on the session clock.
    expect(old.rhythm.rateBpm).toBe(80);
    expect(old.rhythm.startedAtMs - first.rhythm.startedAtMs).toBe(30_250 + 5_000);
    expect(stepped.rhythm.rateBpm).toBe(120);
    expect(stepped.rhythm.startedAtMs).toBeGreaterThan(old.rhythm.startedAtMs);
    expect((stepped.rhythm.startedAtMs - old.rhythm.startedAtMs) % 750).toBe(0);
    expect(stepped.rhythm.startedAtMs).toBeLessThanOrEqual(
      (await runOf(room)).pausedTotalMs + stepped.sessionTimeMs,
    );
  });

  it("RP-02 keeps one anchor for a rhythm set during a pause and moves it by the pause at the resume", async () => {
    const room = await runningRoom();
    advance(room, 3000);
    await command(room, { type: "pauseRun" });
    const pausedAt = (await runOf(room)).pauseStartedAtMs ?? 0;
    advance(room, 8000);
    await command(room, { type: "setRhythm", rhythmId: "vf" });
    advance(room, TICK_INTERVAL_MS);
    const during = await lastSnapshot(room);

    advance(room, 4000);
    await command(room, { type: "resumeRun" });
    const resumed = await lastSnapshot(room);

    expect(during.rhythm.startedAtMs).toBe(pausedAt);
    expect(resumed.seq).toBeGreaterThan(during.seq);
    expect(resumed.rhythm.seed).toBe(during.rhythm.seed);
    expect(resumed.rhythm.startedAtMs).toBe(pausedAt + 12_250);
    expect(logOf(room, "setRhythm")).toHaveLength(1);
  });

  it("RP-02 publishes a snapshot at the resume, with the anchors moved by the pause", async () => {
    const room = await runningRoom();
    advance(room, 2000);
    const before = await lastSnapshot(room);
    await command(room, { type: "pauseRun" });
    advance(room, 20_000);

    await command(room, { type: "resumeRun" });

    const after = await lastSnapshot(room);
    expect(after.seq).toBeGreaterThan(before.seq);
    expect(after.rhythm.startedAtMs - before.rhythm.startedAtMs).toBe(20_000);
    expect(after.respiration.startedAtMs - before.respiration.startedAtMs).toBe(20_000);
    expect(after.ecgPathology.sinceMs - before.ecgPathology.sinceMs).toBe(20_000);
  });

  it("RP-02 sends a client that joins after a pause the same anchors and trend ends as the broadcast", async () => {
    const room = await runningRoom();
    await command(room, { type: "setVitals", vitals: { spo2: 80 }, transitionMs: 40_000 });
    advance(room, 2000);
    await command(room, { type: "pauseRun" });
    advance(room, 20_000);
    await command(room, { type: "resumeRun" });
    const broadcast = await lastSnapshot(room);
    const trends = await trendsOf(room);

    const late = await room.harness.connect();
    const result = await late.join(instructorJoin(room.session));
    await late.roundTrip();

    expect(result).toMatchObject({ ok: true, snapshot: { seq: broadcast.seq } });
    const ack = PatientSnapshotSchema.parse(JoinAckSnapshotSchema.parse(result).snapshot);
    expect(ack.rhythm.startedAtMs).toBe(broadcast.rhythm.startedAtMs);
    expect(ack.respiration.startedAtMs).toBe(broadcast.respiration.startedAtMs);
    expect(PatientTrendsSchema.parse(late.payloads("patient:trends").at(-1)).trends).toEqual(
      trends,
    );
    expect(trends).toHaveLength(1);
    expect(trends[0]?.endsAtMs).toBeGreaterThan(20_000 + 40_000);
  });

  it("RP-02 keeps the end of a trend on the session clock across a pause", async () => {
    const room = await runningRoom();
    await command(room, { type: "setVitals", vitals: { spo2: 80 }, transitionMs: 10_000 });
    const startedAt = (await runOf(room)).startedAtMs ?? 0;
    advance(room, 2000);
    const before = await trendsOf(room);
    await command(room, { type: "pauseRun" });
    advance(room, 20_000);
    await command(room, { type: "resumeRun" });

    const after = await trendsOf(room);

    expect(before).toHaveLength(1);
    expect(after).toHaveLength(1);
    expect((after[0]?.endsAtMs ?? 0) - (before[0]?.endsAtMs ?? 0)).toBe(20_000);
    expect(after[0]?.endsAtMs).toBeGreaterThan(startedAt + 10_000);
  });

  it("logs a capture change that happens during a pause at the session time of the report", async () => {
    const room = await runningRoom();
    await command(room, { type: "setAttachment", attachment: "pads", value: true });
    advance(room, 3000);
    await command(room, { type: "pauseRun" });
    advance(room, 8000);
    await room.first.request("device:action", {
      type: "pacingChanged",
      on: true,
      rateBpm: 120,
      currentMa: 100,
      mode: "nonDemand",
      paused: false,
      at: 5000,
    });
    advance(room, TICK_INTERVAL_MS);
    await room.instructor.roundTrip();

    const pacing = logOf(room, "pacingChanged")[0];
    const capture = logOf(room, "pacingCaptureChanged")[0];
    expect(capture).toBeDefined();
    // Reported by the next tick, at the session time (not the frozen simulation time).
    const lateMs = (capture?.sessionTimeMs ?? 0) - (pacing?.sessionTimeMs ?? 0);
    expect(lateMs).toBeGreaterThan(0);
    expect(lateMs).toBeLessThanOrEqual(TICK_INTERVAL_MS);
    expect(capture?.seq).toBeGreaterThan(pacing?.seq ?? Infinity);
  });
});
