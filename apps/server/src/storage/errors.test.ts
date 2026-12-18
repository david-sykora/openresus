import { describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import {
  MigrationError,
  StorageConflictError,
  StorageCorruptionError,
  StorageReferenceError,
  StorageValidationError,
} from "./errors.js";

describe("storage errors", () => {
  it("StorageCorruptionError is an AppError with the table and every problem", () => {
    const error = new StorageCorruptionError("sessions", ["status: bad", "code: bad"]);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("StorageCorruptionError");
    expect(error.code).toBe("STORAGE_CORRUPTION");
    expect(error.table).toBe("sessions");
    expect(error.problems).toEqual(["status: bad", "code: bad"]);
    expect(error.message).toContain("sessions");
    expect(error.message).toContain("- status: bad");
    expect(error.message).toContain("- code: bad");
  });

  it("StorageValidationError is an AppError that lists every problem", () => {
    const error = new StorageValidationError("new session", ["code: bad"]);
    expect(error).toBeInstanceOf(AppError);
    expect(error.name).toBe("StorageValidationError");
    expect(error.code).toBe("INVALID_INPUT");
    expect(error.problems).toEqual(["code: bad"]);
    expect(error.message).toBe("Invalid new session:\n- code: bad");
  });

  it("StorageConflictError is an AppError that names the table", () => {
    const error = new StorageConflictError("sessions");
    expect(error).toBeInstanceOf(AppError);
    expect(error.name).toBe("StorageConflictError");
    expect(error.code).toBe("CONFLICT");
    expect(error.table).toBe("sessions");
  });

  it("StorageReferenceError is an AppError that names the table", () => {
    const error = new StorageReferenceError("event_log");
    expect(error).toBeInstanceOf(AppError);
    expect(error.name).toBe("StorageReferenceError");
    expect(error.code).toBe("UNKNOWN_REFERENCE");
    expect(error.table).toBe("event_log");
  });

  it("MigrationError is an AppError with a typed code", () => {
    const error = new MigrationError("SCHEMA_TOO_NEW", "too new");
    expect(error).toBeInstanceOf(AppError);
    expect(error.name).toBe("MigrationError");
    expect(error.code).toBe("SCHEMA_TOO_NEW");
    expect(error.message).toBe("too new");
  });
});
