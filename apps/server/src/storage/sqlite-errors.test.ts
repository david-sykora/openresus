import { describe, expect, it } from "vitest";

import { IN_MEMORY_PATH, openDatabase } from "./database.js";
import { isForeignKeyViolation, isUniqueViolation } from "./sqlite-errors.js";

function failureOf(action: () => void): unknown {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown value itself.
    return error;
  }
  return undefined;
}

describe("isUniqueViolation", () => {
  it("recognises a duplicate primary key and a duplicate unique value", () => {
    const db = openDatabase(IN_MEMORY_PATH);
    db.exec("CREATE TABLE sample (id TEXT PRIMARY KEY, label TEXT) STRICT");
    db.exec("CREATE UNIQUE INDEX sample_label_idx ON sample (label)");
    db.exec("INSERT INTO sample (id, label) VALUES ('1', 'a')");
    const duplicateId = failureOf(() => {
      db.exec("INSERT INTO sample (id, label) VALUES ('1', 'b')");
    });
    const duplicateLabel = failureOf(() => {
      db.exec("INSERT INTO sample (id, label) VALUES ('2', 'a')");
    });
    expect(isUniqueViolation(duplicateId)).toBe(true);
    expect(isUniqueViolation(duplicateLabel)).toBe(true);
    db.close();
  });

  it("does not treat other failures as duplicates", () => {
    const db = openDatabase(IN_MEMORY_PATH);
    db.exec("CREATE TABLE sample (id TEXT PRIMARY KEY, label TEXT NOT NULL) STRICT");
    const notNull = failureOf(() => {
      db.exec("INSERT INTO sample (id, label) VALUES ('1', NULL)");
    });
    const syntax = failureOf(() => {
      db.exec("NOT SQL");
    });
    expect(isUniqueViolation(notNull)).toBe(false);
    expect(isUniqueViolation(syntax)).toBe(false);
    expect(isUniqueViolation(new Error("UNIQUE constraint failed"))).toBe(false);
    expect(isUniqueViolation("UNIQUE")).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
    db.close();
  });
});

describe("isForeignKeyViolation", () => {
  it("recognises a row that refers to a missing row", () => {
    const db = openDatabase(IN_MEMORY_PATH);
    db.exec("CREATE TABLE parent (id INTEGER PRIMARY KEY) STRICT");
    db.exec("CREATE TABLE child (parent_id INTEGER NOT NULL REFERENCES parent (id)) STRICT");
    const failure = failureOf(() => {
      db.exec("INSERT INTO child (parent_id) VALUES (5)");
    });
    expect(isForeignKeyViolation(failure)).toBe(true);
    db.close();
  });

  it("does not treat other failures as foreign key violations", () => {
    const db = openDatabase(IN_MEMORY_PATH);
    db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY) STRICT");
    db.exec("INSERT INTO sample (id) VALUES (1)");
    const duplicate = failureOf(() => {
      db.exec("INSERT INTO sample (id) VALUES (1)");
    });
    expect(isForeignKeyViolation(duplicate)).toBe(false);
    expect(isForeignKeyViolation(new Error("FOREIGN KEY constraint failed"))).toBe(false);
    expect(isForeignKeyViolation(null)).toBe(false);
    db.close();
  });
});
