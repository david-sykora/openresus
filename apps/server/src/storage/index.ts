/**
 * SQLite storage of the server: migrations and repositories. SQL exists only
 * inside this folder.
 *
 * @packageDocumentation
 */
export { IN_MEMORY_PATH, openDatabase } from "./database.js";
export {
  MigrationError,
  StorageConflictError,
  StorageCorruptionError,
  StorageReferenceError,
  StorageValidationError,
} from "./errors.js";
export type {
  MigrationErrorCode,
  StorageConflictErrorCode,
  StorageCorruptionErrorCode,
  StorageReferenceErrorCode,
  StorageValidationErrorCode,
} from "./errors.js";
export {
  DEFAULT_EVENT_PAGE_SIZE,
  MAX_EVENT_PAGE_SIZE,
  SqliteEventLogRepository,
} from "./event-log-repository.js";
export type { EventLogRepository, EventPage, NewEventLogEntry } from "./event-log-repository.js";
export { migrate } from "./migrations.js";
export type { Migration, MigrationResult } from "./migrations.js";
export type { StorageLogContext, StorageLogger } from "./row-reader.js";
export type { JsonValue } from "./row-reader.js";
export type { DefaultSetupProfiles } from "./default-setup-profiles.js";
export { SqliteSessionDeviceRepository } from "./session-device-repository.js";
export type {
  NewSessionDevice,
  SessionDeviceRecord,
  SessionDeviceRepository,
} from "./session-device-repository.js";
export { SqliteSessionRepository } from "./session-repository.js";
export type { NewSession, SessionRecord, SessionRepository } from "./session-repository.js";
export { SqliteSetupProfileRepository } from "./setup-profile-repository.js";
export type {
  NewSetupProfile,
  SetupProfileChanges,
  SetupProfileRecord,
  SetupProfileRepository,
} from "./setup-profile-repository.js";
export { openStorage } from "./storage.js";
export type { Storage, StorageOptions } from "./storage.js";
export { IsoTimestampSchema } from "./timestamps.js";
export type { IsoTimestamp } from "./timestamps.js";
