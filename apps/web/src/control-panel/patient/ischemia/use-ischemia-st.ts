import { createEffect, createSignal, onCleanup, untrack } from "solid-js";

import type { Clock, TimerHandle } from "@openresus/kernel";
import type { EcgPathology, EcgPathologyValue } from "@openresus/protocol";

import { PENDING_CONFIRM_MS } from "../../pending-value.js";
import { VITAL_COALESCE_MS, createCoalescer } from "../coalesce.js";
import { valueOfSt } from "./ischemia-model.js";

import type { Accessor } from "solid-js";

/** What the ST value control reads and calls (IC-03). */
export interface IschemiaStInput {
  /** The injected clock of the session. */
  readonly clock: Clock;
  /** The pathology of the snapshot. */
  readonly pathology: Accessor<EcgPathology | undefined>;
  /** Sends `setEcgPathology`; resolves to whether the session accepted it. */
  readonly send: (value: EcgPathologyValue) => Promise<boolean>;
}

/** The ST value the stepper shows and the way it changes (IC-03). */
export interface IschemiaSt {
  /** The pending target while one is held, else the value of the snapshot. */
  readonly shown: Accessor<number | undefined>;
  /** Shows `mm` at once and sends the last value after 300 ms without a further press. */
  readonly change: (mm: number) => void;
}

/** The 3 s timer that ends the hold after an acknowledgement. */
interface HoldTimer {
  /** Calls `onEnd` after `PENDING_CONFIRM_MS`; a timer that is running is replaced. */
  readonly start: (onEnd: () => void) => void;
  readonly stop: () => void;
}

function createHoldTimer(clock: Clock): HoldTimer {
  let timer: TimerHandle | undefined;
  const stop = (): void => {
    if (timer !== undefined) {
      clock.clearTimeout(timer);
      timer = undefined;
    }
  };
  return {
    start: (onEnd: () => void): void => {
      stop();
      timer = clock.setTimeout(onEnd, PENDING_CONFIRM_MS);
    },
    stop,
  };
}

/** What a flush does with its target. */
type FlushDecision = "release" | "wait" | "send";

/**
 * Decides what to do with the coalesced target: nothing to send and nothing held when it equals the
 * snapshot, nothing to send while it equals the last send that no snapshot has confirmed (wait for
 * the snapshot), otherwise send. A press back to the old value therefore goes out while the
 * snapshot of an earlier send is on its way.
 */
function decideFlush(
  current: EcgPathology | undefined,
  heldPreset: EcgPathology["preset"] | undefined,
  outstanding: number | undefined,
  target: number,
): FlushDecision {
  if (current === undefined || current.preset !== heldPreset) {
    return "release";
  }
  if (outstanding === undefined) {
    return current.stMm === target ? "release" : "send";
  }
  return outstanding === target ? "wait" : "send";
}

/** What the stepper holds between a press and the snapshot that carries its value. */
interface StHold {
  /** The pending target, shown instead of the snapshot value. */
  readonly pending: Accessor<number | undefined>;
  /** The preset the pending target belongs to. */
  heldPreset: EcgPathology["preset"] | undefined;
  /** The value of the last send that no snapshot has confirmed yet; what a flush compares with. */
  outstanding: number | undefined;
  /** Counts the presses: the answer to a send ends the hold only if no press came after it. */
  generation: number;
  /** Ends the hold. */
  readonly release: () => void;
  /** A press: shows `mm` for `preset`; a newer press replaces the hold of an earlier send. */
  readonly press: (mm: number, preset: EcgPathology["preset"] | undefined) => void;
  /** The session answered the send of `sentTarget`, which was sent at press `sentGeneration`. */
  readonly answered: (sentGeneration: number, sentTarget: number, accepted: boolean) => void;
  /** Starts the 3 s timer that ends the hold. */
  readonly expireLater: () => void;
}

function createStHold(clock: Clock): StHold {
  const [pending, setPending] = createSignal<number | undefined>();
  const timer = createHoldTimer(clock);
  const hold: StHold = {
    pending,
    heldPreset: undefined,
    outstanding: undefined,
    generation: 0,
    release: (): void => {
      timer.stop();
      hold.heldPreset = undefined;
      hold.outstanding = undefined;
      setPending(undefined);
    },
    press: (mm, preset): void => {
      hold.generation += 1;
      // A new press replaces the hold of an earlier send, so that send's timer must not end it.
      timer.stop();
      hold.heldPreset = preset;
      setPending(mm);
    },
    answered: (sentGeneration, sentTarget, accepted): void => {
      if (!accepted && hold.outstanding === sentTarget) {
        hold.outstanding = undefined;
      }
      // A newer press replaced the target this send carried; its own flush ends the hold.
      if (sentGeneration === hold.generation) {
        if (accepted) {
          hold.expireLater();
        } else {
          hold.release();
        }
      }
    },
    expireLater: (): void => {
      timer.start(hold.release);
    },
  };
  return hold;
}

/**
 * The ST value of the stepper: a press shows its target at once and the presses within 300 ms are
 * coalesced into one command with the last value (`createCoalescer`). The target is shown until
 * the snapshot carries it; a refused command, a changed preset or 3 s after the acknowledgement end
 * it.
 *
 * @param input - Clock, snapshot pathology and the send function.
 */
export function createIschemiaSt(input: IschemiaStInput): IschemiaSt {
  const hold = createStHold(input.clock);
  const coalescer = createCoalescer<number>(input.clock, VITAL_COALESCE_MS, (target) => {
    const current = untrack(input.pathology);
    const decision = decideFlush(current, hold.heldPreset, hold.outstanding, target);
    if (decision === "release" || current === undefined) {
      hold.release();
    } else if (decision === "wait") {
      hold.expireLater();
    } else {
      const sentGeneration = hold.generation;
      hold.outstanding = target;
      void input.send(valueOfSt(current, target)).then((accepted) => {
        hold.answered(sentGeneration, target, accepted);
      });
    }
  });
  // The snapshot confirms the target, or shows another preset than the one the target belongs to.
  createEffect(() => {
    const current = input.pathology();
    const target = untrack(hold.pending);
    if (current?.stMm === hold.outstanding) {
      hold.outstanding = undefined;
    }
    if (target !== undefined && (current?.stMm === target || current?.preset !== hold.heldPreset)) {
      coalescer.cancel();
      hold.release();
    }
  });
  onCleanup(() => {
    coalescer.cancel();
    hold.release();
  });
  return {
    shown: () => hold.pending() ?? input.pathology()?.stMm ?? undefined,
    change: (mm: number): void => {
      hold.press(mm, untrack(input.pathology)?.preset);
      coalescer.push(mm);
    },
  };
}
