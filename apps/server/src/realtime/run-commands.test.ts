import { afterEach, describe, expect, it } from "vitest";

import { EventLogEntrySchema, SessionStateSchema } from "@openresus/protocol";
import type { CreateSessionResponse, SessionState } from "@openresus/protocol";

import { startGatewayServer } from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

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

interface RunRoom {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly instructor: TestClient;
}

async function setup(): Promise<RunRoom> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession();
  const instructor = await harness.joinInstructor(session);
  return { harness, session, instructor };
}

const NO_PAUSE = { paused: false, pausedTotalMs: 0, pauseStartedAtMs: null };

function lastState(client: TestClient): SessionState {
  const states = client.payloads("session:state");
  return SessionStateSchema.parse(states.at(-1));
}

function runTypesLogged(room: RunRoom): readonly string[] {
  return room.harness.storage.eventLog
    .listBySession(room.session.sessionId)
    .map((entry) => entry.type)
    .filter((type) => ["startRun", "restartCycle", "endRun"].includes(type));
}

describe("run lifecycle", () => {
  it("a session is in preparation, without any time, when an instructor joins", async () => {
    const { instructor } = await setup();
    await instructor.roundTrip();
    expect(lastState(instructor).run).toEqual({
      phase: "preparation",
      startedAtMs: null,
      endedAtMs: null,
      cycleStartedAtMs: null,
      ...NO_PAUSE,
    });
  });

  it("startRun starts the run at the command's session time and broadcasts the state", async () => {
    const room = await setup();
    const device = await room.harness.joinDevice(room.session);
    room.harness.clock.advanceBy(12_000);
    expect(await room.instructor.request("instructor:command", { type: "startRun" })).toEqual({
      ok: true,
    });
    await device.roundTrip();
    for (const client of [room.instructor, device]) {
      expect(lastState(client).run).toEqual({
        phase: "running",
        startedAtMs: 12_000,
        endedAtMs: null,
        cycleStartedAtMs: 12_000,
        ...NO_PAUSE,
      });
    }
  });

  it("logs an accepted run command as an instructor entry at its session time", async () => {
    const room = await setup();
    room.harness.clock.advanceBy(3000);
    await room.instructor.request("instructor:command", { type: "startRun" });
    room.harness.clock.advanceBy(120_000);
    await room.instructor.request("instructor:command", { type: "restartCycle" });
    const entries = room.harness.storage.eventLog.listBySession(room.session.sessionId);
    const run = entries.filter(
      (entry) => entry.type === "startRun" || entry.type === "restartCycle",
    );
    expect(
      run.map((entry) => [entry.type, entry.source, entry.sessionTimeMs, entry.payload]),
    ).toEqual([
      ["startRun", "instructor", 3000, {}],
      ["restartCycle", "instructor", 123_000, {}],
    ]);
    const live = (await room.instructor.waitForCount("event:logged", 3)).map((payload) =>
      EventLogEntrySchema.parse(payload),
    );
    expect(live.map((entry) => entry.type)).toContain("restartCycle");
  });

  it("restartCycle moves only the cycle start", async () => {
    const room = await setup();
    room.harness.clock.advanceBy(1000);
    await room.instructor.request("instructor:command", { type: "startRun" });
    room.harness.clock.advanceBy(120_000);
    await room.instructor.request("instructor:command", { type: "restartCycle" });
    await room.instructor.roundTrip();
    expect(lastState(room.instructor).run).toEqual({
      phase: "running",
      startedAtMs: 1000,
      endedAtMs: null,
      cycleStartedAtMs: 121_000,
      ...NO_PAUSE,
    });
  });

  it("endRun ends the run but not the session", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", { type: "startRun" });
    room.harness.clock.advanceBy(5000);
    expect(await room.instructor.request("instructor:command", { type: "endRun" })).toEqual({
      ok: true,
    });
    await room.instructor.roundTrip();
    const state = lastState(room.instructor);
    expect(state.run).toMatchObject({ phase: "ended", endedAtMs: 5000 });
    expect(state.status).toBe("running");
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.status).toBe("running");
  });

  it("refuses startRun outside preparation with conflict and does not log it", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", { type: "startRun" });
    const states = room.instructor.payloads("session:state").length;
    expect(await room.instructor.request("instructor:command", { type: "startRun" })).toMatchObject(
      { ok: false, error: "conflict" },
    );
    await room.instructor.request("instructor:command", { type: "endRun" });
    expect(await room.instructor.request("instructor:command", { type: "startRun" })).toMatchObject(
      { ok: false, error: "conflict" },
    );
    expect(runTypesLogged(room)).toEqual(["startRun", "endRun"]);
    await room.instructor.roundTrip();
    expect(room.instructor.payloads("session:state").length).toBe(states + 1);
  });

  it.each(["restartCycle", "endRun"] as const)(
    "refuses %s in preparation and after the end with conflict, without logging",
    async (type) => {
      const room = await setup();
      expect(await room.instructor.request("instructor:command", { type })).toMatchObject({
        ok: false,
        error: "conflict",
      });
      await room.instructor.request("instructor:command", { type: "startRun" });
      await room.instructor.request("instructor:command", { type: "endRun" });
      expect(await room.instructor.request("instructor:command", { type })).toMatchObject({
        ok: false,
        error: "conflict",
      });
      expect(runTypesLogged(room)).toEqual(["startRun", "endRun"]);
      expect(lastState(room.instructor).run.phase).toBe("ended");
    },
  );

  it("a refused run command is not activity of the session", async () => {
    const room = await setup();
    const before = room.harness.storage.sessions.findById(room.session.sessionId)?.lastActivityAt;
    room.harness.clock.advanceBy(60_000);
    await room.instructor.request("instructor:command", { type: "endRun" });
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.lastActivityAt).toBe(
      before,
    );
  });

  it.each(["preparation", "running", "ended"] as const)(
    "endSession is allowed in the %s phase",
    async (phase) => {
      const room = await setup();
      if (phase !== "preparation") {
        await room.instructor.request("instructor:command", { type: "startRun" });
      }
      if (phase === "ended") {
        await room.instructor.request("instructor:command", { type: "endRun" });
      }
      expect(await room.instructor.request("instructor:command", { type: "endSession" })).toEqual({
        ok: true,
      });
      expect(room.harness.storage.sessions.findById(room.session.sessionId)?.status).toBe("ended");
    },
  );

  it("a device cannot send a run command", async () => {
    const room = await setup();
    const device = await room.harness.joinDevice(room.session);
    expect(await device.request("instructor:command", { type: "startRun" })).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(runTypesLogged(room)).toEqual([]);
  });

  it("a run command with extra fields is invalid", async () => {
    const room = await setup();
    expect(
      await room.instructor.request("instructor:command", { type: "startRun", extra: 1 }),
    ).toMatchObject({ ok: false, error: "invalidPayload" });
  });
});

describe("run across a server restart", () => {
  async function restart(room: RunRoom): Promise<GatewayHarness> {
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({
      storage: room.harness.storage,
      wallClockStartMs: Date.parse("2026-10-11T16:14:00.000Z") + 600_000,
    });
    OPEN.push(after);
    return after;
  }

  it("rebuilds a running run from the event log", async () => {
    const room = await setup();
    room.harness.clock.advanceBy(2000);
    await room.instructor.request("instructor:command", { type: "startRun" });
    room.harness.clock.advanceBy(120_000);
    await room.instructor.request("instructor:command", { type: "restartCycle" });
    const after = await restart(room);
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();
    expect(lastState(instructor).run).toEqual({
      phase: "running",
      startedAtMs: 2000,
      endedAtMs: null,
      cycleStartedAtMs: 122_000,
      ...NO_PAUSE,
    });
  });

  it("rebuilds an ended run and keeps refusing commands that its phase refuses", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", { type: "startRun" });
    room.harness.clock.advanceBy(7000);
    await room.instructor.request("instructor:command", { type: "endRun" });
    const after = await restart(room);
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();
    expect(lastState(instructor).run).toMatchObject({ phase: "ended", endedAtMs: 7000 });
    expect(await instructor.request("instructor:command", { type: "startRun" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(await instructor.request("instructor:command", { type: "restartCycle" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
  });

  it("a restart between the commands continues the same run", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", { type: "startRun" });
    const after = await restart(room);
    const instructor = await after.joinInstructor(room.session);
    expect(await instructor.request("instructor:command", { type: "startRun" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(await instructor.request("instructor:command", { type: "restartCycle" })).toEqual({
      ok: true,
    });
    expect(await instructor.request("instructor:command", { type: "endRun" })).toEqual({
      ok: true,
    });
    expect(lastState(instructor).run.phase).toBe("ended");
  });

  it("a session whose run was never started is in preparation after a restart", async () => {
    const room = await setup();
    const after = await restart(room);
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();
    expect(lastState(instructor).run.phase).toBe("preparation");
  });
});
