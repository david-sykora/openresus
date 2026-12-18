import { EventLogEntrySchema } from "@openresus/protocol";
import type { EventLogEntry, EventSource } from "@openresus/protocol";

/** The instance of the test device. */
export const TEST_DEVICE_INSTANCE_ID = "2f0c1c3e-5b7a-4a56-9a39-0e5f0c1d7a11";

/** Optional fields of a test entry. */
export interface EntryOverrides {
  readonly sessionTimeMs?: number;
  readonly source?: EventSource;
  readonly deviceInstanceId?: string;
}

/**
 * A test entry of the event log, validated by the protocol schema. The session time is `seq`
 * seconds and the source is the instructor unless overridden.
 *
 * @param seq - Sequence number of the entry.
 * @param type - The entry type.
 * @param payload - The payload as it is on the wire.
 * @param overrides - Session time, source or device instance.
 * @returns The parsed entry.
 */
export function entry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  overrides: EntryOverrides = {},
): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    type,
    payload,
    sessionTimeMs: overrides.sessionTimeMs ?? seq * 1000,
    source: overrides.source ?? "instructor",
    ...(overrides.deviceInstanceId === undefined
      ? {}
      : { deviceInstanceId: overrides.deviceInstanceId }),
  });
}

/**
 * A shock delivered by a device, an automatic entry.
 *
 * @param seq - Sequence number of the entry.
 * @returns The parsed `defibrillate` entry.
 */
export function shockEntry(seq: number): EventLogEntry {
  return entry(
    seq,
    "defibrillate",
    { energyJ: 150, synchronized: false, shockNumber: 1, at: seq * 1000 },
    { source: "device", deviceInstanceId: TEST_DEVICE_INSTANCE_ID },
  );
}
