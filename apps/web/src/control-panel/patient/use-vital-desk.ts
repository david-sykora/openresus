import { createSignal, untrack } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type { PartialNumericVitals } from "@openresus/protocol";

import { bindVitalCoalescer } from "./vital-coalesce-bind.js";

import type { CoalescedVitals, VitalTargets } from "./coalesced-vitals.js";
import type { VitalCoalesceCallbacks } from "./vital-coalesce-bind.js";
import type { VitalEntryRequest } from "./vital-entry-model.js";
import type { Accessor } from "solid-js";

/** What the state of the desk reads from its owner; the fields are read when they are used. */
export interface VitalDeskSource {
  readonly clock: Clock;
  /** Sends `setVitals`; resolves to whether the session accepted it. */
  readonly onSend: (vitals: PartialNumericVitals) => Promise<boolean>;
  /** Called when the session refused a send; the held values return to the snapshot (MX-43). */
  readonly onRefusal: () => void;
  /** The `seq` of the last snapshot, for the confirmation of held values. */
  readonly snapshotSeq: number;
  /** The panel is joined; presses and drags are ignored while it is not. */
  readonly enabled: boolean;
}

/** The held values, the value being dragged and the entry request of the desk (MX-43, MX-44). */
export interface VitalDesk {
  /** The values held until the session has acknowledged them and a newer snapshot arrived, or 3 s passed (CF-11). */
  readonly targets: Accessor<VitalTargets>;
  /** The values being dragged with a change time other than "Immediate"; nothing is sent for them yet. */
  readonly dragging: Accessor<VitalTargets>;
  /** Shows the patch at once and sends it after 300 ms without a further press, the last value wins (MX-43). */
  readonly push: (patch: PartialNumericVitals | undefined) => void;
  /** Shows the patch at once and sends it at once. */
  readonly pushNow: (patch: PartialNumericVitals | undefined) => void;
  /** Shows values that were sent by other means until a newer snapshot confirms them (MX-56). */
  readonly hold: (patch: PartialNumericVitals) => void;
  /** Shows a dragged patch without sending it. */
  readonly drag: (patch: PartialNumericVitals) => void;
  /** Forgets the dragged values. */
  readonly endDrag: () => void;
  readonly entry: Accessor<VitalEntryRequest | undefined>;
  readonly setEntry: (request: VitalEntryRequest | undefined) => void;
}

/**
 * The state of the mixing desk: the coalescer with its held values (CF-11), the values of a drag in
 * progress and the open entry request. The coalescer is cleared when the desk leaves.
 *
 * @param source - The clock, the send and refusal callbacks and the sequence of the snapshot.
 */
export function createVitalDesk(source: VitalDeskSource): VitalDesk {
  const [targets, setTargets] = createSignal<VitalTargets>({});
  const [dragging, setDragging] = createSignal<VitalTargets>({});
  const [entry, setEntry] = createSignal<VitalEntryRequest | undefined>();
  const holder: VitalCoalesceCallbacks = {
    send: (vitals) => source.onSend(vitals),
    onRefusal: () => {
      source.onRefusal();
    },
    snapshotSeq: () => source.snapshotSeq,
  };
  const coalescer: CoalescedVitals = bindVitalCoalescer(
    untrack(() => source.clock),
    { get: targets, set: setTargets },
    holder,
    () => holder.snapshotSeq(),
  );
  // Presses stay accepted while a command is in flight (CF-11); only a panel that is not joined blocks.
  const accepted = (patch: PartialNumericVitals | undefined): patch is PartialNumericVitals =>
    patch !== undefined && source.enabled;
  return {
    targets,
    dragging,
    push: (patch: PartialNumericVitals | undefined): void => {
      if (accepted(patch)) {
        coalescer.push(patch);
      }
    },
    pushNow: (patch: PartialNumericVitals | undefined): void => {
      if (accepted(patch)) {
        coalescer.pushNow(patch);
      }
    },
    hold: (patch: PartialNumericVitals): void => {
      coalescer.hold(patch);
    },
    drag: (patch: PartialNumericVitals): void => {
      if (source.enabled) {
        setDragging({ ...dragging(), ...patch });
      }
    },
    endDrag: (): void => {
      setDragging({});
    },
    entry,
    setEntry,
  };
}
