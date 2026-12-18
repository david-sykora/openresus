import { createSignal } from "solid-js";

import type { ReadonlySignal } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";

/** Holds the latest patient snapshot of the session. */
export interface SnapshotStore {
  /** The latest snapshot, or `undefined` before the first one arrived. */
  readonly snapshot: ReadonlySignal<PatientSnapshot | undefined>;
  /**
   * Offers a snapshot from the live stream. It is kept only when its `seq`
   * is greater than the current one; anything older or equal is dropped.
   *
   * @returns Whether the snapshot was kept.
   */
  offer(candidate: PatientSnapshot): boolean;
  /**
   * Replaces the snapshot whatever its `seq`. Used for the snapshot of a join
   * acknowledgement, which is the server's last published one: after a server
   * restart its `seq` starts again, and the live stream could otherwise never
   * pass the old, higher value.
   */
  replace(authoritative: PatientSnapshot): void;
}

/** Creates an empty snapshot store. */
export function createSnapshotStore(): SnapshotStore {
  const [snapshot, setSnapshot] = createSignal<PatientSnapshot | undefined>(undefined);
  return {
    snapshot,
    offer(candidate: PatientSnapshot): boolean {
      const current = snapshot();
      if (current !== undefined && candidate.seq <= current.seq) {
        return false;
      }
      setSnapshot(candidate);
      return true;
    },
    replace(authoritative: PatientSnapshot): void {
      setSnapshot(authoritative);
    },
  };
}
