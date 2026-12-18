import type {
  DeviceId,
  DeviceInstanceId,
  DeviceLabel,
  SessionId,
  SetupProfileSnapshot,
} from "@openresus/protocol";

/** A device that takes part in a session. */
export interface SessionDeviceRecord {
  /** The session the device belongs to. */
  readonly sessionId: SessionId;
  /** Identifier of the device within the session. */
  readonly deviceInstanceId: DeviceInstanceId;
  /** Device model. */
  readonly deviceId: DeviceId;
  /**
   * Snapshot of the setup profile the server last sent (`{ profileId, profile }`);
   * `null` means none was set. A later edit of the named profile does not change this.
   */
  readonly setupProfile: SetupProfileSnapshot | null;
  /** Whether the device's socket is connected. */
  readonly connected: boolean;
  /** The name the instructor gave the device (1 to 40 characters); `null` for none. */
  readonly label: DeviceLabel | null;
  /** When the instructor removed the device (ISO 8601 UTC); `null` while it is part of the session. */
  readonly removedAt: string | null;
}

/**
 * A device to store: the stored record without the label and the removal, which
 * a new device does not have and an update never changes (see `setLabel`, `markRemoved`).
 */
export type NewSessionDevice = Omit<SessionDeviceRecord, "label" | "removedAt">;

/** Storage of the devices of sessions. */
export interface SessionDeviceRepository {
  /**
   * Adds a device to a session, or replaces the model, setup profile and
   * connection state of a device that is already there (same session and
   * device instance). The position in the session's device list does not change;
   * the label and the removal of a known device are not touched.
   *
   * @param input - The device.
   * @returns The stored device.
   * @throws {StorageValidationError} when `input` is not valid.
   * @throws {StorageReferenceError} when the session does not exist.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  upsert(input: NewSessionDevice): SessionDeviceRecord;

  /**
   * Sets whether a device is connected.
   *
   * @param sessionId - The session.
   * @param deviceInstanceId - The device within the session.
   * @param connected - New connection state.
   * @returns `true` when the device exists.
   */
  setConnected(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
    connected: boolean,
  ): boolean;

  /**
   * Lists the devices of a session that were not removed, in the order they were added.
   *
   * @param sessionId - The session.
   * @returns The devices; empty for an unknown session.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  listBySession(sessionId: SessionId): readonly SessionDeviceRecord[];

  /**
   * Reads one device of a session, also when it was removed.
   *
   * @param sessionId - The session.
   * @param deviceInstanceId - The device within the session.
   * @returns The device, or `undefined` when the session has no such device.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  findByInstance(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
  ): SessionDeviceRecord | undefined;

  /**
   * Sets the label of a device that is part of the session.
   *
   * @param sessionId - The session.
   * @param deviceInstanceId - The device within the session.
   * @param label - The new label.
   * @returns The updated device, or `undefined` when the device is unknown or was removed.
   * @throws {StorageValidationError} when `label` is not a valid label.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  setLabel(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
    label: string,
  ): SessionDeviceRecord | undefined;

  /**
   * Marks a device as removed (with the wall clock's time) and not connected.
   * The row is kept, so the removal can be told from a device that never joined.
   *
   * @param sessionId - The session.
   * @param deviceInstanceId - The device within the session.
   * @returns `true` when the device was part of the session, `false` when it is unknown or was removed already.
   */
  markRemoved(sessionId: SessionId, deviceInstanceId: DeviceInstanceId): boolean;

  /**
   * Stores a setup profile snapshot on a device that is part of the session.
   *
   * @param sessionId - The session.
   * @param deviceInstanceId - The device within the session.
   * @param snapshot - The id and a copy of the values.
   * @returns The updated device, or `undefined` when the device is unknown or was removed.
   * @throws {StorageValidationError} when `snapshot` is not valid for the device's model.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  setSetupProfile(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
    snapshot: SetupProfileSnapshot,
  ): SessionDeviceRecord | undefined;
}
