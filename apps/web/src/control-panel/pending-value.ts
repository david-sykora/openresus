import type { Clock, TimerHandle } from "@openresus/kernel";

/** How long a confirmed send may wait for a newer snapshot before the target drops (CF-11). */
export const PENDING_CONFIRM_MS = 3_000;

/** One key's local wanted value while a send is outstanding (CF-11). */
export interface PendingHold<TValue> {
  /** The value the control shows. */
  readonly wanted: TValue;
  /**
   * Generation of the send that carried this hold. Absent after a newer press
   * replaces the hold, or before the hold is included in a send (CF-11).
   */
  readonly sendId: number | undefined;
  /**
   * Snapshot `seq` at the acknowledgement of the send this hold belongs to,
   * once that acknowledgement was accepted. Absent while the send is in flight
   * or has not been acknowledged.
   */
  readonly confirmedAtSeq: number | undefined;
  /** Session clock time of that acknowledgement, for the 3 s fallback. */
  readonly confirmedAtMs: number | undefined;
}

/** Mutable map of held targets keyed by a string id. */
export type PendingMap<TValue> = ReadonlyMap<string, PendingHold<TValue>>;

/** Outcome of recognising a server acknowledgement for held keys. */
export interface AckApplyResult<TValue> {
  readonly next: PendingMap<TValue>;
  /** Keys whose hold was dropped because the command was refused. */
  readonly refused: readonly string[];
}

/**
 * Returns the held wanted value for `key`, or `undefined` when none is held.
 *
 * @param map - Current holds.
 * @param key - Vital or toggle key.
 */
export function pendingWanted<TValue>(map: PendingMap<TValue>, key: string): TValue | undefined {
  return map.get(key)?.wanted;
}

/**
 * Sets or replaces the local wanted value for `key` (CF-11). A replacement clears any prior send
 * membership so an older acknowledgement cannot confirm it.
 *
 * @param map - Current holds.
 * @param key - Vital or toggle key.
 * @param wanted - Value the control shows until confirmation.
 */
export function setPendingWanted<TValue>(
  map: PendingMap<TValue>,
  key: string,
  wanted: TValue,
): PendingMap<TValue> {
  const next = new Map(map);
  next.set(key, {
    wanted,
    sendId: undefined,
    confirmedAtSeq: undefined,
    confirmedAtMs: undefined,
  });
  return next;
}

/**
 * Tags holds for `keys` as belonging to send `sendId` (CF-11). Call when that
 * send leaves the client, before awaiting its acknowledgement.
 *
 * @param map - Current holds.
 * @param keys - Keys included in the outgoing payload.
 * @param sendId - Monotonic send generation for this queue.
 */
export function assignPendingSend<TValue>(
  map: PendingMap<TValue>,
  keys: readonly string[],
  sendId: number,
): PendingMap<TValue> {
  const next = new Map(map);
  for (const key of keys) {
    const hold = next.get(key);
    if (hold !== undefined) {
      next.set(key, { ...hold, sendId });
    }
  }
  return next;
}

/**
 * Records that send `sendId` was accepted at `seq` and `nowMs` (CF-11). Only
 * holds that still belong to that send are marked; a newer press that replaced
 * the hold is left unconfirmed.
 *
 * @param map - Current holds.
 * @param sendId - Generation of the acknowledged send.
 * @param seq - Snapshot `seq` at acknowledgement time.
 * @param nowMs - Injected clock time of the acknowledgement.
 */
export function markPendingAcknowledged<TValue>(
  map: PendingMap<TValue>,
  sendId: number,
  seq: number,
  nowMs: number,
): PendingMap<TValue> {
  const next = new Map(map);
  for (const [key, hold] of next) {
    if (hold.sendId === sendId) {
      next.set(key, { ...hold, confirmedAtSeq: seq, confirmedAtMs: nowMs });
    }
  }
  return next;
}

/** One key and value of a follow-up payload the queue dropped as redundant (CF-11). */
export interface DroppedHold<TValue> {
  readonly key: string;
  readonly value: TValue;
}

/**
 * Marks holds of a dropped follow-up as acknowledged at `seq`/`nowMs` (CF-11). A queued follow-up
 * that equals the just-accepted send is discarded, so no later send carries its holds; they are
 * confirmed by that send instead. A hold is only confirmed when it has not been sent or confirmed
 * yet and still wants the dropped value. A newer press that replaced the hold (another wanted
 * value, possibly still in the coalescer) is left for its own send.
 *
 * @param map - Current holds.
 * @param dropped - Keys and values of the dropped follow-up.
 * @param seq - Snapshot `seq` of the accepted send.
 * @param nowMs - Injected clock time of that acknowledgement.
 */
export function markPendingAcknowledgedForDropped<TValue>(
  map: PendingMap<TValue>,
  dropped: readonly DroppedHold<TValue>[],
  seq: number,
  nowMs: number,
): PendingMap<TValue> {
  const next = new Map(map);
  for (const { key, value } of dropped) {
    const hold = next.get(key);
    const unsent = hold?.sendId === undefined && hold?.confirmedAtSeq === undefined;
    if (hold !== undefined && unsent && hold.wanted === value) {
      next.set(key, { ...hold, confirmedAtSeq: seq, confirmedAtMs: nowMs });
    }
  }
  return next;
}

/**
 * Drops holds for refused keys (CF-11). Other keys are unchanged.
 *
 * @param map - Current holds.
 * @param keys - Keys that were in the refused send.
 */
export function dropPendingKeys<TValue>(
  map: PendingMap<TValue>,
  keys: readonly string[],
): AckApplyResult<TValue> {
  const next = new Map(map);
  const refused: string[] = [];
  for (const key of keys) {
    if (next.delete(key)) {
      refused.push(key);
    }
  }
  return { next, refused };
}

/**
 * Drops every hold that has not been acknowledged yet (CF-11 refusal path).
 *
 * @param map - Current holds.
 */
export function dropUnacknowledgedHolds<TValue>(map: PendingMap<TValue>): PendingMap<TValue> {
  const next = new Map(map);
  for (const [key, hold] of next) {
    if (hold.confirmedAtSeq === undefined) {
      next.delete(key);
    }
  }
  return next;
}

/**
 * Clears holds that a newer snapshot or the 3 s timeout has confirmed (CF-11).
 *
 * @param map - Current holds.
 * @param snapshotSeq - Latest `patient:snapshot` `seq`.
 * @param nowMs - Injected clock time.
 */
export function clearConfirmedHolds<TValue>(
  map: PendingMap<TValue>,
  snapshotSeq: number,
  nowMs: number,
): PendingMap<TValue> {
  const next = new Map(map);
  for (const [key, hold] of next) {
    if (hold.confirmedAtSeq === undefined || hold.confirmedAtMs === undefined) {
      continue;
    }
    const confirmedBySnapshot = snapshotSeq > hold.confirmedAtSeq;
    const confirmedByTimeout = nowMs - hold.confirmedAtMs >= PENDING_CONFIRM_MS;
    if (confirmedBySnapshot || confirmedByTimeout) {
      next.delete(key);
    }
  }
  return next;
}

/** Earliest acknowledgement time among holds that still wait for confirmation. */
export function earliestConfirmedAtMs<TValue>(map: PendingMap<TValue>): number | undefined {
  let earliest: number | undefined;
  for (const hold of map.values()) {
    if (hold.confirmedAtMs === undefined) {
      continue;
    }
    earliest = earliest === undefined ? hold.confirmedAtMs : Math.min(earliest, hold.confirmedAtMs);
  }
  return earliest;
}

/** A pending send that waits for an in-flight acknowledgement (CF-11). */
export interface PendingSendQueue<TPayload> {
  /** Whether a command is waiting for its acknowledgement. */
  readonly inFlight: () => boolean;
  /**
   * Queues `payload` to send after the current round trip, or sends at once
   * when nothing is in flight. Coalesce by replacing a waiting payload.
   */
  readonly enqueue: (payload: TPayload) => void;
  /** Cancels a waiting payload without sending. */
  readonly cancel: () => void;
}

/** Options for {@link createPendingSendQueue}. */
export interface PendingSendQueueOptions<TPayload> {
  /** Equality for skipping a redundant follow-up; defaults to `===`. */
  readonly same?: (left: TPayload, right: TPayload) => boolean;
  /**
   * Called when a waiting payload is dropped because it equals the just-accepted
   * send (CF-11). Callers must mark the matching holds as acknowledged.
   */
  readonly onDroppedAsEqual?: (dropped: TPayload) => void;
}

/**
 * Serialises sends so the next payload goes out only after the previous acknowledgement (CF-11). A
 * waiting payload equal to the one just accepted is dropped so a triple toggle does not send a
 * redundant command; {@link PendingSendQueueOptions.onDroppedAsEqual} then confirms its holds.
 *
 * @param send - Delivers one payload and resolves when the ack returns.
 * @param options - Equality and redundant-drop callback.
 */
export function createPendingSendQueue<TPayload>(
  send: (payload: TPayload) => Promise<boolean>,
  options: PendingSendQueueOptions<TPayload> = {},
): PendingSendQueue<TPayload> {
  const same = options.same ?? ((left: TPayload, right: TPayload): boolean => left === right);
  let flying = false;
  let waiting: TPayload | undefined;
  const flush = (): void => {
    const payload = waiting;
    waiting = undefined;
    if (payload === undefined) {
      flying = false;
      return;
    }
    flying = true;
    void send(payload).then((accepted) => {
      // The queue drains after every acknowledgement, accepted or not.
      if (!accepted) {
        waiting = undefined;
      } else if (waiting !== undefined && same(waiting, payload)) {
        // Follow-up equals the just-confirmed send — confirm its holds.
        const dropped = waiting;
        waiting = undefined;
        options.onDroppedAsEqual?.(dropped);
      }
      flush();
    });
  };
  return {
    inFlight: (): boolean => flying,
    enqueue: (payload: TPayload): void => {
      waiting = payload;
      if (!flying) {
        flush();
      }
    },
    cancel: (): void => {
      waiting = undefined;
    },
  };
}

/**
 * Schedules a one-shot clear of confirmed holds after {@link PENDING_CONFIRM_MS}
 * from `confirmedAtMs`, using the injected clock (CF-11).
 *
 * @param clock - Injected clock.
 * @param confirmedAtMs - Time of the acknowledgement.
 * @param onFire - Called when the timeout elapses.
 */
export function schedulePendingTimeout(
  clock: Clock,
  confirmedAtMs: number,
  onFire: () => void,
): TimerHandle {
  const delay = Math.max(0, PENDING_CONFIRM_MS - (clock.now() - confirmedAtMs));
  return clock.setTimeout(onFire, delay);
}
