import { createFakeClock } from "@openresus/device-sdk";
import type { Clock, FakeClock, ToneDefinition } from "@openresus/device-sdk";

import { createAlarmToneEngine } from "./alarm-tone-engine.js";
import { TONES } from "./tone-table.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { ToneId } from "./tone-table.js";

/** A request with no alarm at the factory settings; tests change the fields they need. */
export const QUIET: AlarmToneRequest = {
  audible: "none",
  special: false,
  paused: false,
  reminderTriggers: 0,
  volume: 2,
  reminderVolume: "med",
  intervals: { highS: 10, mediumS: 20, lowS: 20 },
};

/** The engine with a recorded list of what it plays and stops. */
export interface Rig {
  readonly calls: string[];
  readonly tones: ToneDefinition[];
  /** The time of the clock at each `play`, in order. */
  readonly times: number[];
  readonly apply: (request: AlarmToneRequest) => void;
  readonly reset: () => void;
  readonly clock: FakeClock;
}

/** How late (or early, negative) a timer with a delay fires, in ms. */
export type Skew = (delayMs: number) => number;

/** The handle of a timer of the clock. */
type Handle = ReturnType<Clock["setTimeout"]>;

/**
 * A clock whose timers fire `skewMs` after their delay (late) or before it (early, negative), as the
 * timers of a browser do, with the time in fractions of a millisecond. A timer never fires in the
 * same instant it was set.
 */
function skewedClock(clock: FakeClock, skew: Skew): Clock {
  return {
    now: (): number => clock.now(),
    setTimeout: (callback, delayMs): Handle =>
      clock.setTimeout(callback, Math.max(1, delayMs + skew(delayMs))),
    clearTimeout: (handle): void => {
      clock.clearTimeout(handle);
    },
    setInterval: (callback, periodMs): Handle => clock.setInterval(callback, periodMs),
    clearInterval: (handle): void => {
      clock.clearInterval(handle);
    },
  };
}

export function rig(skew: number | Skew = 0): Rig {
  const clock = createFakeClock();
  const calls: string[] = [];
  const tones: ToneDefinition[] = [];
  const times: number[] = [];
  const engine = createAlarmToneEngine({
    play: (id: ToneId, tone: ToneDefinition, gain: number): void => {
      calls.push(`play ${id} ${String(gain)}`);
      tones.push(tone);
      times.push(clock.now());
    },
    stop: (id: ToneId): void => {
      calls.push(`stop ${id}`);
    },
    reminder: TONES["tone-alarm-reminder"],
    clock: skewedClock(clock, typeof skew === "number" ? (): number => skew : skew),
  });
  return { calls, tones, times, apply: engine.apply, reset: engine.reset, clock };
}
