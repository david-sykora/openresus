import { createSignal } from "solid-js";

import type { Clock, TimerHandle } from "@openresus/kernel";

import {
  assignPendingSend,
  clearConfirmedHolds,
  createPendingSendQueue,
  dropPendingKeys,
  dropUnacknowledgedHolds,
  earliestConfirmedAtMs,
  markPendingAcknowledged,
  markPendingAcknowledgedForDropped,
  pendingWanted,
  schedulePendingTimeout,
  setPendingWanted,
} from "./pending-value.js";

import type { PendingMap, PendingSendQueue } from "./pending-value.js";
import type { Accessor } from "solid-js";

const TOGGLE_KEY = "toggle";

/** Local wanted boolean while a toggle send is outstanding. */
export interface PendingToggle {
  /** Shown pressed state when held; `undefined` means use the server value. */
  readonly wanted: Accessor<boolean | undefined>;
  /**
   * Flips from the held wanted state, else from the effective confirmed state (last accepted value
   * until a newer snapshot, else the snapshot). Serialises the send; after acknowledgement only the
   * last wanted state is sent, and nothing if it equals the just-confirmed state.
   */
  readonly press: (snapshotConfirmed: boolean) => void;
  /**
   * Clears holds confirmed by a newer snapshot `seq` or the 3 s timeout
   * (CF-11 confirmation rule applied to toggles).
   */
  readonly onSnapshotSeq: (seq: number) => void;
}

/** Dependencies for {@link createPendingToggle}. */
export interface PendingToggleDeps {
  readonly clock: Clock;
  readonly snapshotSeq: () => number;
  readonly send: (wanted: boolean) => Promise<boolean>;
  readonly onRefusal: () => void;
}

interface ToggleState {
  holds: PendingMap<boolean>;
  timeout: TimerHandle | undefined;
  /** Monotonic send generation so an ack cannot confirm a newer hold (CF-11). */
  nextSendId: number;
  /** Value of the last accepted send, until a newer snapshot arrives. */
  lastAccepted: boolean | undefined;
  /** Snapshot `seq` recorded when {@link ToggleState.lastAccepted} was set. */
  lastAcceptedAtSeq: number | undefined;
}

function clearTimer(clock: Clock, state: ToggleState): void {
  if (state.timeout !== undefined) {
    clock.clearTimeout(state.timeout);
    state.timeout = undefined;
  }
}

function scheduleClear(deps: PendingToggleDeps, state: ToggleState, publish: () => void): void {
  clearTimer(deps.clock, state);
  const atMs = earliestConfirmedAtMs(state.holds);
  if (atMs === undefined) {
    return;
  }
  state.timeout = schedulePendingTimeout(deps.clock, atMs, () => {
    state.timeout = undefined;
    state.holds = clearConfirmedHolds(state.holds, deps.snapshotSeq(), deps.clock.now());
    publish();
    scheduleClear(deps, state, publish);
  });
}

/**
 * Confirmed server state for the next press: the last accepted value until a newer snapshot
 * arrives, else the caller's snapshot value.
 */
function effectiveConfirmed(state: ToggleState, snapshotConfirmed: boolean, seq: number): boolean {
  if (
    state.lastAccepted !== undefined &&
    state.lastAcceptedAtSeq !== undefined &&
    seq <= state.lastAcceptedAtSeq
  ) {
    return state.lastAccepted;
  }
  return snapshotConfirmed;
}

function bindQueue(
  deps: PendingToggleDeps,
  state: ToggleState,
  publish: () => void,
): PendingSendQueue<boolean> {
  let lastAckSeq = 0;
  let lastAckMs = 0;
  return createPendingSendQueue(
    async (next: boolean) => {
      const sendId = state.nextSendId;
      state.nextSendId += 1;
      state.holds = assignPendingSend(state.holds, [TOGGLE_KEY], sendId);
      const accepted = await deps.send(next);
      if (!accepted) {
        state.holds = dropUnacknowledgedHolds(state.holds);
        publish();
        deps.onRefusal();
        return false;
      }
      lastAckSeq = deps.snapshotSeq();
      lastAckMs = deps.clock.now();
      state.lastAccepted = next;
      state.lastAcceptedAtSeq = lastAckSeq;
      state.holds = markPendingAcknowledged(state.holds, sendId, lastAckSeq, lastAckMs);
      publish();
      scheduleClear(deps, state, publish);
      return true;
    },
    {
      onDroppedAsEqual: (dropped: boolean): void => {
        // Redundant follow-up equals the accepted send — confirm its hold.
        state.holds = markPendingAcknowledgedForDropped(
          state.holds,
          [{ key: TOGGLE_KEY, value: dropped }],
          lastAckSeq,
          lastAckMs,
        );
        publish();
        scheduleClear(deps, state, publish);
      },
    },
  );
}

/**
 * Optimistic toggle backed by the shared pending-value model (CF-11).
 *
 * @param deps - Clock, snapshot seq, send and refusal callbacks.
 */
export function createPendingToggle(deps: PendingToggleDeps): PendingToggle {
  const [wanted, setWanted] = createSignal<boolean | undefined>(undefined);
  const state: ToggleState = {
    holds: new Map(),
    timeout: undefined,
    nextSendId: 1,
    lastAccepted: undefined,
    lastAcceptedAtSeq: undefined,
  };
  const publish = (): void => {
    setWanted(pendingWanted(state.holds, TOGGLE_KEY));
  };
  const queue = bindQueue(deps, state, publish);
  return {
    wanted,
    press: (snapshotConfirmed: boolean): void => {
      const confirmed = effectiveConfirmed(state, snapshotConfirmed, deps.snapshotSeq());
      const base = pendingWanted(state.holds, TOGGLE_KEY) ?? confirmed;
      const next = !base;
      state.holds = setPendingWanted(state.holds, TOGGLE_KEY, next);
      publish();
      if (next === confirmed && !queue.inFlight()) {
        state.holds = dropPendingKeys(state.holds, [TOGGLE_KEY]).next;
        publish();
        queue.cancel();
        return;
      }
      queue.enqueue(next);
    },
    onSnapshotSeq: (seq: number): void => {
      state.holds = clearConfirmedHolds(state.holds, seq, deps.clock.now());
      publish();
      scheduleClear(deps, state, publish);
    },
  };
}
