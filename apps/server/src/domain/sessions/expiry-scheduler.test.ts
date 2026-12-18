import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { SessionIdSchema } from "@openresus/protocol";
import type { SessionId } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../../fixture-device-id.test-support.js";
import {
  createRecordingLogger,
  TEST_START_ISO,
  testSessionCode,
} from "../../storage/fixtures.test-support.js";
import { IN_MEMORY_PATH, openStorage } from "../../storage/index.js";
import { startExpiryScheduler } from "./expiry-scheduler.js";
import { EXPIRY_INTERVAL_MS } from "./session-expiry.js";

import type { Storage } from "../../storage/index.js";
import type { ExpiryFailure, ExpiryLogger, ExpiryScheduler } from "./expiry-scheduler.js";
import type { ExpiryStore, ExpiryResult } from "./session-expiry.js";

const HOUR_MS = 60 * 60 * 1000;
const OPEN_STORAGE: Storage[] = [];
const OPEN_SCHEDULERS: ExpiryScheduler[] = [];

interface Reports {
  readonly infos: ExpiryResult[];
  readonly errors: ExpiryFailure[];
  readonly logger: ExpiryLogger;
}

function createReports(): Reports {
  const infos: ExpiryResult[] = [];
  const errors: ExpiryFailure[] = [];
  return {
    infos,
    errors,
    logger: {
      info: (context: ExpiryResult): void => {
        infos.push(context);
      },
      error: (context: ExpiryFailure): void => {
        errors.push(context);
      },
    },
  };
}

interface Fixture {
  readonly storage: Storage;
  readonly clock: FakeClock;
  readonly reports: Reports;
  readonly start: (
    sessions?: ExpiryStore,
    onSessionEnded?: (sessionId: SessionId) => void,
  ) => ExpiryScheduler;
}

function buildFixture(): Fixture {
  const clock = createFakeClock(0);
  const wallClock = createFakeWallClock(clock, Date.parse(TEST_START_ISO));
  const storage = openStorage({
    databasePath: IN_MEMORY_PATH,
    wallClock,
    logger: createRecordingLogger(),
  });
  OPEN_STORAGE.push(storage);
  const reports = createReports();
  return {
    storage,
    clock,
    reports,
    start: (
      sessions: ExpiryStore = storage.sessions,
      onSessionEnded?: (sessionId: SessionId) => void,
    ): ExpiryScheduler => {
      const scheduler = startExpiryScheduler({
        clock,
        wallClock,
        sessions,
        retentionDays: 30,
        logger: reports.logger,
        ...(onSessionEnded === undefined ? {} : { onSessionEnded }),
      });
      OPEN_SCHEDULERS.push(scheduler);
      return scheduler;
    },
  };
}

function addSession(storage: Storage, index: number): SessionId {
  const id = SessionIdSchema.parse(`00000001-0000-4000-8000-${String(index).padStart(12, "0")}`);
  storage.sessions.create({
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
  for (const scheduler of OPEN_SCHEDULERS.splice(0)) {
    scheduler.stop();
  }
  for (const storage of OPEN_STORAGE.splice(0)) {
    storage.close();
  }
});

describe("startExpiryScheduler", () => {
  it("does not run before the first interval has passed", () => {
    const fixture = buildFixture();
    const id = addSession(fixture.storage, 1);
    fixture.start();
    fixture.clock.advanceBy(13 * HOUR_MS);
    expect(fixture.storage.sessions.findById(id)?.status).toBe("ended");
  });

  it("tells onSessionEnded about every session a run ended", () => {
    const fixture = buildFixture();
    const first = addSession(fixture.storage, 1);
    const second = addSession(fixture.storage, 2);
    const ended: SessionId[] = [];
    fixture.start(undefined, (sessionId) => {
      ended.push(sessionId);
    });
    fixture.clock.advanceBy(12 * HOUR_MS + EXPIRY_INTERVAL_MS);
    expect(ended).toEqual([first, second]);
    fixture.clock.advanceBy(EXPIRY_INTERVAL_MS);
    expect(ended).toHaveLength(2);
  });

  it("runs every 10 minutes on the injected clock, not earlier", () => {
    const fixture = buildFixture();
    let runs = 0;
    fixture.start({
      listExpired: () => {
        runs += 1;
        return [];
      },
      purgeEndedBefore: () => 0,
      updateStatus: () => undefined,
    });
    fixture.clock.advanceBy(EXPIRY_INTERVAL_MS - 1);
    expect(runs).toBe(0);
    fixture.clock.advanceBy(1);
    expect(runs).toBe(1);
    fixture.clock.advanceBy(EXPIRY_INTERVAL_MS);
    expect(runs).toBe(2);
    fixture.clock.advanceBy(3 * EXPIRY_INTERVAL_MS);
    expect(runs).toBe(5);
  });

  it("ends a session at the first run after it has been idle for over 12 hours", () => {
    const fixture = buildFixture();
    const id = addSession(fixture.storage, 1);
    fixture.start();
    fixture.clock.advanceBy(12 * HOUR_MS);
    expect(fixture.storage.sessions.findById(id)?.status).toBe("idle");
    fixture.clock.advanceBy(EXPIRY_INTERVAL_MS);
    expect(fixture.storage.sessions.findById(id)?.status).toBe("ended");
    expect(fixture.reports.infos).toEqual([{ ended: 1, purged: 0 }]);
  });

  it("purges an ended session once retention is over", () => {
    const fixture = buildFixture();
    const id = addSession(fixture.storage, 1);
    fixture.storage.sessions.updateStatus(id, "ended");
    fixture.start();
    fixture.clock.advanceBy(30 * 24 * HOUR_MS);
    expect(fixture.storage.sessions.findById(id)).toBeDefined();
    fixture.clock.advanceBy(EXPIRY_INTERVAL_MS);
    expect(fixture.storage.sessions.findById(id)).toBeUndefined();
    expect(fixture.reports.infos).toEqual([{ ended: 0, purged: 1 }]);
  });

  it("logs nothing when a run finds nothing to do", () => {
    const fixture = buildFixture();
    fixture.start();
    fixture.clock.advanceBy(3 * EXPIRY_INTERVAL_MS);
    expect(fixture.reports.infos).toEqual([]);
    expect(fixture.reports.errors).toEqual([]);
  });

  it("logs a failing run and keeps running", () => {
    const fixture = buildFixture();
    let runs = 0;
    fixture.start({
      listExpired: () => {
        runs += 1;
        if (runs === 1) {
          throw new RangeError("first run fails");
        }
        return [];
      },
      purgeEndedBefore: () => 0,
      updateStatus: () => undefined,
    });
    fixture.clock.advanceBy(2 * EXPIRY_INTERVAL_MS);
    expect(runs).toBe(2);
    expect(fixture.reports.errors).toHaveLength(1);
    expect(fixture.reports.errors[0]?.err).toBeInstanceOf(RangeError);
  });

  it("stops when asked, and stopping twice is harmless", () => {
    const fixture = buildFixture();
    const id = addSession(fixture.storage, 1);
    const scheduler = fixture.start();
    scheduler.stop();
    scheduler.stop();
    expect(fixture.clock.pendingTimerCount()).toBe(0);
    fixture.clock.advanceBy(13 * HOUR_MS);
    expect(fixture.storage.sessions.findById(id)?.status).toBe("idle");
  });
});
