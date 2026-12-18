import { createComputed, createEffect, createMemo, createSignal } from "solid-js";

import type { DeviceId, SessionDevice } from "@openresus/protocol";

import {
  readPendingSlots,
  slotAgeMinutes,
  stillPending,
  withSlotFor,
  withoutSlotFor,
  writePendingSlots,
} from "./pending-devices.js";

import type { KeyValueStore } from "../../services/app-services.js";
import type { PendingSlot } from "./pending-devices.js";
import type { Accessor } from "solid-js";

/** What {@link createPendingDevices} reads. */
export interface PendingDevicesInput {
  /** The tab's session storage. */
  readonly store: KeyValueStore;
  /** The session shown; the slots of another session are not read. */
  readonly sessionId: Accessor<string | undefined>;
  readonly devices: Accessor<readonly SessionDevice[]>;
  /** The session time now, which dates a new slot and ages the others. */
  readonly nowMs: Accessor<number>;
}

/** The monitors the instructor made a link for that have not connected yet (PV-07). */
export interface PendingDevices {
  /** The slots that still wait, in the order they were made. */
  readonly slots: Accessor<readonly PendingSlot[]>;
  /** Makes the slot of a model unless it exists; resolves `true` when it was made now. */
  readonly ensure: (model: DeviceId) => boolean;
  /** Removes the slot of a model ("Cancel"). */
  readonly cancel: (model: DeviceId) => void;
  /** Whole minutes since a slot was made. */
  readonly ageMinutes: (slot: PendingSlot) => number;
}

/**
 * The pending monitor slots of this tab: kept in the tab's session storage, replaced by the first
 * device of their model that joins after they were made, and removed by "Cancel" (PV-07).
 *
 * @param input - Storage, session, devices and session time.
 */
export function createPendingDevices(input: PendingDevicesInput): PendingDevices {
  const [stored, setStored] = createSignal<readonly PendingSlot[]>([]);
  // The slots are read again when the session changes, so a tab never shows those of another one.
  createComputed(() => {
    const sessionId = input.sessionId();
    setStored(sessionId === undefined ? [] : readPendingSlots(input.store, sessionId));
  });
  const slots = createMemo((): readonly PendingSlot[] => stillPending(stored(), input.devices()));
  const replace = (next: readonly PendingSlot[]): void => {
    setStored(next);
    const sessionId = input.sessionId();
    if (sessionId !== undefined) {
      writePendingSlots(input.store, sessionId, next);
    }
  };
  // A slot that a joined device replaced is removed from the storage too.
  createEffect(() => {
    const waiting = slots();
    if (waiting.length !== stored().length) {
      replace(waiting);
    }
  });
  return {
    slots,
    ensure: (model): boolean => {
      const existing = slots().some((slot) => slot.model === model);
      if (!existing) {
        replace(withSlotFor(slots(), model, input.devices(), input.nowMs()));
      }
      return !existing;
    },
    cancel: (model): void => {
      replace(withoutSlotFor(slots(), model));
    },
    ageMinutes: (slot): number => slotAgeMinutes(slot, input.nowMs()),
  };
}
