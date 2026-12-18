import { z } from "zod";

import { DeviceIdSchema } from "@openresus/protocol";
import type { DeviceId, SessionDevice } from "@openresus/protocol";

import type { KeyValueStore } from "../../services/app-services.js";

/** Storage key of the pending monitor slots of this tab (PV-07). */
export const PENDING_DEVICES_STORAGE_KEY = "openresus.controlPanel.pendingDevices.v1";

const MS_PER_MINUTE = 60_000;

const PendingSlotSchema = z.strictObject({
  model: DeviceIdSchema,
  /** The session time (ms) at which the link was made. */
  createdMs: z.number().int().nonnegative(),
  /** The instances of the model that were in the session then; a later one replaces the slot. */
  knownIds: z.array(z.string().min(1)),
});

const PendingStoreSchema = z.strictObject({
  sessionId: z.string().min(1),
  slots: z.array(PendingSlotSchema),
});

/** A monitor the instructor made a link for and that has not connected yet (PV-07). */
export type PendingSlot = z.infer<typeof PendingSlotSchema>;

/**
 * Reads the slots of this tab. A value that is not the stored shape, or that belongs to another
 * session, is dropped; so is a second slot of the same model.
 *
 * @param store - The tab's session storage.
 * @param sessionId - The session shown.
 */
export function readPendingSlots(store: KeyValueStore, sessionId: string): readonly PendingSlot[] {
  const raw = store.getItem(PENDING_DEVICES_STORAGE_KEY);
  if (raw === null) {
    return [];
  }
  try {
    const parsed = PendingStoreSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.sessionId !== sessionId) {
      return [];
    }
    return parsed.data.slots.filter(
      (slot, index, all) => all.findIndex((other) => other.model === slot.model) === index,
    );
  } catch {
    // The stored text is not JSON: it is dropped like any other invalid value.
    return [];
  }
}

/**
 * Writes the slots of this tab.
 *
 * @param store - The tab's session storage.
 * @param sessionId - The session shown.
 * @param slots - The slots to keep.
 */
export function writePendingSlots(
  store: KeyValueStore,
  sessionId: string,
  slots: readonly PendingSlot[],
): void {
  store.setItem(PENDING_DEVICES_STORAGE_KEY, JSON.stringify({ sessionId, slots }));
}

/**
 * The slots that still wait: one is replaced by the first device of its model that joined after the
 * slot was made, that is a device whose instance the slot did not know (PV-07).
 *
 * @param slots - The stored slots.
 * @param devices - `session:state.devices`.
 */
export function stillPending(
  slots: readonly PendingSlot[],
  devices: readonly SessionDevice[],
): readonly PendingSlot[] {
  return slots.filter(
    (slot) =>
      !devices.some(
        (device) =>
          device.deviceId === slot.model && !slot.knownIds.includes(device.deviceInstanceId),
      ),
  );
}

/**
 * The slot for a model: the one that exists, else a new one made now. At most one slot per model.
 *
 * @param slots - The stored slots.
 * @param model - The model of the link.
 * @param devices - `session:state.devices`, whose instances of the model the new slot knows.
 * @param nowMs - The session time now.
 */
export function withSlotFor(
  slots: readonly PendingSlot[],
  model: DeviceId,
  devices: readonly SessionDevice[],
  nowMs: number,
): readonly PendingSlot[] {
  if (slots.some((slot) => slot.model === model)) {
    return slots;
  }
  const knownIds = devices
    .filter((device) => device.deviceId === model)
    .map((device) => device.deviceInstanceId);
  return [...slots, { model, createdMs: Math.max(0, Math.floor(nowMs)), knownIds }];
}

/**
 * The slots without the one of a model ("Cancel").
 *
 * @param slots - The stored slots.
 * @param model - The model whose slot goes.
 */
export function withoutSlotFor(
  slots: readonly PendingSlot[],
  model: DeviceId,
): readonly PendingSlot[] {
  return slots.filter((slot) => slot.model !== model);
}

/**
 * Whole minutes since the link was made, from session time; never negative.
 *
 * @param slot - A slot.
 * @param nowMs - The session time now.
 */
export function slotAgeMinutes(slot: PendingSlot, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - slot.createdMs) / MS_PER_MINUTE));
}
