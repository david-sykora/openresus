import { AppError } from "@openresus/kernel";

/** The code of a caught error for the log, without its message. */
export function unlockErrorCode(error: unknown): string {
  return error instanceof AppError ? String(error.code) : "unknown";
}
