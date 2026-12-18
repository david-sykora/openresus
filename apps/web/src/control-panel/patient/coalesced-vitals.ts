import type { Clock, TimerHandle } from "@openresus/kernel";
import type { PartialNumericVitals } from "@openresus/protocol";

import {
  PENDING_CONFIRM_MS,
  assignPendingSend,
  clearConfirmedHolds,
  createPendingSendQueue,
  dropUnacknowledgedHolds,
  earliestConfirmedAtMs,
  markPendingAcknowledged,
  markPendingAcknowledgedForDropped,
  pendingWanted,
  schedulePendingTimeout,
  setPendingWanted,
} from "../pending-value.js";
import { VITAL_COALESCE_MS, createCoalescer } from "./coalesce.js";

import type { DroppedHold, PendingMap, PendingSendQueue } from "../pending-value.js";
import type { Coalescer } from "./coalesce.js";

/** Target shown while a vital is held (CF-11). */
export type VitalTargets = PartialNumericVitals;

/** Coalesced vital sender used by the run screen (CF-11). */
export interface CoalescedVitals {
  readonly targets: () => VitalTargets;
  readonly push: (patch: PartialNumericVitals) => void;
  /**
   * Like {@link CoalescedVitals.push}, but sends at once instead of after the idle time: the
   * release of a fader with a change time other than "Immediate" sends one command (MX-43).
   */
  readonly pushNow: (patch: PartialNumericVitals) => void;
  /**
   * Shows values that were sent and accepted by other means until a newer snapshot confirms them
   * (or 3 s pass), without sending anything: "Send" of the drafts uses it so a channel does not
   * fall back to the old value before the patient has moved (MX-56).
   */
  readonly hold: (patch: PartialNumericVitals) => void;
  readonly cancel: () => void;
  /** Clears holds confirmed by a newer snapshot (CF-11). */
  readonly onSnapshotSeq: (seq: number) => void;
}

/** Dependencies for {@link createCoalescedVitals}. */
export interface CoalescedVitalsDeps {
  readonly clock: Clock;
  readonly getTargets: () => VitalTargets;
  readonly setTargets: (targets: VitalTargets) => void;
  readonly snapshotSeq: () => number;
  readonly send: (vitals: PartialNumericVitals) => Promise<boolean>;
  readonly onRefusal: () => void;
}

interface HoldState {
  holds: PendingMap<number>;
  timeout: TimerHandle | undefined;
  /** Monotonic send generation so an ack cannot confirm a newer hold (CF-11). */
  nextSendId: number;
}

/** Late-bound coalescer so refusal can cancel a pending flush. */
interface CoalescerSlot {
  current: Coalescer<PartialNumericVitals> | undefined;
}

function pickNumber(value: number | undefined): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function appendCoreTargets(holds: PendingMap<number>, base: VitalTargets): VitalTargets {
  const hr = pendingWanted(holds, "hr");
  const spo2 = pendingWanted(holds, "spo2");
  const systolic = pendingWanted(holds, "systolic");
  const diastolic = pendingWanted(holds, "diastolic");
  const mean = pendingWanted(holds, "mean");
  const etco2 = pendingWanted(holds, "etco2");
  return {
    ...base,
    ...(hr === undefined ? {} : { hr }),
    ...(spo2 === undefined ? {} : { spo2 }),
    ...(systolic === undefined ? {} : { systolic }),
    ...(diastolic === undefined ? {} : { diastolic }),
    ...(mean === undefined ? {} : { mean }),
    ...(etco2 === undefined ? {} : { etco2 }),
  };
}

function appendExtraTargets(holds: PendingMap<number>, base: VitalTargets): VitalTargets {
  const rr = pendingWanted(holds, "rr");
  const temperatureC = pendingWanted(holds, "temperatureC");
  const perfusionIndex = pendingWanted(holds, "perfusionIndex");
  const cohb = pendingWanted(holds, "cohb");
  const methb = pendingWanted(holds, "methb");
  return {
    ...base,
    ...(rr === undefined ? {} : { rr }),
    ...(temperatureC === undefined ? {} : { temperatureC }),
    ...(perfusionIndex === undefined ? {} : { perfusionIndex }),
    ...(cohb === undefined ? {} : { cohb }),
    ...(methb === undefined ? {} : { methb }),
  };
}

function targetsFromHolds(holds: PendingMap<number>): VitalTargets {
  return appendExtraTargets(holds, appendCoreTargets(holds, {}));
}

function applyOne(
  holds: PendingMap<number>,
  key: string,
  value: number | undefined,
): PendingMap<number> {
  return value === undefined ? holds : setPendingWanted(holds, key, value);
}

function applyPatch(holds: PendingMap<number>, patch: PartialNumericVitals): PendingMap<number> {
  let next = holds;
  next = applyOne(next, "hr", pickNumber(patch.hr));
  next = applyOne(next, "spo2", pickNumber(patch.spo2));
  next = applyOne(next, "systolic", pickNumber(patch.systolic));
  next = applyOne(next, "diastolic", pickNumber(patch.diastolic));
  next = applyOne(next, "mean", pickNumber(patch.mean));
  next = applyOne(next, "etco2", pickNumber(patch.etco2));
  next = applyOne(next, "rr", pickNumber(patch.rr));
  next = applyOne(next, "temperatureC", pickNumber(patch.temperatureC));
  next = applyOne(next, "perfusionIndex", pickNumber(patch.perfusionIndex));
  next = applyOne(next, "cohb", pickNumber(patch.cohb));
  next = applyOne(next, "methb", pickNumber(patch.methb));
  return next;
}

/** Keys and values carried by a payload (explicit reads, no dynamic indexing). */
function holdsOf(patch: PartialNumericVitals): readonly DroppedHold<number>[] {
  const candidates: readonly DroppedHold<number | undefined>[] = [
    { key: "hr", value: patch.hr },
    { key: "spo2", value: patch.spo2 },
    { key: "systolic", value: patch.systolic },
    { key: "diastolic", value: patch.diastolic },
    { key: "mean", value: patch.mean },
    { key: "etco2", value: patch.etco2 },
    { key: "rr", value: patch.rr },
    { key: "temperatureC", value: patch.temperatureC },
    { key: "perfusionIndex", value: patch.perfusionIndex },
    { key: "cohb", value: patch.cohb },
    { key: "methb", value: patch.methb },
  ];
  const holds: DroppedHold<number>[] = [];
  for (const { key, value } of candidates) {
    const picked = pickNumber(value);
    if (picked !== undefined) {
      holds.push({ key, value: picked });
    }
  }
  return holds;
}

function keysOf(patch: PartialNumericVitals): readonly string[] {
  return holdsOf(patch).map((hold) => hold.key);
}

function clearTimer(clock: Clock, state: HoldState): void {
  if (state.timeout !== undefined) {
    clock.clearTimeout(state.timeout);
    state.timeout = undefined;
  }
}

function publish(deps: CoalescedVitalsDeps, state: HoldState): void {
  deps.setTargets(targetsFromHolds(state.holds));
}

function scheduleClear(deps: CoalescedVitalsDeps, state: HoldState, sweep: () => void): void {
  clearTimer(deps.clock, state);
  const earliest = earliestConfirmedAtMs(state.holds);
  if (earliest === undefined) {
    return;
  }
  state.timeout = schedulePendingTimeout(deps.clock, earliest, () => {
    state.timeout = undefined;
    sweep();
  });
}

function bindQueue(
  deps: CoalescedVitalsDeps,
  state: HoldState,
  sweep: () => void,
  onRefuse: () => void,
): PendingSendQueue<PartialNumericVitals> {
  let lastAckSeq = 0;
  let lastAckMs = 0;
  return createPendingSendQueue(
    async (vitals) => {
      const sendId = state.nextSendId;
      state.nextSendId += 1;
      state.holds = assignPendingSend(state.holds, keysOf(vitals), sendId);
      const accepted = await deps.send(vitals);
      if (!accepted) {
        onRefuse();
        state.holds = dropUnacknowledgedHolds(state.holds);
        publish(deps, state);
        deps.onRefusal();
        return false;
      }
      lastAckSeq = deps.snapshotSeq();
      lastAckMs = deps.clock.now();
      state.holds = markPendingAcknowledged(state.holds, sendId, lastAckSeq, lastAckMs);
      publish(deps, state);
      scheduleClear(deps, state, sweep);
      return true;
    },
    {
      same: (left, right): boolean => JSON.stringify(left) === JSON.stringify(right),
      onDroppedAsEqual: (dropped): void => {
        // Redundant follow-up equals the accepted send — confirm the holds that still want its
        // values; a newer press keeps its own hold.
        state.holds = markPendingAcknowledgedForDropped(
          state.holds,
          holdsOf(dropped),
          lastAckSeq,
          lastAckMs,
        );
        publish(deps, state);
        scheduleClear(deps, state, sweep);
      },
    },
  );
}

/**
 * Shows each pressed target at once, keeps it until ack + newer snapshot (or
 * 3 s), and serialises sends after the in-flight acknowledgement (CF-11).
 *
 * @param deps - Clock, target accessors, send and refusal callbacks.
 */
export function createCoalescedVitals(deps: CoalescedVitalsDeps): CoalescedVitals {
  const state: HoldState = { holds: new Map(), timeout: undefined, nextSendId: 1 };
  const sweep = (): void => {
    state.holds = clearConfirmedHolds(state.holds, deps.snapshotSeq(), deps.clock.now());
    publish(deps, state);
    scheduleClear(deps, state, sweep);
  };
  const coalescerSlot: CoalescerSlot = { current: undefined };
  const queue = bindQueue(deps, state, sweep, () => {
    // Cancel a pending coalesce flush so a refused press is not resent.
    coalescerSlot.current?.cancel();
    queue.cancel();
  });
  const coalescer = createCoalescer<PartialNumericVitals>(
    deps.clock,
    VITAL_COALESCE_MS,
    (vitals) => {
      queue.enqueue(vitals);
    },
  );
  coalescerSlot.current = coalescer;
  return {
    targets: deps.getTargets,
    push: (patch: PartialNumericVitals): void => {
      state.holds = applyPatch(state.holds, patch);
      const next = targetsFromHolds(state.holds);
      deps.setTargets(next);
      coalescer.push(next);
    },
    pushNow: (patch: PartialNumericVitals): void => {
      state.holds = applyPatch(state.holds, patch);
      const next = targetsFromHolds(state.holds);
      deps.setTargets(next);
      coalescer.cancel();
      queue.enqueue(next);
    },
    hold: (patch: PartialNumericVitals): void => {
      const sendId = state.nextSendId;
      state.nextSendId += 1;
      state.holds = assignPendingSend(applyPatch(state.holds, patch), keysOf(patch), sendId);
      state.holds = markPendingAcknowledged(
        state.holds,
        sendId,
        deps.snapshotSeq(),
        deps.clock.now(),
      );
      publish(deps, state);
      scheduleClear(deps, state, sweep);
    },
    cancel: (): void => {
      coalescer.cancel();
      queue.cancel();
      clearTimer(deps.clock, state);
      state.holds = new Map();
      deps.setTargets({});
    },
    onSnapshotSeq: (): void => {
      sweep();
    },
  };
}

/**
 * Display number: held target when present, else the snapshot (CF-11).
 * Trend targets are step bases only — see {@link stepBaseVital}.
 */
export function displayVital(snapshot: number | null, target: number | undefined): number | null {
  return target ?? snapshot;
}

/**
 * Step base: held target, else the running trend's target, else snapshot (CF-11).
 *
 * @param snapshot - Current snapshot value.
 * @param target - Held local target when present.
 * @param trendTo - End value of a running trend for this key.
 */
export function stepBaseVital(
  snapshot: number | null,
  target: number | undefined,
  trendTo?: number,
): number | null {
  return target ?? trendTo ?? snapshot;
}

export { PENDING_CONFIRM_MS };
