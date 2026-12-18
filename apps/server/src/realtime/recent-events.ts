import type { DeviceInstanceId, EventLogEntry } from "@openresus/protocol";

import { BoundedKeySet } from "./bounded-key-set.js";

/** How many event entry keys of a session the server remembers. */
export const MAX_REMEMBERED_EVENTS = 2048;

/**
 * The device event entries of one session the server has logged, so that an entry a device sends
 * again after a lost acknowledgement is logged once. An entry is the same when the device
 * instance, the `type`, the `sessionTimeMs` and `seq` the device wrote, and the payload are the
 * same. The server replaces the time and the instance when it logs an entry, so the key uses what
 * the device sent. Only the latest {@link MAX_REMEMBERED_EVENTS} keys are kept.
 */
export class RecentEvents {
  private readonly keys = new BoundedKeySet(MAX_REMEMBERED_EVENTS);

  /**
   * @param instanceId - The device instance that sent the entry.
   * @param entry - The entry as the device sent it.
   * @returns Whether the same entry was logged before.
   */
  hasLogged(instanceId: DeviceInstanceId, entry: EventLogEntry): boolean {
    return this.keys.has(keyOf(instanceId, entry));
  }

  /**
   * Remembers that an entry was logged.
   *
   * @param instanceId - The device instance that sent the entry.
   * @param entry - The entry as the device sent it.
   */
  remember(instanceId: DeviceInstanceId, entry: EventLogEntry): void {
    this.keys.add(keyOf(instanceId, entry));
  }
}

function keyOf(instanceId: DeviceInstanceId, entry: EventLogEntry): string {
  const { type, sessionTimeMs, seq, payload } = entry;
  return JSON.stringify([instanceId, type, sessionTimeMs, seq, payload]);
}
