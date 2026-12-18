import { SetupProfileSnapshotSchema } from "@openresus/protocol";
import type { DeviceId, SetupProfileSnapshot } from "@openresus/protocol";

import { StorageCorruptionError, StorageValidationError } from "./errors.js";
import { parseProfileContent } from "./setup-profile-content.js";

import type { StorageLogger } from "./row-reader.js";

const TABLE = "session_devices";
const SUBJECT = "session device setup profile";

/**
 * Checks that a snapshot's values match the schema of the device model.
 *
 * @param deviceId - The device model.
 * @param snapshot - The snapshot, or `null` when the instance has none.
 * @returns The snapshot with parsed values, or `null`.
 * @throws {StorageValidationError} when the values do not match the model.
 */
export function snapshotForWrite(
  deviceId: DeviceId,
  snapshot: SetupProfileSnapshot | null,
): SetupProfileSnapshot | null {
  if (snapshot === null) {
    return null;
  }
  const parsed = SetupProfileSnapshotSchema.parse(snapshot);
  const content = parseProfileContent(deviceId, parsed.profile);
  if (!content.ok) {
    throw new StorageValidationError(SUBJECT, content.problems);
  }
  return { profileId: parsed.profileId, profile: content.profile };
}

/**
 * Checks a snapshot read from `session_devices.setup_profile`.
 *
 * @param deviceId - The device model of the row.
 * @param snapshot - The parsed snapshot, or `null`.
 * @param logger - Receives a corruption report.
 * @returns The snapshot with parsed values, or `null`.
 * @throws {StorageCorruptionError} when the values do not match the model.
 */
export function snapshotFromStored(
  deviceId: DeviceId,
  snapshot: SetupProfileSnapshot | null,
  logger: StorageLogger,
): SetupProfileSnapshot | null {
  if (snapshot === null) {
    return null;
  }
  const content = parseProfileContent(deviceId, snapshot.profile);
  if (!content.ok) {
    logger.error({ table: TABLE, problems: content.problems }, "corrupt row in the database");
    throw new StorageCorruptionError(TABLE, content.problems);
  }
  return { profileId: snapshot.profileId, profile: content.profile };
}
