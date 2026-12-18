import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";

import { IN_MEMORY_PATH, openDatabase } from "./database.js";
import { MigrationError, StorageCorruptionError } from "./errors.js";
import { migrate, readSchemaVersion } from "./migrations.js";

import type { Migration } from "./migrations.js";
import type { DatabaseSync } from "node:sqlite";

const ANCHOR_MS = Date.UTC(2026, 9, 11, 16, 14, 0);

const CREATE_ALPHA: Migration = {
  version: 1,
  name: "alpha",
  sql: "CREATE TABLE alpha (id INTEGER PRIMARY KEY);",
};
const CREATE_BETA: Migration = {
  version: 2,
  name: "beta",
  sql: "CREATE TABLE beta (id INTEGER PRIMARY KEY);",
};
const CREATE_GAMMA: Migration = {
  version: 3,
  name: "gamma",
  sql: "CREATE TABLE gamma (id INTEGER PRIMARY KEY);",
};

describe("migrate", () => {
  let db: DatabaseSync;
  const clock = createFakeClock();
  const wallClock = createFakeWallClock(clock, ANCHOR_MS);

  beforeEach(() => {
    db = openDatabase(IN_MEMORY_PATH);
  });

  afterEach(() => {
    db.close();
  });

  function tableNames(): readonly unknown[] {
    return db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row["name"]);
  }

  function recordedVersions(): readonly unknown[] {
    return db
      .prepare("SELECT version, name, applied_at FROM schema_version ORDER BY version")
      .all()
      .map((row) => ({ ...row }));
  }

  it("applies the migrations in version order and records each version", () => {
    const result = migrate(db, [CREATE_ALPHA, CREATE_BETA, CREATE_GAMMA], wallClock);
    expect(result).toEqual({ version: 3, applied: [1, 2, 3] });
    expect(tableNames()).toEqual(["alpha", "beta", "gamma", "schema_version"]);
    expect(recordedVersions()).toEqual([
      { version: 1, name: "alpha", applied_at: "2026-10-11T16:14:00.000Z" },
      { version: 2, name: "beta", applied_at: "2026-10-11T16:14:00.000Z" },
      { version: 3, name: "gamma", applied_at: "2026-10-11T16:14:00.000Z" },
    ]);
  });

  it("stamps applied_at with the injected clock", () => {
    migrate(db, [CREATE_ALPHA], wallClock);
    clock.advanceBy(60_000);
    migrate(db, [CREATE_ALPHA, CREATE_BETA], wallClock);
    expect(recordedVersions()).toEqual([
      { version: 1, name: "alpha", applied_at: "2026-10-11T16:14:00.000Z" },
      { version: 2, name: "beta", applied_at: "2026-10-11T16:15:00.000Z" },
    ]);
  });

  it("runs the SQL of the migrations one after the other in version order", () => {
    const first: Migration = {
      version: 1,
      name: "first",
      sql: "CREATE TABLE steps (step TEXT NOT NULL); INSERT INTO steps (step) VALUES ('one');",
    };
    const second: Migration = {
      version: 2,
      name: "second",
      sql: "INSERT INTO steps (step) VALUES ('two');",
    };
    const third: Migration = {
      version: 3,
      name: "third",
      sql: "INSERT INTO steps (step) VALUES ('three');",
    };
    migrate(db, [first, second, third], wallClock);
    const steps = db.prepare("SELECT step FROM steps ORDER BY rowid").all();
    expect(steps.map((row) => row["step"])).toEqual(["one", "two", "three"]);
  });

  it("is idempotent: a restart applies nothing and changes nothing", () => {
    migrate(db, [CREATE_ALPHA, CREATE_BETA], wallClock);
    clock.advanceBy(1000);
    const again = migrate(db, [CREATE_ALPHA, CREATE_BETA], wallClock);
    expect(again).toEqual({ version: 2, applied: [] });
    expect(recordedVersions()).toHaveLength(2);
    expect(readSchemaVersion(db)).toBe(2);
  });

  it("applies only the migrations the database does not have yet", () => {
    migrate(db, [CREATE_ALPHA], wallClock);
    const result = migrate(db, [CREATE_ALPHA, CREATE_BETA, CREATE_GAMMA], wallClock);
    expect(result).toEqual({ version: 3, applied: [2, 3] });
    expect(tableNames()).toEqual(["alpha", "beta", "gamma", "schema_version"]);
  });

  it("runs each migration in its own transaction: the failing one is undone, earlier ones stay", () => {
    const failing: Migration = {
      version: 2,
      name: "broken",
      sql: "CREATE TABLE half (id INTEGER); INSERT INTO missing_table (id) VALUES (1);",
    };
    expect(() => migrate(db, [CREATE_ALPHA, failing, CREATE_GAMMA], wallClock)).toThrow(
      MigrationError,
    );
    expect(tableNames()).toEqual(["alpha", "schema_version"]);
    expect(recordedVersions()).toHaveLength(1);
    expect(db.isTransaction).toBe(false);
  });

  it("reports which migration failed and why", () => {
    const failing: Migration = { version: 1, name: "broken", sql: "NOT SQL AT ALL;" };
    try {
      migrate(db, [failing], wallClock);
      expect.unreachable("migrate must throw");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(MigrationError);
      if (error instanceof MigrationError) {
        expect(error.code).toBe("MIGRATION_FAILED");
        expect(error.message).toContain("0001_broken");
        expect(error.message).toContain("syntax error");
      }
    }
  });

  it("continues from the failed migration once it is fixed", () => {
    const broken: Migration = { version: 2, name: "beta", sql: "SELECT * FROM missing_table;" };
    expect(() => migrate(db, [CREATE_ALPHA, broken], wallClock)).toThrow(MigrationError);
    const result = migrate(db, [CREATE_ALPHA, CREATE_BETA], wallClock);
    expect(result).toEqual({ version: 2, applied: [2] });
  });

  it("refuses a database whose version is newer than the code and changes nothing", () => {
    migrate(db, [CREATE_ALPHA, CREATE_BETA, CREATE_GAMMA], wallClock);
    const before = tableNames();
    try {
      migrate(db, [CREATE_ALPHA], wallClock);
      expect.unreachable("migrate must refuse a newer database");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(MigrationError);
      if (error instanceof MigrationError) {
        expect(error.code).toBe("SCHEMA_TOO_NEW");
        expect(error.message).toContain("version 3");
        expect(error.message).toContain("version 1");
      }
    }
    expect(tableNames()).toEqual(before);
    expect(readSchemaVersion(db)).toBe(3);
  });

  it("refuses a database exactly one version ahead and accepts the same version", () => {
    migrate(db, [CREATE_ALPHA, CREATE_BETA], wallClock);
    expect(() => migrate(db, [CREATE_ALPHA], wallClock)).toThrow(MigrationError);
    expect(migrate(db, [CREATE_ALPHA, CREATE_BETA], wallClock).applied).toEqual([]);
  });

  it("skips a migration another process applied while this one was running", () => {
    const racing: Migration = {
      version: 1,
      name: "alpha",
      sql: `${CREATE_ALPHA.sql} INSERT INTO schema_version (version, name, applied_at) VALUES (2, 'beta', 'elsewhere');`,
    };
    const result = migrate(db, [racing, CREATE_BETA], wallClock);
    expect(result).toEqual({ version: 2, applied: [1] });
    expect(tableNames()).toEqual(["alpha", "schema_version"]);
  });

  it("rejects migrations that are not numbered 1, 2, 3 without gaps and applies none", () => {
    const withGap = [CREATE_ALPHA, CREATE_GAMMA];
    const duplicate = [CREATE_ALPHA, { ...CREATE_ALPHA, name: "again" }];
    const notFromOne = [CREATE_BETA];
    const unordered = [CREATE_BETA, CREATE_ALPHA];
    for (const migrations of [withGap, duplicate, notFromOne, unordered]) {
      try {
        migrate(db, migrations, wallClock);
        expect.unreachable("migrate must reject the sequence");
      } catch (error: unknown) {
        expect(error).toBeInstanceOf(MigrationError);
        if (error instanceof MigrationError) {
          expect(error.code).toBe("INVALID_MIGRATIONS");
        }
      }
    }
    expect(tableNames()).toEqual([]);
  });

  it("with no migrations the version is 0", () => {
    expect(migrate(db, [], wallClock)).toEqual({ version: 0, applied: [] });
  });
});

describe("readSchemaVersion", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(IN_MEMORY_PATH);
  });

  afterEach(() => {
    db.close();
  });

  it("is 0 for a new database and creates schema_version", () => {
    expect(readSchemaVersion(db)).toBe(0);
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'")
      .get();
    expect(table).toEqual({ name: "schema_version" });
  });

  it("is the highest recorded version", () => {
    readSchemaVersion(db);
    db.exec(
      "INSERT INTO schema_version (version, name, applied_at) VALUES (1, 'a', 't'), (7, 'b', 't'), (3, 'c', 't')",
    );
    expect(readSchemaVersion(db)).toBe(7);
  });

  it("reports an impossible recorded version as corruption", () => {
    readSchemaVersion(db);
    db.exec("INSERT INTO schema_version (version, name, applied_at) VALUES (-1, 'a', 't')");
    expect(() => readSchemaVersion(db)).toThrow(StorageCorruptionError);
  });

  it("reports a schema_version table of the wrong shape as corruption", () => {
    db.exec("CREATE TABLE schema_version (version TEXT, name TEXT, applied_at TEXT)");
    db.exec("INSERT INTO schema_version (version, name, applied_at) VALUES ('latest', 'a', 't')");
    expect(() => readSchemaVersion(db)).toThrow(StorageCorruptionError);
  });
});
