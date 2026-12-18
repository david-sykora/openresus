import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BUSY_TIMEOUT_MS, IN_MEMORY_PATH, openDatabase, runInTransaction } from "./database.js";
import { StorageValidationError } from "./errors.js";

import type { DatabaseSync } from "node:sqlite";

function pragma(db: DatabaseSync, name: string): unknown {
  const row = db.prepare(`PRAGMA ${name}`).get();
  return row === undefined ? undefined : Object.values(row)[0];
}

describe("openDatabase", () => {
  const opened: DatabaseSync[] = [];
  let directory = "";

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "openresus-db-"));
  });

  afterEach(() => {
    for (const db of opened.splice(0)) {
      if (db.isOpen) {
        db.close();
      }
    }
    rmSync(directory, { recursive: true, force: true });
  });

  function open(path: string): DatabaseSync {
    const db = openDatabase(path);
    opened.push(db);
    return db;
  }

  it("supports :memory: databases", () => {
    const db = open(IN_MEMORY_PATH);
    expect(db.isOpen).toBe(true);
    db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY)");
    db.exec("INSERT INTO sample (id) VALUES (1)");
    expect(db.prepare("SELECT COUNT(*) AS total FROM sample").get()).toEqual({ total: 1 });
  });

  it("turns WAL mode on for a database file", () => {
    const db = open(join(directory, "wal.sqlite"));
    expect(pragma(db, "journal_mode")).toBe("wal");
  });

  it("syncs a database file at checkpoints only (synchronous NORMAL, safe with WAL)", () => {
    const db = open(join(directory, "sync.sqlite"));
    // 1 is NORMAL: a commit no longer waits for the disk, a power loss may lose the newest ones.
    expect(pragma(db, "synchronous")).toBe(1);
  });

  it("keeps a database file between opens", () => {
    const path = join(directory, "keep.sqlite");
    const first = open(path);
    first.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY)");
    first.exec("INSERT INTO sample (id) VALUES (7)");
    first.close();
    const second = open(path);
    expect(second.prepare("SELECT id FROM sample").get()).toEqual({ id: 7 });
  });

  it("turns foreign keys on", () => {
    const db = open(IN_MEMORY_PATH);
    expect(pragma(db, "foreign_keys")).toBe(1);
    db.exec("CREATE TABLE parent (id INTEGER PRIMARY KEY)");
    db.exec("CREATE TABLE child (parent_id INTEGER NOT NULL REFERENCES parent (id))");
    expect(() => {
      db.exec("INSERT INTO child (parent_id) VALUES (99)");
    }).toThrow(/FOREIGN KEY constraint failed/u);
  });

  it("sets a busy timeout", () => {
    const db = open(IN_MEMORY_PATH);
    expect(BUSY_TIMEOUT_MS).toBe(5000);
    expect(pragma(db, "busy_timeout")).toBe(BUSY_TIMEOUT_MS);
  });

  it("rejects an empty path", () => {
    expect(() => openDatabase("")).toThrow(StorageValidationError);
  });

  it("fails when the database file cannot be opened", () => {
    expect(() => openDatabase(join(directory, "missing-folder", "db.sqlite"))).toThrow(Error);
  });

  it("fails when the file is not a database", () => {
    const path = join(directory, "garbage.sqlite");
    writeFileSync(path, "this is not an SQLite database file, just some text".repeat(50));
    expect(() => openDatabase(path)).toThrow(/not a database/u);
  });
});

describe("runInTransaction", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(IN_MEMORY_PATH);
    db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY)");
  });

  afterEach(() => {
    db.close();
  });

  function count(): unknown {
    return db.prepare("SELECT COUNT(*) AS total FROM sample").get();
  }

  it("commits the work and returns its result", () => {
    const result = runInTransaction(db, () => {
      db.exec("INSERT INTO sample (id) VALUES (1)");
      expect(db.isTransaction).toBe(true);
      return "done";
    });
    expect(result).toBe("done");
    expect(db.isTransaction).toBe(false);
    expect(count()).toEqual({ total: 1 });
  });

  it("rolls everything back and rethrows when the work fails", () => {
    const failure = new Error("boom");
    expect(() =>
      runInTransaction(db, () => {
        db.exec("INSERT INTO sample (id) VALUES (1)");
        throw failure;
      }),
    ).toThrow(failure);
    expect(db.isTransaction).toBe(false);
    expect(count()).toEqual({ total: 0 });
  });

  it("joins a transaction that is already open", () => {
    db.exec("BEGIN");
    runInTransaction(db, () => {
      db.exec("INSERT INTO sample (id) VALUES (1)");
    });
    expect(db.isTransaction).toBe(true);
    db.exec("ROLLBACK");
    expect(count()).toEqual({ total: 0 });
  });
});
