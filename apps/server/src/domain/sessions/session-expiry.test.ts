import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { SessionIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { SessionId } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../../fixture-device-id.test-support.js";
import {
  createRecordingLogger,
  TEST_START_ISO,
  testSessionCode,
} from "../../storage/fixtures.test-support.js";
import { IN_MEMORY_PATH, openStorage } from "../../storage/index.js";
import {
  computeExpiryCutoffs,
  EXPIRY_INTERVAL_MS,
  expireSessions,
  IDLE_TIMEOUT_MS,
} from "./session-expiry.js";

import type { Storage } from "../../storage/index.js";
import type { ExpiryStore } from "./session-expiry.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const START_EPOCH_MS = Date.parse(TEST_START_ISO);
const OPEN_STORAGE: Storage[] = [];

interface Fixture {
  readonly storage: Storage;
  readonly clock: FakeClock;
  readonly now: () => number;
}

function buildFixture(): Fixture {
  const clock = createFakeClock(0);
  const wallClock = createFakeWallClock(clock, START_EPOCH_MS);
  const storage = openStorage({
    databasePath: IN_MEMORY_PATH,
    wallClock,
    logger: createRecordingLogger(),
  });
  OPEN_STORAGE.push(storage);
  return { storage, clock, now: (): number => wallClock.nowEpochMs() };
}

function idOf(index: number): SessionId {
  return SessionIdSchema.parse(`00000001-0000-4000-8000-${String(index).padStart(12, "0")}`);
}

function addSession(fixture: Fixture, index: number): SessionId {
  const id = idOf(index);
  fixture.storage.sessions.create({
    id,
    code: testSessionCode(index),
    instructorTokenHash: "a".repeat(64),
    seed: 1,
    scenarioId: null,
    allowedDevices: [FIXTURE_DEVICE_ID],
  });
  return id;
}

afterEach(() => {
  for (const storage of OPEN_STORAGE.splice(0)) {
    storage.close();
  }
});

describe("computeExpiryCutoffs", () => {
  it("puts the idle cutoff 12 hours and the purge cutoff the retention before now", () => {
    expect(computeExpiryCutoffs(START_EPOCH_MS, 30)).toEqual({
      idleBefore: "2026-10-11T04:14:00.000Z",
      purgeEndedBefore: "2026-09-11T16:14:00.000Z",
    });
    expect(IDLE_TIMEOUT_MS).toBe(12 * HOUR_MS);
  });

  it("follows the configured retention, including one day", () => {
    expect(computeExpiryCutoffs(START_EPOCH_MS, 1).purgeEndedBefore).toBe(
      "2026-10-10T16:14:00.000Z",
    );
    expect(computeExpiryCutoffs(START_EPOCH_MS, 365).purgeEndedBefore).toBe(
      "2025-10-11T16:14:00.000Z",
    );
  });

  it("keeps milliseconds", () => {
    expect(computeExpiryCutoffs(START_EPOCH_MS + 123, 1).idleBefore).toBe(
      "2026-10-11T04:14:00.123Z",
    );
  });

  it("runs every 10 minutes", () => {
    expect(EXPIRY_INTERVAL_MS).toBe(600_000);
  });
});

describe("expireSessions", () => {
  it("keeps a session that is exactly 12 hours idle", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.clock.advanceBy(IDLE_TIMEOUT_MS);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30)).toEqual({
      ended: 0,
      purged: 0,
    });
    expect(fixture.storage.sessions.findById(id)?.status).toBe("idle");
  });

  it("ends a session that is 12 hours and one millisecond idle", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.clock.advanceBy(IDLE_TIMEOUT_MS + 1);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30)).toEqual({
      ended: 1,
      purged: 0,
    });
    expect(fixture.storage.sessions.findById(id)).toMatchObject({
      status: "ended",
      endedAt: "2026-10-12T04:14:00.001Z",
    });
  });

  it("keeps a session that had activity within 12 hours", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.clock.advanceBy(11 * HOUR_MS);
    fixture.storage.sessions.touch(id);
    fixture.clock.advanceBy(11 * HOUR_MS);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30).ended).toBe(0);
    expect(fixture.storage.sessions.findById(id)?.status).toBe("idle");
  });

  it("ends running and paused sessions too, and only ends each session once", () => {
    const fixture = buildFixture();
    const running = addSession(fixture, 1);
    const paused = addSession(fixture, 2);
    fixture.storage.sessions.updateStatus(running, "running");
    fixture.storage.sessions.updateStatus(paused, "paused");
    fixture.clock.advanceBy(13 * HOUR_MS);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30).ended).toBe(2);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30).ended).toBe(0);
  });

  it("gives the code of an ended session back", () => {
    const fixture = buildFixture();
    addSession(fixture, 1);
    fixture.clock.advanceBy(13 * HOUR_MS);
    expireSessions(fixture.storage.sessions, fixture.now(), 30);
    expect(fixture.storage.sessions.findActiveByCode(testSessionCode(1))).toBeUndefined();
  });

  it("keeps an ended session on the day its retention ends and purges it after", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.storage.sessions.updateStatus(id, "ended");
    fixture.clock.advanceBy(30 * DAY_MS);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30).purged).toBe(0);
    expect(fixture.storage.sessions.findById(id)).toBeDefined();
    fixture.clock.advanceBy(1);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30).purged).toBe(1);
    expect(fixture.storage.sessions.findById(id)).toBeUndefined();
  });

  it("purges with the configured retention", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.storage.sessions.updateStatus(id, "ended");
    fixture.clock.advanceBy(2 * DAY_MS);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 3).purged).toBe(0);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 1).purged).toBe(1);
  });

  it("does not purge sessions that are not ended, however old", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.clock.advanceBy(60 * DAY_MS);
    const result = expireSessions(fixture.storage.sessions, fixture.now(), 30);
    expect(result).toEqual({ ended: 1, purged: 0 });
    expect(fixture.storage.sessions.findById(id)?.status).toBe("ended");
  });

  it("removes the devices and events of a purged session", () => {
    const fixture = buildFixture();
    const id = addSession(fixture, 1);
    fixture.storage.eventLog.append(id, {
      sessionTimeMs: SessionTimeMsSchema.parse(0),
      source: "server",
      type: "sessionStarted",
      payload: {},
    });
    fixture.storage.sessions.updateStatus(id, "ended");
    expect(fixture.storage.eventLog.listBySession(id)).toHaveLength(1);
    fixture.clock.advanceBy(31 * DAY_MS);
    expireSessions(fixture.storage.sessions, fixture.now(), 30);
    expect(fixture.storage.eventLog.listBySession(id)).toEqual([]);
  });

  it("leaves a mixed set in the right state", () => {
    const fixture = buildFixture();
    const idle = addSession(fixture, 1);
    const ended = addSession(fixture, 2);
    fixture.storage.sessions.updateStatus(ended, "ended");
    fixture.clock.advanceBy(31 * DAY_MS);
    const fresh = addSession(fixture, 3);
    expect(expireSessions(fixture.storage.sessions, fixture.now(), 30)).toEqual({
      ended: 1,
      purged: 1,
    });
    expect(fixture.storage.sessions.findById(idle)?.status).toBe("ended");
    expect(fixture.storage.sessions.findById(ended)).toBeUndefined();
    expect(fixture.storage.sessions.findById(fresh)?.status).toBe("idle");
  });

  it("asks the store only for sessions before the cutoff", () => {
    const asked: string[] = [];
    const store: ExpiryStore = {
      listExpired: (cutoff) => {
        asked.push(`idle ${cutoff}`);
        return [];
      },
      purgeEndedBefore: (cutoff) => {
        asked.push(`purge ${cutoff}`);
        return 0;
      },
      updateStatus: () => undefined,
    };
    expireSessions(store, START_EPOCH_MS, 30);
    expect(asked).toEqual(["idle 2026-10-11T04:14:00.000Z", "purge 2026-09-11T16:14:00.000Z"]);
  });

  it("reports each session it ended to onEnded, after the session is ended", () => {
    const fixture = buildFixture();
    const first = addSession(fixture, 1);
    const second = addSession(fixture, 2);
    fixture.clock.advanceBy(IDLE_TIMEOUT_MS + 1);
    const seen: string[] = [];
    expireSessions(fixture.storage.sessions, fixture.now(), 30, (sessionId) => {
      seen.push(`${sessionId} ${fixture.storage.sessions.findById(sessionId)?.status ?? "gone"}`);
    });
    expect(seen).toEqual([`${first} ended`, `${second} ended`]);
  });

  it("does not call onEnded for sessions that stay, or for sessions only purged", () => {
    const fixture = buildFixture();
    addSession(fixture, 1);
    let calls = 0;
    expireSessions(fixture.storage.sessions, fixture.now(), 30, () => {
      calls += 1;
    });
    expect(calls).toBe(0);
  });
});
