import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import { AllowedDevicesSchema, SessionTimeMsSchema } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import {
  TEST_START_ISO,
  createRecordingLogger,
  testDeviceInstanceId,
  testSessionCode,
  testSessionId,
} from "./fixtures.test-support.js";
import { IN_MEMORY_PATH, MigrationError, openDatabase, openStorage } from "./index.js";

import type { Storage } from "./index.js";

/** Payload of the device entry the tests store: the first shock of the session. */
const SHOCK = {
  energyJ: 200,
  synchronized: false,
  shockNumber: 1,
  at: SessionTimeMsSchema.parse(61_000),
};

describe("openStorage", () => {
  const clock = createFakeClock();
  const wallClock = createFakeWallClock(clock, Date.parse(TEST_START_ISO));
  const logger = createRecordingLogger();
  const opened: Storage[] = [];
  let directory = "";

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "openresus-storage-"));
  });

  afterEach(() => {
    for (const storage of opened.splice(0)) {
      storage.close();
    }
    rmSync(directory, { recursive: true, force: true });
  });

  function open(databasePath: string): Storage {
    const storage = openStorage({ databasePath, wallClock, logger });
    opened.push(storage);
    return storage;
  }

  function seed(storage: Storage): void {
    storage.sessions.create({
      id: testSessionId(1),
      code: testSessionCode(1),
      instructorTokenHash: "hash",
      seed: 7,
      scenarioId: null,
      allowedDevices: AllowedDevicesSchema.parse([FIXTURE_DEVICE_ID]),
    });
    storage.sessionDevices.upsert({
      sessionId: testSessionId(1),
      deviceInstanceId: testDeviceInstanceId(1),
      deviceId: FIXTURE_DEVICE_ID,
      setupProfile: null,
      connected: true,
    });
    storage.eventLog.append(testSessionId(1), {
      sessionTimeMs: SessionTimeMsSchema.parse(0),
      source: "server",
      type: "sessionStarted",
      payload: {},
    });
    storage.eventLog.append(testSessionId(1), {
      sessionTimeMs: SessionTimeMsSchema.parse(61_000),
      source: "device",
      type: "defibrillate",
      deviceInstanceId: testDeviceInstanceId(1),
      payload: SHOCK,
    });
  }

  it("gives working repositories for every table on an :memory: database", () => {
    const storage = open(IN_MEMORY_PATH);
    seed(storage);
    expect(storage.sessions.findById(testSessionId(1))?.code).toBe(testSessionCode(1));
    expect(storage.sessionDevices.listBySession(testSessionId(1))).toHaveLength(1);
    expect(storage.eventLog.listBySession(testSessionId(1))).toHaveLength(2);
    expect(storage.setupProfiles.listByDevice(testSessionId(1), FIXTURE_DEVICE_ID)).toEqual([]);
  });

  it("keeps the data of a database file when it is opened again", () => {
    const path = join(directory, "openresus.sqlite");
    const first = open(path);
    seed(first);
    first.close();
    const second = open(path);
    expect(second.sessions.findById(testSessionId(1))?.seed).toBe(7);
    const entries = second.eventLog.listBySession(testSessionId(1));
    expect(entries.map((entry) => entry.type)).toEqual(["sessionStarted", "defibrillate"]);
    expect(entries[1]?.deviceInstanceId).toBe(testDeviceInstanceId(1));
    expect(entries[1]?.payload).toEqual(SHOCK);
  });

  it("refuses a database file that a newer server migrated and leaves it closed", () => {
    const path = join(directory, "newer.sqlite");
    open(path).close();
    const db = openDatabase(path);
    db.exec(
      "INSERT INTO schema_version (version, name, applied_at) VALUES (99, 'future', 'later')",
    );
    db.close();
    try {
      open(path);
      expect.unreachable("openStorage must refuse a newer database");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(MigrationError);
      if (error instanceof MigrationError) {
        expect(error.code).toBe("SCHEMA_TOO_NEW");
      }
    }
    const again = openDatabase(path);
    expect(again.isOpen).toBe(true);
    again.close();
  });

  it("fails when the database file cannot be opened", () => {
    expect(() => open(join(directory, "missing-folder", "db.sqlite"))).toThrow(Error);
  });

  it("transaction commits the writes of all repositories when the work returns", () => {
    const storage = open(IN_MEMORY_PATH);
    const result = storage.transaction(() => {
      seed(storage);
      return "done";
    });
    expect(result).toBe("done");
    expect(storage.sessions.findById(testSessionId(1))).toBeDefined();
    expect(storage.eventLog.listBySession(testSessionId(1))).toHaveLength(2);
  });

  it("transaction undoes the writes of all repositories and rethrows when the work throws", () => {
    const storage = open(IN_MEMORY_PATH);
    expect(() =>
      storage.transaction(() => {
        seed(storage);
        throw new Error("work failed");
      }),
    ).toThrow("work failed");
    expect(storage.sessions.findById(testSessionId(1))).toBeUndefined();
    expect(storage.eventLog.listBySession(testSessionId(1))).toHaveLength(0);
  });

  it("close can be called twice", () => {
    const storage = open(IN_MEMORY_PATH);
    storage.close();
    expect(() => {
      storage.close();
    }).not.toThrow();
  });
});
