import { describe, expect, it } from "vitest";

import { MigrationError } from "./errors.js";
import { assertAllRegistered, parseMigrationFileName, toMigrations } from "./migration-files.js";

describe("parseMigrationFileName", () => {
  it("reads version and name from NNNN_name.sql", () => {
    expect(parseMigrationFileName("0001_init.sql")).toEqual({ version: 1, name: "init" });
    expect(parseMigrationFileName("0042_add_reports_index.sql")).toEqual({
      version: 42,
      name: "add_reports_index",
    });
    expect(parseMigrationFileName("9999_x1.sql")).toEqual({ version: 9999, name: "x1" });
  });

  it("rejects every other shape", () => {
    const malformed = [
      "1_init.sql",
      "00001_init.sql",
      "0001-init.sql",
      "0001_.sql",
      "0001_Init.sql",
      "0001_init.SQL",
      "0001_init.sql.bak",
      "0001_1init.sql",
      "init.sql",
      "",
      "../0001_init.sql",
    ];
    for (const fileName of malformed) {
      expect(parseMigrationFileName(fileName), fileName).toBeUndefined();
    }
  });
});

describe("toMigrations", () => {
  it("sorts the files by version", () => {
    const migrations = toMigrations([
      { fileName: "0010_c.sql", sql: "SELECT 3;" },
      { fileName: "0002_b.sql", sql: "SELECT 2;" },
      { fileName: "0001_a.sql", sql: "SELECT 1;" },
    ]);
    expect(migrations).toEqual([
      { version: 1, name: "a", sql: "SELECT 1;" },
      { version: 2, name: "b", sql: "SELECT 2;" },
      { version: 10, name: "c", sql: "SELECT 3;" },
    ]);
  });

  it("returns nothing for no files", () => {
    expect(toMigrations([])).toEqual([]);
  });

  it("rejects a malformed file name instead of skipping the file", () => {
    const convert = (): unknown => toMigrations([{ fileName: "0001-init.sql", sql: "" }]);
    expect(convert).toThrow(MigrationError);
    expect(convert).toThrow(/0001-init\.sql/u);
  });
});

describe("assertAllRegistered", () => {
  it("accepts a folder whose .sql files are all registered", () => {
    expect(() => {
      assertAllRegistered(["0001_init.sql", "notes.txt"], ["0001_init.sql"]);
    }).not.toThrow();
  });

  it("names every .sql file that is not registered", () => {
    const check = (): void => {
      assertAllRegistered(
        ["0003_late.sql", "0001_init.sql", "0002_extra.sql", "readme.md"],
        ["0001_init.sql"],
      );
    };
    expect(check).toThrow(MigrationError);
    expect(check).toThrow(/0002_extra\.sql, 0003_late\.sql/u);
  });
});
