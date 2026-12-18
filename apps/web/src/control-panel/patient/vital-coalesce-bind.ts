import { createEffect, onCleanup, untrack } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type { PartialNumericVitals } from "@openresus/protocol";

import { createCoalescedVitals } from "./coalesced-vitals.js";

import type { CoalescedVitals, VitalTargets } from "./coalesced-vitals.js";

/** Callbacks the coalescer needs from the section (CF-11). */
export interface VitalCoalesceCallbacks {
  send: (vitals: PartialNumericVitals) => Promise<boolean>;
  onRefusal: () => void;
  snapshotSeq: () => number;
}

/** Target signal pair for the coalescer. */
export interface VitalTargetStore {
  readonly get: () => VitalTargets;
  readonly set: (targets: VitalTargets) => void;
}

/**
 * Creates the coalescer and keeps its send/refusal/seq handles in sync (CF-11).
 *
 * @param clock - Injected session clock.
 * @param store - Held display targets.
 * @param holder - Mutable callbacks updated from effects.
 * @param readSeq - Reactive snapshot sequence for clearing holds.
 */
export function bindVitalCoalescer(
  clock: Clock,
  store: VitalTargetStore,
  holder: VitalCoalesceCallbacks,
  readSeq: () => number,
): CoalescedVitals {
  const coalescer = untrack(() =>
    createCoalescedVitals({
      clock,
      getTargets: store.get,
      setTargets: store.set,
      snapshotSeq: () => holder.snapshotSeq(),
      send: (vitals) => holder.send(vitals),
      onRefusal: () => {
        holder.onRefusal();
      },
    }),
  );
  createEffect(() => {
    coalescer.onSnapshotSeq(readSeq());
  });
  onCleanup(() => {
    coalescer.cancel();
  });
  return coalescer;
}
