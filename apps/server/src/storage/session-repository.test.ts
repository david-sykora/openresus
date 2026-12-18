import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AllowedDevicesSchema,
  ScenarioIdSchema,
  SessionStatusSchema,
  SetupProfileIdSchema,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { StorageConflictError, StorageCorruptionError, StorageValidationError } from "./errors.js";
import {
  TEST_START_ISO,
  createTestStorage,
  testSessionCode,
  testSessionId,
} from "./fixtures.test-support.js";
import { SqliteSessionRepository } from "./session-repository.js";

import type { TestStorage } from "./fixtures.test-support.js";
import type { NewSession } from "./session-repository.js";

const HASH = "0".repeat(64);

function newSession(index: number, overrides: Partial<NewSession> = {}): NewSession {
  return {
    id: testSessionId(index),
    code: testSessionCode(index),
    instructorTokenHash: HASH,
    seed: 12_345,
    scenarioId: null,
    allowedDevices: AllowedDevicesSchema.parse([FIXTURE_DEVICE_ID]),
    ...overrides,
  };
}

describe("SqliteSessionRepository", () => {
  let storage: TestStorage;
  let sessions: SqliteSessionRepository;

  beforeEach(() => {
    storage = createTestStorage();
    sessions = new SqliteSessionRepository(storage);
  });

  afterEach(() => {
    storage.db.close();
  });

  describe("create", () => {
    it("stores an idle session that has no end", () => {
      const created = sessions.create(newSession(1));
      expect(created).toEqual({
        id: testSessionId(1),
        code: testSessionCode(1),
        instructorTokenHash: HASH,
        status: "idle",
        createdAt: TEST_START_ISO,
        lastActivityAt: TEST_START_ISO,
        endedAt: null,
        seed: 12_345,
        scenarioId: null,
        allowedDevices: [FIXTURE_DEVICE_ID],
        defaultSetupProfiles: {},
      });
      expect(sessions.findById(testSessionId(1))).toEqual(created);
    });

    it("stamps creation and last activity with the injected clock", () => {
      storage.clock.advanceBy(90_000);
      const created = sessions.create(newSession(1));
      expect(created.createdAt).toBe("2026-10-11T16:15:30.000Z");
      expect(created.lastActivityAt).toBe("2026-10-11T16:15:30.000Z");
    });

    it("keeps the scenario id", () => {
      const scenarioId = ScenarioIdSchema.parse("als-training");
      expect(sessions.create(newSession(1, { scenarioId })).scenarioId).toBe(scenarioId);
    });

    it("accepts the smallest and largest seed", () => {
      expect(sessions.create(newSession(1, { seed: 0 })).seed).toBe(0);
      expect(sessions.create(newSession(2, { seed: 4_294_967_295 })).seed).toBe(4_294_967_295);
    });

    it("rejects a seed outside 0 to 4294967295 and a fractional seed", () => {
      for (const seed of [-1, 4_294_967_296, 1.5, Number.NaN]) {
        expect(() => sessions.create(newSession(1, { seed })), String(seed)).toThrow(
          StorageValidationError,
        );
      }
    });

    it("rejects an empty token hash and a bad device list", () => {
      expect(() => sessions.create(newSession(1, { instructorTokenHash: "" }))).toThrow(
        StorageValidationError,
      );
      expect(() => sessions.create(newSession(1, { allowedDevices: [] }))).toThrow(
        StorageValidationError,
      );
      expect(() =>
        sessions.create(newSession(1, { allowedDevices: [FIXTURE_DEVICE_ID, FIXTURE_DEVICE_ID] })),
      ).toThrow(StorageValidationError);
    });

    it("rejects values that are not a session id or a session code, and writes nothing", () => {
      // @ts-expect-error -- a plain string is not a SessionId; checks the runtime guard
      expect(() => sessions.create(newSession(1, { id: "not-a-uuid" }))).toThrow(
        StorageValidationError,
      );
      // @ts-expect-error -- a plain string is not a SessionCode; checks the runtime guard
      expect(() => sessions.create(newSession(1, { code: "abc" }))).toThrow(StorageValidationError);
      expect(sessions.listExpired("9999-01-01T00:00:00.000Z")).toEqual([]);
    });

    it("rejects unknown fields", () => {
      const withExtra = { ...newSession(1), role: "admin" };
      expect(() => sessions.create(withExtra)).toThrow(StorageValidationError);
    });

    it("reports a taken id as a conflict", () => {
      sessions.create(newSession(1));
      expect(() => sessions.create(newSession(1, { code: testSessionCode(2) }))).toThrow(
        StorageConflictError,
      );
    });

    it("reports the code of an active session as a conflict", () => {
      sessions.create(newSession(1));
      expect(() => sessions.create(newSession(2, { code: testSessionCode(1) }))).toThrow(
        StorageConflictError,
      );
    });

    it("gives a code back when its session has ended", () => {
      sessions.create(newSession(1));
      sessions.updateStatus(testSessionId(1), "ended");
      const reused = sessions.create(newSession(2, { code: testSessionCode(1) }));
      expect(reused.code).toBe(testSessionCode(1));
    });
  });

  describe("findById", () => {
    it("returns undefined for an unknown session", () => {
      expect(sessions.findById(testSessionId(9))).toBeUndefined();
    });

    it("finds an ended session", () => {
      sessions.create(newSession(1));
      sessions.updateStatus(testSessionId(1), "ended");
      expect(sessions.findById(testSessionId(1))?.status).toBe("ended");
    });
  });

  describe("findActiveByCode", () => {
    it("finds an idle, running or paused session by its code", () => {
      SessionStatusSchema.options
        .filter((status) => status !== "ended")
        .forEach((status, index) => {
          sessions.create(newSession(index));
          sessions.updateStatus(testSessionId(index), status);
          expect(sessions.findActiveByCode(testSessionCode(index))?.status).toBe(status);
        });
    });

    it("does not find an ended session or an unknown code", () => {
      sessions.create(newSession(1));
      sessions.updateStatus(testSessionId(1), "ended");
      expect(sessions.findActiveByCode(testSessionCode(1))).toBeUndefined();
      expect(sessions.findActiveByCode(testSessionCode(2))).toBeUndefined();
    });

    it("finds the active session when an ended one had the same code", () => {
      sessions.create(newSession(1));
      sessions.updateStatus(testSessionId(1), "ended");
      sessions.create(newSession(2, { code: testSessionCode(1) }));
      expect(sessions.findActiveByCode(testSessionCode(1))?.id).toBe(testSessionId(2));
    });
  });

  describe("setDefaultSetupProfiles", () => {
    it("stores the session default per model and round-trips it", () => {
      sessions.create(newSession(1));
      const factory = SetupProfileIdSchema.parse("factory");
      const updated = sessions.setDefaultSetupProfiles(testSessionId(1), {
        [FIXTURE_DEVICE_ID]: factory,
      });
      expect(updated?.defaultSetupProfiles).toEqual({ [FIXTURE_DEVICE_ID]: factory });
      expect(sessions.findById(testSessionId(1))?.defaultSetupProfiles).toEqual({
        [FIXTURE_DEVICE_ID]: factory,
      });
      expect(sessions.setDefaultSetupProfiles(testSessionId(1), {})?.defaultSetupProfiles).toEqual(
        {},
      );
    });

    it("returns undefined for an unknown session and rejects a bad map", () => {
      expect(sessions.setDefaultSetupProfiles(testSessionId(9), {})).toBeUndefined();
      sessions.create(newSession(1));
      expect(() =>
        sessions.setDefaultSetupProfiles(testSessionId(1), {
          // @ts-expect-error -- monitor-x9 is not a DeviceId; checks the runtime guard
          "monitor-x9": "factory",
        }),
      ).toThrow(StorageValidationError);
    });
  });

  describe("the column monitor_model", () => {
    function columnOf(index: number): unknown {
      const row = storage.db
        .prepare("SELECT monitor_model FROM sessions WHERE id = ?")
        .get(testSessionId(index));
      return row?.["monitor_model"];
    }

    it("creating a session neither writes the column nor carries it in the record", () => {
      const created = sessions.create(newSession(1));

      expect(created).not.toHaveProperty("monitorModel");
      expect(columnOf(1)).toBe("monitor-l15");
    });

    it("a database that holds another value in the column opens and works, and nothing reads or writes it", () => {
      sessions.create(newSession(1));
      storage.db
        .prepare("UPDATE sessions SET monitor_model = ? WHERE id = ?")
        .run("monitor-d3", testSessionId(1));

      const found = sessions.findById(testSessionId(1));
      sessions.updateStatus(testSessionId(1), "running");
      sessions.setScenario(testSessionId(1), ScenarioIdSchema.parse("als-adult"));
      sessions.setDefaultSetupProfiles(testSessionId(1), {
        "monitor-d3": SetupProfileIdSchema.parse("als-training"),
      });

      expect(found).not.toHaveProperty("monitorModel");
      expect(sessions.findById(testSessionId(1))).toMatchObject({
        status: "running",
        scenarioId: "als-adult",
      });
      expect(columnOf(1)).toBe("monitor-d3");
    });

    it("the column holds even a value that is no device model without failing a read", () => {
      sessions.create(newSession(1));
      storage.db
        .prepare("UPDATE sessions SET monitor_model = ? WHERE id = ?")
        .run("anything", testSessionId(1));

      expect(sessions.findById(testSessionId(1))?.id).toBe(testSessionId(1));
      expect(sessions.findActiveByCode(testSessionCode(1))?.id).toBe(testSessionId(1));
    });
  });

  describe("setScenario", () => {
    it("stores the scenario for listing, replaces it and clears it with null", () => {
      expect(sessions.create(newSession(1)).scenarioId).toBeNull();

      expect(
        sessions.setScenario(testSessionId(1), ScenarioIdSchema.parse("als-adult")),
      ).toMatchObject({ scenarioId: "als-adult" });
      expect(sessions.findById(testSessionId(1))?.scenarioId).toBe("als-adult");
      expect(sessions.setScenario(testSessionId(1), null)?.scenarioId).toBeNull();
    });

    it("returns undefined for an unknown session and rejects a malformed id", () => {
      expect(sessions.setScenario(testSessionId(9), null)).toBeUndefined();
      sessions.create(newSession(1));
      expect(() =>
        // @ts-expect-error -- "Not An Id" is not a ScenarioId; checks the runtime guard
        sessions.setScenario(testSessionId(1), "Not An Id"),
      ).toThrow(StorageValidationError);
    });
  });

  describe("findActiveByTokenHash (SR-07)", () => {
    it("SR-07 finds the active session with that token hash and none after it ended or for another hash", () => {
      const hash = "a".repeat(64);
      sessions.create(newSession(1, { instructorTokenHash: hash }));

      expect(sessions.findActiveByTokenHash(hash).map((session) => session.id)).toEqual([
        testSessionId(1),
      ]);
      expect(sessions.findActiveByTokenHash(HASH)).toEqual([]);
      sessions.updateStatus(testSessionId(1), "ended");
      expect(sessions.findActiveByTokenHash(hash)).toEqual([]);
    });
  });

  describe("updateStatus", () => {
    it("sets the status and returns the session", () => {
      sessions.create(newSession(1));
      const running = sessions.updateStatus(testSessionId(1), "running");
      expect(running?.status).toBe("running");
      expect(running?.endedAt).toBeNull();
      expect(sessions.findById(testSessionId(1))?.status).toBe("running");
    });

    it("returns undefined for an unknown session", () => {
      expect(sessions.updateStatus(testSessionId(9), "running")).toBeUndefined();
    });

    it("ending sets endedAt to now and a second ending keeps the first time", () => {
      sessions.create(newSession(1));
      storage.clock.advanceBy(1000);
      const ended = sessions.updateStatus(testSessionId(1), "ended");
      expect(ended?.endedAt).toBe("2026-10-11T16:14:01.000Z");
      storage.clock.advanceBy(5000);
      expect(sessions.updateStatus(testSessionId(1), "ended")?.endedAt).toBe(
        "2026-10-11T16:14:01.000Z",
      );
    });

    it("a status other than ended clears endedAt", () => {
      sessions.create(newSession(1));
      sessions.updateStatus(testSessionId(1), "ended");
      expect(sessions.updateStatus(testSessionId(1), "paused")?.endedAt).toBeNull();
    });

    it("leaves the last activity alone", () => {
      sessions.create(newSession(1));
      storage.clock.advanceBy(1000);
      expect(sessions.updateStatus(testSessionId(1), "running")?.lastActivityAt).toBe(
        TEST_START_ISO,
      );
    });

    it("accepts every status of the protocol", () => {
      sessions.create(newSession(1));
      for (const status of SessionStatusSchema.options) {
        expect(sessions.updateStatus(testSessionId(1), status)?.status).toBe(status);
      }
    });

    it("rejects a value that is not a status and changes nothing", () => {
      sessions.create(newSession(1));
      // @ts-expect-error -- "archived" is not a SessionStatus; checks the runtime guard
      expect(() => sessions.updateStatus(testSessionId(1), "archived")).toThrow(
        StorageValidationError,
      );
      expect(sessions.findById(testSessionId(1))?.status).toBe("idle");
    });
  });

  describe("touch", () => {
    it("sets the last activity to the injected clock's time and returns true", () => {
      sessions.create(newSession(1));
      storage.clock.advanceBy(2500);
      expect(sessions.touch(testSessionId(1))).toBe(true);
      const touched = sessions.findById(testSessionId(1));
      expect(touched?.lastActivityAt).toBe("2026-10-11T16:14:02.500Z");
      expect(touched?.createdAt).toBe(TEST_START_ISO);
    });

    it("returns false for an unknown session", () => {
      expect(sessions.touch(testSessionId(9))).toBe(false);
    });
  });

  describe("listExpired", () => {
    function createWithActivityAt(index: number, advanceMs: number): void {
      storage.clock.advanceBy(advanceMs);
      sessions.create(newSession(index));
    }

    it("lists sessions whose last activity is before the cutoff, oldest first", () => {
      createWithActivityAt(2, 0);
      createWithActivityAt(1, 1000);
      createWithActivityAt(3, 1000);
      const expired = sessions.listExpired("2026-10-11T16:14:02.000Z");
      expect(expired.map((session) => session.id)).toEqual([testSessionId(2), testSessionId(1)]);
    });

    it("the cutoff is exclusive and one millisecond later includes the session", () => {
      createWithActivityAt(1, 0);
      expect(sessions.listExpired(TEST_START_ISO)).toEqual([]);
      expect(sessions.listExpired("2026-10-11T16:14:00.001Z")).toHaveLength(1);
    });

    it("never lists ended sessions", () => {
      createWithActivityAt(1, 0);
      sessions.updateStatus(testSessionId(1), "ended");
      expect(sessions.listExpired("2099-01-01T00:00:00.000Z")).toEqual([]);
    });

    it("a touched session is not expired any more", () => {
      createWithActivityAt(1, 0);
      storage.clock.advanceBy(60_000);
      sessions.touch(testSessionId(1));
      expect(sessions.listExpired("2026-10-11T16:15:00.000Z")).toEqual([]);
    });

    it("rejects a cutoff that is not a stored timestamp", () => {
      for (const cutoff of ["", "yesterday", "2026-10-11T16:14:00Z", "2026-10-11"]) {
        expect(() => sessions.listExpired(cutoff), cutoff).toThrow(StorageValidationError);
      }
    });
  });

  describe("purgeEndedBefore", () => {
    function end(index: number, advanceMs: number): void {
      sessions.create(newSession(index));
      storage.clock.advanceBy(advanceMs);
      sessions.updateStatus(testSessionId(index), "ended");
    }

    it("deletes ended sessions that ended before the cutoff and returns how many", () => {
      end(1, 1000);
      end(2, 1000);
      end(3, 1000);
      expect(sessions.purgeEndedBefore("2026-10-11T16:14:03.000Z")).toBe(2);
      expect(sessions.findById(testSessionId(1))).toBeUndefined();
      expect(sessions.findById(testSessionId(2))).toBeUndefined();
      expect(sessions.findById(testSessionId(3))).toBeDefined();
    });

    it("the cutoff is exclusive", () => {
      end(1, 1000);
      expect(sessions.purgeEndedBefore("2026-10-11T16:14:01.000Z")).toBe(0);
      expect(sessions.purgeEndedBefore("2026-10-11T16:14:01.001Z")).toBe(1);
    });

    it("keeps sessions that are not ended however old they are", () => {
      sessions.create(newSession(1));
      sessions.updateStatus(testSessionId(1), "running");
      expect(sessions.purgeEndedBefore("2099-01-01T00:00:00.000Z")).toBe(0);
      expect(sessions.findById(testSessionId(1))).toBeDefined();
    });

    it("deletes the devices and events of a purged session with it", () => {
      end(1, 1000);
      storage.db
        .prepare(
          "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, 1, 0, 'server', 'sessionStarted', '{}')",
        )
        .run(testSessionId(1));
      sessions.purgeEndedBefore("2099-01-01T00:00:00.000Z");
      const remaining = storage.db.prepare("SELECT COUNT(*) AS total FROM event_log").get();
      expect(remaining).toEqual({ total: 0 });
    });

    it("deleting nothing returns 0 and rejects a bad cutoff", () => {
      expect(sessions.purgeEndedBefore("2099-01-01T00:00:00.000Z")).toBe(0);
      expect(() => sessions.purgeEndedBefore("never")).toThrow(StorageValidationError);
    });
  });

  describe("corrupt rows", () => {
    function corrupt(column: string, value: string): void {
      sessions.create(newSession(1));
      storage.db.exec("PRAGMA ignore_check_constraints = ON");
      storage.db
        .prepare(`UPDATE sessions SET ${column} = ? WHERE id = ?`)
        .run(value, testSessionId(1));
      storage.db.exec("PRAGMA ignore_check_constraints = OFF");
    }

    const cases: readonly (readonly [string, string])[] = [
      ["status", "archived"],
      ["code", "abc"],
      ["created_at", "yesterday"],
      ["last_activity_at", "2026-10-11"],
      ["ended_at", "soon"],
      ["scenario_id", "Not Kebab"],
      ["instructor_token_hash", ""],
      ["allowed_devices", "{not json"],
      ["allowed_devices", "[]"],
      ["allowed_devices", '["toaster"]'],
      ["allowed_devices", '["monitor-l15","monitor-l15"]'],
      ["default_setup_profiles", "{not json"],
      ["default_setup_profiles", '{"monitor-x9":"factory"}'],
    ];

    for (const [column, value] of cases) {
      it(`findById raises StorageCorruptionError for ${column} = ${JSON.stringify(value)} and logs it`, () => {
        corrupt(column, value);
        expect(() => sessions.findById(testSessionId(1))).toThrow(StorageCorruptionError);
        expect(storage.logger.records).toHaveLength(1);
        expect(storage.logger.records[0]?.context.table).toBe("sessions");
        if (value.length > 0) {
          expect(JSON.stringify(storage.logger.records)).not.toContain(value);
        }
      });
    }

    it("every read path refuses a corrupt row instead of returning it", () => {
      corrupt("allowed_devices", "{not json");
      expect(() => sessions.findActiveByCode(testSessionCode(1))).toThrow(StorageCorruptionError);
      expect(() => sessions.listExpired("2099-01-01T00:00:00.000Z")).toThrow(
        StorageCorruptionError,
      );
      expect(() => sessions.updateStatus(testSessionId(1), "running")).toThrow(
        StorageCorruptionError,
      );
      expect(storage.logger.records).toHaveLength(3);
    });

    it("a corrupt row does not hide the healthy ones from findById", () => {
      sessions.create(newSession(2));
      corrupt("allowed_devices", "{not json");
      expect(sessions.findById(testSessionId(2))?.id).toBe(testSessionId(2));
    });
  });
});
