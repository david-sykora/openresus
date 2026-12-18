import { readdirSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import {
  EventSourceSchema,
  SessionIdSchema,
  SessionStatusSchema,
  customSetupProfileId,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { MIGRATIONS_DIRECTORY, readBundledMigrations } from "./bundled-migrations.js";
import { IN_MEMORY_PATH, openDatabase } from "./database.js";
import { createRecordingLogger } from "./fixtures.test-support.js";
import { migrate } from "./migrations.js";
import { SqliteSetupProfileRepository } from "./setup-profile-repository.js";

import type { DatabaseSync, SQLInputValue } from "node:sqlite";

const SESSION_ID = "6f1d9a52-0b0e-4a53-8f55-7a9f0c2d5e11";
const OTHER_SESSION_ID = "0c8f6f0e-3f9b-4a39-9d52-3c1f4c6d7a22";

describe("bundled migrations", () => {
  it("the migrations folder holds exactly the registered files", () => {
    const files = readdirSync(MIGRATIONS_DIRECTORY).filter((name) => name.endsWith(".sql"));
    expect(files).toEqual([
      "0001_init.sql",
      "0002_session_devices.sql",
      "0003_setup_profiles.sql",
      "0004_monitor_model.sql",
      "0005_drop_reports.sql",
      "0006_session_setup_profiles.sql",
    ]);
    expect(readBundledMigrations().map((migration) => migration.version)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it("the bundled migrations are numbered in sequence and named", () => {
    const migrations = readBundledMigrations();
    expect(migrations.map((migration) => migration.name)).toEqual([
      "init",
      "session_devices",
      "setup_profiles",
      "monitor_model",
      "drop_reports",
      "session_setup_profiles",
    ]);
    expect(migrations[0]?.sql).toContain("CREATE TABLE sessions");
  });

  it("0005_drop_reports removes the reports table of a database migrated before and keeps the sessions", () => {
    const db = openDatabase(IN_MEMORY_PATH);
    const wallClock = createFakeWallClock(createFakeClock(), Date.UTC(2026, 10, 11, 9, 0, 0));
    const migrations = readBundledMigrations();
    migrate(
      db,
      migrations.filter((migration) => migration.version < 5),
      wallClock,
    );
    db.prepare(
      `INSERT INTO sessions (id, code, instructor_token_hash, status, created_at, last_activity_at, seed, allowed_devices)
       VALUES (?, 'ABCDEF', 'hash', 'running', 't', 't', 1, '["monitor-l15"]')`,
    ).run(SESSION_ID);
    db.prepare(
      "INSERT INTO reports (id, session_id, device_instance_id, kind, created_at, payload) VALUES ('r', ?, 'd', 'snapshot', 't', '{}')",
    ).run(SESSION_ID);
    migrate(db, migrations, wallClock);
    const reports = db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'reports%'").all();
    expect(reports).toEqual([]);
    expect(db.prepare("SELECT id FROM sessions").all()).toEqual([{ id: SESSION_ID }]);
    db.close();
  });
});

describe("custom setup profiles of a database from before 0006_session_setup_profiles", () => {
  it("belong to no session: the server opens the database, keeps the rows and shows them to nobody", () => {
    const db = openDatabase(IN_MEMORY_PATH);
    const wallClock = createFakeWallClock(createFakeClock(), Date.UTC(2026, 10, 11, 9, 0, 0));
    const migrations = readBundledMigrations();
    migrate(
      db,
      migrations.filter((migration) => migration.version < 6),
      wallClock,
    );
    const id = customSetupProfileId("00000010-0000-4000-8000-000000000001");
    const session = SessionIdSchema.parse(SESSION_ID);
    db.prepare(
      `INSERT INTO sessions (id, code, instructor_token_hash, status, created_at, last_activity_at, seed, allowed_devices, default_setup_profiles)
       VALUES (?, 'ABCDEF', 'hash', 'running', 't', 't', 1, '["monitor-l15"]', ?)`,
    ).run(SESSION_ID, JSON.stringify({ [FIXTURE_DEVICE_ID]: id }));
    db.prepare(
      "INSERT INTO setup_profiles (id, device_id, name, profile, base_profile_id, created_at, updated_at) VALUES (?, ?, 'Shared', '{}', 'factory', 't', 't')",
    ).run(id, FIXTURE_DEVICE_ID);

    migrate(db, migrations, wallClock);

    const logger = createRecordingLogger();
    const profiles = new SqliteSetupProfileRepository({ db, wallClock, logger });
    expect(profiles.listByDevice(session, FIXTURE_DEVICE_ID)).toEqual([]);
    expect(profiles.findById(session, id)).toBeUndefined();
    expect(profiles.update(session, id, { name: "Mine" })).toBeUndefined();
    expect(profiles.delete(session, id)).toBe(false);
    expect(db.prepare("SELECT id, session_id FROM setup_profiles").all()).toEqual([
      { id, session_id: null },
    ]);
    expect(logger.records).toEqual([]);
    db.close();
  });
});

describe("schema after the bundled migrations", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(IN_MEMORY_PATH);
    migrate(
      db,
      readBundledMigrations(),
      createFakeWallClock(createFakeClock(), Date.UTC(2026, 9, 11, 16, 14, 0)),
    );
  });

  afterEach(() => {
    db.close();
  });

  function columns(table: string): readonly unknown[] {
    return db
      .prepare(`SELECT name FROM pragma_table_info(?) ORDER BY cid`)
      .all(table)
      .map((row) => row["name"]);
  }

  function insertSession(id: string, code: string, status: string): void {
    db.prepare(
      `INSERT INTO sessions (id, code, instructor_token_hash, status, created_at, last_activity_at, seed, allowed_devices)
       VALUES (?, ?, 'hash', ?, 't', 't', 1, '["monitor-l15"]')`,
    ).run(id, code, status);
  }

  function run(sql: string, ...parameters: readonly SQLInputValue[]): void {
    db.prepare(sql).run(...parameters);
  }

  it("creates the tables of persistence-and-auth.md and no scenarios_custom yet", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row["name"]);
    expect(tables).toEqual([
      "event_log",
      "schema_version",
      "session_devices",
      "sessions",
      "setup_profiles",
    ]);
  });

  it("sessions has the documented columns", () => {
    expect(columns("sessions")).toEqual([
      "id",
      "code",
      "instructor_token_hash",
      "status",
      "created_at",
      "last_activity_at",
      "ended_at",
      "seed",
      "scenario_id",
      "allowed_devices",
      "default_setup_profiles",
      "monitor_model",
    ]);
  });

  it("the other tables have the documented columns", () => {
    expect(columns("session_devices")).toEqual([
      "session_id",
      "device_instance_id",
      "device_id",
      "setup_profile",
      "connected",
      "label",
      "removed_at",
    ]);
    expect(columns("event_log")).toEqual([
      "session_id",
      "seq",
      "session_time_ms",
      "source",
      "type",
      "device_instance_id",
      "payload",
    ]);
    expect(columns("setup_profiles")).toEqual([
      "id",
      "device_id",
      "name",
      "profile",
      "base_profile_id",
      "created_at",
      "updated_at",
      "session_id",
    ]);
  });

  it("custom profile names are unique per session and device model, ignoring case", () => {
    insertSession(SESSION_ID, "ABCDEF", "running");
    insertSession(OTHER_SESSION_ID, "GHJKMN", "running");
    const insert = (id: string, deviceId: string, name: string, sessionId = SESSION_ID): void => {
      run(
        "INSERT INTO setup_profiles (id, session_id, device_id, name, profile, base_profile_id, created_at, updated_at) VALUES (?, ?, ?, ?, '{}', 'factory', 't', 't')",
        id,
        sessionId,
        deviceId,
        name,
      );
    };
    insert("p1", FIXTURE_DEVICE_ID, "Evening course");
    expect(() => {
      insert("p2", FIXTURE_DEVICE_ID, "evening course");
    }).toThrow(/UNIQUE/u);
    expect(() => {
      insert("p3", "other-model", "Evening course");
      insert("p4", FIXTURE_DEVICE_ID, "Evening course", OTHER_SESSION_ID);
    }).not.toThrow();
  });

  it("a new session has empty default setup profiles", () => {
    insertSession(SESSION_ID, "ABCDEF", "idle");
    const row = db
      .prepare("SELECT default_setup_profiles FROM sessions WHERE id = ?")
      .get(SESSION_ID);
    expect(row).toEqual({ default_setup_profiles: "{}" });
  });

  it("a label is empty or 1 to 40 characters and removed_at is free text of the repository", () => {
    insertSession(SESSION_ID, "ABCDEF", "running");
    const insertDevice = (index: number, label: string | null): void => {
      run(
        "INSERT INTO session_devices (session_id, device_instance_id, device_id, connected, label) VALUES (?, ?, 'monitor-l15', 0, ?)",
        SESSION_ID,
        `device-${String(index)}`,
        label,
      );
    };
    expect(() => {
      insertDevice(1, null);
      insertDevice(2, "a");
      insertDevice(3, "x".repeat(40));
    }).not.toThrow();
    expect(() => {
      insertDevice(4, "");
    }).toThrow(/CHECK/u);
    expect(() => {
      insertDevice(5, "x".repeat(41));
    }).toThrow(/CHECK/u);
  });

  it("session_devices, event_log and setup_profiles cascade from sessions", () => {
    for (const table of ["session_devices", "event_log", "setup_profiles"]) {
      const keys = db.prepare("SELECT * FROM pragma_foreign_key_list(?)").all(table);
      expect(keys, table).toHaveLength(1);
      expect(keys[0]?.["table"], table).toBe("sessions");
      expect(keys[0]?.["from"], table).toBe("session_id");
      expect(keys[0]?.["to"], table).toBe("id");
      expect(keys[0]?.["on_delete"], table).toBe("CASCADE");
    }
  });

  it("deleting a session deletes its devices and events", () => {
    insertSession(SESSION_ID, "ABCDEF", "running");
    insertSession(OTHER_SESSION_ID, "GHJKMN", "running");
    for (const id of [SESSION_ID, OTHER_SESSION_ID]) {
      run(
        "INSERT INTO session_devices (session_id, device_instance_id, device_id, connected) VALUES (?, ?, 'monitor-l15', 0)",
        id,
        `${id}-device`,
      );
      run(
        "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, 1, 0, 'server', 'sessionStarted', '{}')",
        id,
      );
    }
    run("DELETE FROM sessions WHERE id = ?", SESSION_ID);
    for (const table of ["session_devices", "event_log"]) {
      const rows = db.prepare(`SELECT session_id FROM ${table}`).all();
      expect(
        rows.map((row) => row["session_id"]),
        table,
      ).toEqual([OTHER_SESSION_ID]);
    }
  });

  it("rows of children need an existing session", () => {
    expect(() => {
      run(
        "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, 1, 0, 'server', 'sessionStarted', '{}')",
        SESSION_ID,
      );
    }).toThrow(/FOREIGN KEY/u);
  });

  it("a session code is unique while the session is not ended", () => {
    insertSession(SESSION_ID, "ABCDEF", "idle");
    expect(() => {
      insertSession(OTHER_SESSION_ID, "ABCDEF", "running");
    }).toThrow(/UNIQUE/u);
    expect(() => {
      insertSession("e2d8d2b4-4f1e-4f0a-9b5c-1d7f8f3a9c33", "ABCDEF", "paused");
    }).toThrow(/UNIQUE/u);
  });

  it("an ended session does not reserve its code", () => {
    insertSession(SESSION_ID, "ABCDEF", "ended");
    insertSession(OTHER_SESSION_ID, "ABCDEF", "running");
    insertSession("e2d8d2b4-4f1e-4f0a-9b5c-1d7f8f3a9c33", "ABCDEF", "ended");
    const count = db.prepare("SELECT COUNT(*) AS total FROM sessions WHERE code = 'ABCDEF'").get();
    expect(count).toEqual({ total: 3 });
  });

  it("the code index is a unique partial index on sessions.code", () => {
    const index = db
      .prepare(
        "SELECT * FROM pragma_index_list('sessions') WHERE name = 'sessions_active_code_idx'",
      )
      .get();
    expect(index?.["unique"]).toBe(1);
    expect(index?.["partial"]).toBe(1);
    const indexed = db
      .prepare("SELECT name FROM pragma_index_info('sessions_active_code_idx')")
      .all();
    expect(indexed.map((row) => row["name"])).toEqual(["code"]);
  });

  it("event_log is indexed by (session_id, seq) and seq is unique per session", () => {
    const primary = db
      .prepare("SELECT name FROM pragma_index_list('event_log') WHERE origin = 'pk'")
      .get();
    expect(primary?.["name"]).toBeTypeOf("string");
    const name = String(primary?.["name"]);
    const indexed = db.prepare("SELECT name FROM pragma_index_info(?) ORDER BY seqno").all(name);
    expect(indexed.map((row) => row["name"])).toEqual(["session_id", "seq"]);
    insertSession(SESSION_ID, "ABCDEF", "running");
    const insert = (): void => {
      run(
        "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, 1, 0, 'server', 'sessionStarted', '{}')",
        SESSION_ID,
      );
    };
    insert();
    expect(insert).toThrow(/UNIQUE|PRIMARY KEY/u);
  });

  it("the status and source checks accept exactly the protocol values", () => {
    insertSession(SESSION_ID, "ABCDEF", "running");
    SessionStatusSchema.options.forEach((status, index) => {
      expect(() => {
        insertSession(
          `0c8f6f0e-3f9b-4a39-9d52-3c1f4c6d7a2${String(index)}`,
          `AAAAA${String(index)}`,
          status,
        );
      }).not.toThrow();
    });
    expect(() => {
      insertSession("1c8f6f0e-3f9b-4a39-9d52-3c1f4c6d7a22", "BBBBBB", "archived");
    }).toThrow(/CHECK/u);
    EventSourceSchema.options.forEach((source, index) => {
      run(
        "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, ?, 0, ?, 't', '{}')",
        SESSION_ID,
        index,
        source,
      );
    });
    expect(() => {
      run(
        "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, 99, 0, 'robot', 't', '{}')",
        SESSION_ID,
      );
    }).toThrow(/CHECK/u);
  });

  it("the seed is an unsigned 32-bit integer", () => {
    const insertWithSeed = (seed: number): void => {
      run(
        `INSERT INTO sessions (id, code, instructor_token_hash, status, created_at, last_activity_at, seed, allowed_devices)
         VALUES (?, ?, 'hash', 'idle', 't', 't', ?, '[]')`,
        `seed-${String(seed)}`,
        `S${String(seed)}`,
        seed,
      );
    };
    expect(() => {
      insertWithSeed(0);
    }).not.toThrow();
    expect(() => {
      insertWithSeed(4_294_967_295);
    }).not.toThrow();
    expect(() => {
      insertWithSeed(-1);
    }).toThrow(/CHECK/u);
    expect(() => {
      insertWithSeed(4_294_967_296);
    }).toThrow(/CHECK/u);
  });
});
