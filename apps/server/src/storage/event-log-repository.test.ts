import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AllowedDevicesSchema,
  CatalogueItemIdSchema as ItemIdSchema,
  ChecklistIdSchema,
  ScenarioIdSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { StorageCorruptionError, StorageReferenceError, StorageValidationError } from "./errors.js";
import {
  SqliteEventLogRepository,
  DEFAULT_EVENT_PAGE_SIZE,
  MAX_EVENT_PAGE_SIZE,
} from "./event-log-repository.js";
import {
  createTestStorage,
  testDeviceInstanceId,
  testSessionCode,
  testSessionId,
} from "./fixtures.test-support.js";
import { SqliteSessionRepository } from "./session-repository.js";

import type { NewEventLogEntry } from "./event-log-repository.js";
import type { TestStorage } from "./fixtures.test-support.js";

function ms(value: number): ReturnType<typeof SessionTimeMsSchema.parse> {
  return SessionTimeMsSchema.parse(value);
}

function started(): NewEventLogEntry {
  return { sessionTimeMs: ms(0), source: "server", type: "sessionStarted", payload: {} };
}

function shock(shockNumber: number): NewEventLogEntry {
  return {
    sessionTimeMs: ms(61_000),
    source: "device",
    type: "defibrillate",
    deviceInstanceId: testDeviceInstanceId(1),
    payload: { energyJ: 200, synchronized: false, shockNumber, at: ms(61_000) },
  };
}

function marked(eventKey: string): NewEventLogEntry {
  return {
    sessionTimeMs: ms(5000),
    source: "device",
    type: "eventMarked",
    payload: { eventKey, at: ms(5000) },
  };
}

describe("SqliteEventLogRepository", () => {
  let storage: TestStorage;
  let log: SqliteEventLogRepository;

  function createSession(index: number): void {
    new SqliteSessionRepository(storage).create({
      id: testSessionId(index),
      code: testSessionCode(index),
      instructorTokenHash: "hash",
      seed: 1,
      scenarioId: null,
      allowedDevices: AllowedDevicesSchema.parse([FIXTURE_DEVICE_ID]),
    });
  }

  function appendInvalid(entry: object): void {
    // @ts-expect-error -- tests send entries that break the type on purpose; the runtime guard must reject them
    log.append(testSessionId(1), entry);
  }

  function rowCount(): unknown {
    return storage.db.prepare("SELECT COUNT(*) AS total FROM event_log").get();
  }

  beforeEach(() => {
    storage = createTestStorage();
    log = new SqliteEventLogRepository(storage);
    createSession(1);
  });

  afterEach(() => {
    storage.db.close();
  });

  describe("append", () => {
    it("gives the first entry seq 1 and returns it as stored", () => {
      const stored = log.append(testSessionId(1), started());
      expect(stored).toEqual({ ...started(), seq: 1 });
      expect(log.listBySession(testSessionId(1))).toEqual([stored]);
    });

    it("numbers the entries of a session 1, 2, 3 without gaps", () => {
      const seqs = [started(), shock(1), marked("iv.access")].map(
        (entry) => log.append(testSessionId(1), entry).seq,
      );
      expect(seqs).toEqual([1, 2, 3]);
    });

    it("numbers every session on its own", () => {
      createSession(2);
      log.append(testSessionId(1), started());
      log.append(testSessionId(1), shock(1));
      expect(log.append(testSessionId(2), started()).seq).toBe(1);
      expect(log.append(testSessionId(1), shock(2)).seq).toBe(3);
      expect(log.append(testSessionId(2), shock(1)).seq).toBe(2);
    });

    it("keeps the device an entry concerns and leaves it out when there is none", () => {
      const withDevice = log.append(testSessionId(1), shock(1));
      const withoutDevice = log.append(testSessionId(1), started());
      expect(withDevice.deviceInstanceId).toBe(testDeviceInstanceId(1));
      expect(withoutDevice).not.toHaveProperty("deviceInstanceId");
    });

    it("stores entries of different types with their own payload", () => {
      const entries = [
        started(),
        shock(1),
        marked("iv.access"),
        { sessionTimeMs: ms(9), source: "instructor", type: "endSession", payload: {} },
      ] satisfies readonly NewEventLogEntry[];
      for (const entry of entries) {
        log.append(testSessionId(1), entry);
      }
      const stored = log.listBySession(testSessionId(1));
      expect(stored.map((entry) => entry.type)).toEqual([
        "sessionStarted",
        "defibrillate",
        "eventMarked",
        "endSession",
      ]);
      expect(stored[1]?.payload).toEqual({
        energyJ: 200,
        synchronized: false,
        shockNumber: 1,
        at: 61_000,
      });
    });

    it("accepts the first and the largest session time", () => {
      const first = log.append(testSessionId(1), { ...started(), sessionTimeMs: ms(0) });
      const last = log.append(testSessionId(1), {
        ...started(),
        sessionTimeMs: ms(Number.MAX_SAFE_INTEGER),
      });
      expect(first.sessionTimeMs).toBe(0);
      expect(last.sessionTimeMs).toBe(Number.MAX_SAFE_INTEGER);
    });

    it("rejects a payload that does not fit the type and does not use up a seq", () => {
      const wrongPayload = { ...started(), payload: { unexpected: true } };
      expect(() => {
        appendInvalid(wrongPayload);
      }).toThrow(StorageValidationError);
      expect(rowCount()).toEqual({ total: 0 });
      expect(log.append(testSessionId(1), started()).seq).toBe(1);
      expect(storage.db.isTransaction).toBe(false);
    });

    it("rejects a payload value outside its range", () => {
      const tooStrong = shock(1);
      const outOfRange = {
        ...tooStrong,
        payload: { energyJ: 361, synchronized: false, shockNumber: 1, at: ms(1) },
      };
      expect(() => {
        appendInvalid(outOfRange);
      }).toThrow(StorageValidationError);
    });

    it("rejects an unknown type, an unknown source and unknown fields", () => {
      const unknownType = { ...started(), type: "launchRocket" };
      const unknownSource = { ...started(), source: "robot" };
      const extraField = { ...started(), note: "free text" };
      for (const entry of [unknownType, unknownSource, extraField]) {
        expect(() => {
          appendInvalid(entry);
        }).toThrow(StorageValidationError);
      }
      expect(rowCount()).toEqual({ total: 0 });
    });

    it("rejects a negative or fractional session time", () => {
      for (const sessionTimeMs of [-1, 0.5]) {
        const entry = { ...started(), sessionTimeMs };
        expect(() => {
          appendInvalid(entry);
        }, String(sessionTimeMs)).toThrow(StorageValidationError);
      }
    });

    it("reports an unknown session as StorageReferenceError and writes nothing", () => {
      expect(() => log.append(testSessionId(9), started())).toThrow(StorageReferenceError);
      expect(rowCount()).toEqual({ total: 0 });
      expect(storage.db.isTransaction).toBe(false);
    });

    it("joins a transaction that is already open", () => {
      storage.db.exec("BEGIN");
      log.append(testSessionId(1), started());
      expect(storage.db.isTransaction).toBe(true);
      storage.db.exec("ROLLBACK");
      expect(rowCount()).toEqual({ total: 0 });
    });
  });

  describe("listBySession", () => {
    function fill(count: number): void {
      for (let index = 1; index <= count; index += 1) {
        log.append(testSessionId(1), shock(index));
      }
    }

    it("lists the entries of one session in seq order", () => {
      createSession(2);
      log.append(testSessionId(1), started());
      log.append(testSessionId(2), shock(1));
      log.append(testSessionId(1), shock(1));
      expect(log.listBySession(testSessionId(1)).map((entry) => entry.seq)).toEqual([1, 2]);
      expect(log.listBySession(testSessionId(2)).map((entry) => entry.type)).toEqual([
        "defibrillate",
      ]);
    });

    it("is empty for a session without entries and for an unknown session", () => {
      expect(log.listBySession(testSessionId(1))).toEqual([]);
      expect(log.listBySession(testSessionId(9))).toEqual([]);
    });

    it("pages through the log with afterSeq and limit", () => {
      fill(5);
      const first = log.listBySession(testSessionId(1), { limit: 2 });
      expect(first.map((entry) => entry.seq)).toEqual([1, 2]);
      const second = log.listBySession(testSessionId(1), { afterSeq: 2, limit: 2 });
      expect(second.map((entry) => entry.seq)).toEqual([3, 4]);
      const third = log.listBySession(testSessionId(1), { afterSeq: 4, limit: 2 });
      expect(third.map((entry) => entry.seq)).toEqual([5]);
      expect(log.listBySession(testSessionId(1), { afterSeq: 5, limit: 2 })).toEqual([]);
    });

    it("afterSeq is exclusive and may lie beyond the end", () => {
      fill(3);
      expect(log.listBySession(testSessionId(1), { afterSeq: 0 })).toHaveLength(3);
      expect(log.listBySession(testSessionId(1), { afterSeq: 2 }).map((e) => e.seq)).toEqual([3]);
      expect(log.listBySession(testSessionId(1), { afterSeq: 1000 })).toEqual([]);
    });

    it("returns at most the default page size when no limit is given", () => {
      fill(DEFAULT_EVENT_PAGE_SIZE + 1);
      const page = log.listBySession(testSessionId(1));
      expect(page).toHaveLength(DEFAULT_EVENT_PAGE_SIZE);
      const rest = log.listBySession(testSessionId(1), { afterSeq: DEFAULT_EVENT_PAGE_SIZE });
      expect(rest.map((entry) => entry.seq)).toEqual([DEFAULT_EVENT_PAGE_SIZE + 1]);
    });

    it("accepts the smallest and the largest limit and rejects those outside", () => {
      fill(2);
      expect(log.listBySession(testSessionId(1), { limit: 1 })).toHaveLength(1);
      expect(MAX_EVENT_PAGE_SIZE).toBe(500);
      expect(log.listBySession(testSessionId(1), { limit: MAX_EVENT_PAGE_SIZE })).toHaveLength(2);
      for (const limit of [0, -1, MAX_EVENT_PAGE_SIZE + 1, 1.5, Number.NaN]) {
        expect(() => log.listBySession(testSessionId(1), { limit }), String(limit)).toThrow(
          StorageValidationError,
        );
      }
    });

    it("rejects an afterSeq that is negative or fractional and unknown options", () => {
      for (const afterSeq of [-1, 0.5]) {
        expect(() => log.listBySession(testSessionId(1), { afterSeq })).toThrow(
          StorageValidationError,
        );
      }
      const withExtra = { limit: 1, offset: 3 };
      expect(() => log.listBySession(testSessionId(1), withExtra)).toThrow(StorageValidationError);
    });

    it("entries disappear with their session", () => {
      fill(2);
      storage.db.prepare("DELETE FROM sessions WHERE id = ?").run(testSessionId(1));
      expect(log.listBySession(testSessionId(1))).toEqual([]);
    });
  });

  describe("corrupt rows", () => {
    function corrupt(column: string, value: string | number): void {
      log.append(testSessionId(1), started());
      storage.db.exec("PRAGMA ignore_check_constraints = ON");
      storage.db.prepare(`UPDATE event_log SET ${column} = ? WHERE seq = 1`).run(value);
      storage.db.exec("PRAGMA ignore_check_constraints = OFF");
    }

    const cases: readonly (readonly [string, string | number])[] = [
      ["payload", "{not json"],
      ["payload", '{"unexpected":true}'],
      ["payload", "[]"],
      ["type", "launchRocket"],
      ["source", "robot"],
      ["device_instance_id", "not-a-uuid"],
      ["session_time_ms", -5],
    ];

    for (const [column, value] of cases) {
      it(`listBySession raises StorageCorruptionError for ${column} = ${JSON.stringify(value)} and logs it`, () => {
        corrupt(column, value);
        expect(() => log.listBySession(testSessionId(1))).toThrow(StorageCorruptionError);
        expect(storage.logger.records).toHaveLength(1);
        expect(storage.logger.records[0]?.context.table).toBe("event_log");
      });
    }

    it("a payload that fits another type than the stored type is corrupt", () => {
      log.append(testSessionId(1), shock(1));
      storage.db.prepare("UPDATE event_log SET type = 'sessionStarted' WHERE seq = 1").run();
      expect(() => log.listBySession(testSessionId(1))).toThrow(StorageCorruptionError);
    });

    describe("latestSessionTimeMs", () => {
      beforeEach(() => {
        createSession(2);
      });

      it("is 0 for an empty log and for an unknown session", () => {
        expect(log.latestSessionTimeMs(testSessionId(1))).toBe(0);
        expect(log.latestSessionTimeMs(testSessionId(99))).toBe(0);
      });

      it("is the largest session time of the session's log, whatever the order", () => {
        log.append(testSessionId(1), shock(1));
        log.append(testSessionId(1), started());
        log.append(testSessionId(1), marked("a"));
        log.append(testSessionId(2), { ...started(), sessionTimeMs: ms(999_999) });
        expect(log.latestSessionTimeMs(testSessionId(1))).toBe(61_000);
      });
    });

    describe("single entries", () => {
      function record(seq: number): NewEventLogEntry {
        return {
          sessionTimeMs: ms(seq * 1000),
          source: "instructor",
          type: "recordEvent",
          payload: {
            catalogueItemId: ItemIdSchema.parse("adrenaline"),
            doseText: `${String(seq)} mg`,
          },
        };
      }

      function retract(targetSeq: number): NewEventLogEntry {
        return {
          sessionTimeMs: ms(9000),
          source: "instructor",
          type: "retractEvent",
          payload: { targetSeq },
        };
      }

      function select(checklistId: string | null): NewEventLogEntry {
        return {
          sessionTimeMs: ms(100),
          source: "instructor",
          type: "selectChecklist",
          payload: {
            checklistId: checklistId === null ? null : ChecklistIdSchema.parse(checklistId),
          },
        };
      }

      it("latestEntryOfType returns the newest entry of that type only", () => {
        log.append(testSessionId(1), started());
        log.append(testSessionId(1), select("scenario:als-adult:v1"));
        log.append(testSessionId(1), marked("a"));
        log.append(testSessionId(1), select(null));
        const latest = log.latestEntryOfType(testSessionId(1), "selectChecklist");
        expect(latest?.seq).toBe(4);
        expect(latest?.payload).toEqual({ checklistId: null });
      });

      it("latestEntryOfType is undefined without such an entry, in another session and for an unknown one", () => {
        createSession(2);
        log.append(testSessionId(2), select("scenario:als-adult:v1"));
        expect(log.latestEntryOfType(testSessionId(1), "selectChecklist")).toBeUndefined();
        expect(log.latestEntryOfType(testSessionId(99), "selectChecklist")).toBeUndefined();
      });

      function imported(scenarioId: string, fileName: string): NewEventLogEntry {
        return {
          sessionTimeMs: ms(200),
          source: "instructor",
          type: "scenarioImported",
          payload: {
            scenarioId: ScenarioIdSchema.parse(scenarioId),
            fileName,
            sha256: "a".repeat(64),
            languages: ["cs"],
            warnings: [],
            definition: { id: scenarioId },
          },
        };
      }

      it("SI-09 latestScenarioImport returns the newest import of that id of this session only", () => {
        createSession(2);
        log.append(testSessionId(1), imported("import-aaaaaaaa", "first.yaml"));
        log.append(testSessionId(1), imported("import-bbbbbbbb", "other.yaml"));
        log.append(testSessionId(1), imported("import-aaaaaaaa", "again.yaml"));
        log.append(testSessionId(2), imported("import-aaaaaaaa", "foreign.yaml"));

        const latest = log.latestScenarioImport(testSessionId(1), "import-aaaaaaaa");

        expect(latest?.seq).toBe(3);
        expect(latest?.type === "scenarioImported" && latest.payload.fileName).toBe("again.yaml");
        expect(log.latestScenarioImport(testSessionId(1), "import-cccccccc")).toBeUndefined();
        expect(log.latestScenarioImport(testSessionId(99), "import-aaaaaaaa")).toBeUndefined();
      });

      it("SI-11 scenarioImports lists every import of the session in seq order and nothing else", () => {
        createSession(2);
        log.append(testSessionId(1), started());
        log.append(testSessionId(1), imported("import-aaaaaaaa", "first.yaml"));
        log.append(testSessionId(1), marked("a"));
        log.append(testSessionId(1), imported("import-bbbbbbbb", "second.yaml"));
        log.append(testSessionId(2), imported("import-cccccccc", "foreign.yaml"));

        expect(log.scenarioImports(testSessionId(1)).map((entry) => entry.seq)).toEqual([2, 4]);
        expect(log.scenarioImports(testSessionId(99))).toEqual([]);
      });

      it("findBySeq returns the entry with that seq of this session", () => {
        createSession(2);
        log.append(testSessionId(1), record(1));
        log.append(testSessionId(1), record(2));
        log.append(testSessionId(2), marked("other"));
        expect(log.findBySeq(testSessionId(1), 2)).toMatchObject({
          seq: 2,
          type: "recordEvent",
          payload: { doseText: "2 mg" },
        });
        expect(log.findBySeq(testSessionId(1), 3)).toBeUndefined();
        expect(log.findBySeq(testSessionId(2), 2)).toBeUndefined();
        expect(log.findBySeq(testSessionId(99), 1)).toBeUndefined();
      });

      it("isRetracted is true only for an entry a retractEvent names", () => {
        createSession(2);
        log.append(testSessionId(1), record(1));
        log.append(testSessionId(1), record(2));
        log.append(testSessionId(1), retract(2));
        log.append(testSessionId(2), retract(1));
        expect(log.isRetracted(testSessionId(1), 2)).toBe(true);
        expect(log.isRetracted(testSessionId(1), 1)).toBe(false);
        expect(log.isRetracted(testSessionId(1), 3)).toBe(false);
        expect(log.isRetracted(testSessionId(99), 2)).toBe(false);
      });
    });

    describe("latestSeq and latestRunEntries", () => {
      function instructorEntry(
        type: "startRun" | "endRun" | "restartCycle",
        at: number,
      ): NewEventLogEntry {
        return { sessionTimeMs: ms(at), source: "instructor", type, payload: {} };
      }

      it("latestSeq is 0 for an empty log and for an unknown session", () => {
        expect(log.latestSeq(testSessionId(1))).toBe(0);
        expect(log.latestSeq(testSessionId(99))).toBe(0);
      });

      it("latestSeq is the seq of the last entry of this session only", () => {
        createSession(2);
        log.append(testSessionId(1), started());
        log.append(testSessionId(1), marked("a"));
        log.append(testSessionId(2), started());
        expect(log.latestSeq(testSessionId(1))).toBe(2);
      });

      it("latestRunEntries is empty when no run command was logged", () => {
        log.append(testSessionId(1), started());
        expect(log.latestRunEntries(testSessionId(1))).toEqual([]);
        expect(log.latestRunEntries(testSessionId(99))).toEqual([]);
      });

      it("latestRunEntries returns the newest entry of each run type, in seq order", () => {
        log.append(testSessionId(1), started());
        log.append(testSessionId(1), instructorEntry("startRun", 1000));
        log.append(testSessionId(1), instructorEntry("restartCycle", 2000));
        log.append(testSessionId(1), marked("a"));
        log.append(testSessionId(1), instructorEntry("restartCycle", 3000));
        log.append(testSessionId(1), instructorEntry("endRun", 4000));
        const entries = log.latestRunEntries(testSessionId(1));
        expect(entries.map((entry) => [entry.seq, entry.type, entry.sessionTimeMs])).toEqual([
          [2, "startRun", 1000],
          [5, "restartCycle", 3000],
          [6, "endRun", 4000],
        ]);
      });

      it("latestRunEntries does not read another session's log", () => {
        createSession(2);
        log.append(testSessionId(2), instructorEntry("startRun", 1000));
        expect(log.latestRunEntries(testSessionId(1))).toEqual([]);
      });
    });
  });
});
