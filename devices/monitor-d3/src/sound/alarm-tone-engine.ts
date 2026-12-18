import type { Clock, ToneDefinition } from "@openresus/device-sdk";

import { MAXIMUM_GAIN, gainOfVolume } from "./gain.js";
import { alarmTone } from "./tone-table.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { AlarmPriority, ToneId } from "./tone-table.js";

/** What the alarm tone engine needs from the sound engine. */
export interface AlarmToneDeps {
  /** Plays a tone at a gain. */
  readonly play: (id: ToneId, tone: ToneDefinition, gain: number) => void;
  /** Stops a tone. */
  readonly stop: (id: ToneId) => void;
  /** The tone `tone-alarm-reminder` of the table. */
  readonly reminder: ToneDefinition;
  /** The clock: a new volume or interval takes effect at the start of the next pass (D3-ALM-126, D3-ALM-151). */
  readonly clock: Clock;
}

/** The device part of the alarm tones (D3-SND-009 to D3-SND-013). */
export interface AlarmToneEngine {
  /** Brings the tones in line with the request of the alarm system. */
  readonly apply: (request: AlarmToneRequest) => void;
  /** Forgets everything the engine was doing, without stopping a tone (the caller stops them all). */
  readonly reset: () => void;
}

/** The id of the tone of a priority. */
function toneIdOf(priority: AlarmPriority): ToneId {
  switch (priority) {
    case "high":
      return "tone-alarm-high";
    case "medium":
      return "tone-alarm-medium";
    case "low":
      return "tone-alarm-low";
  }
}

/** The interval of a priority in the request, in seconds. */
function intervalOf(request: AlarmToneRequest, priority: AlarmPriority): number {
  switch (priority) {
    case "high":
      return request.intervals.highS;
    case "medium":
      return request.intervals.mediumS;
    case "low":
      return request.intervals.lowS;
  }
}

/**
 * The priority whose tone sounds (D3-SND-009, D3-SND-012): the highest audible one; a pause or
 * audio off silences it, except for a special alarm.
 *
 * @param request - The request.
 * @returns The priority, or `undefined` when no alarm tone sounds.
 */
export function soundingPriorityOf(request: AlarmToneRequest): AlarmPriority | undefined {
  if (request.audible === "none" || (request.paused && !request.special)) {
    return undefined;
  }
  return request.audible;
}

/** The length of one pass of a tone in milliseconds. */
function passMsOf(tone: ToneDefinition): number {
  return tone.segments.reduce((sum, segment) => sum + segment.durationMs, 0);
}

/** The tone that sounds: its priority, its gain and interval when it started, and the start of its current pass. */
interface Sounding {
  readonly priority: AlarmPriority;
  readonly gain: number;
  readonly intervalS: number;
  readonly passStartMs: number;
  readonly passMs: number;
}

/** The gain a request asks for a tone of the priority. */
function gainOf(request: AlarmToneRequest): number {
  return request.special ? MAXIMUM_GAIN : gainOfVolume(request.volume);
}

/** Whether the request asks for another gain or interval than the tone that sounds. */
function changed(sounding: Sounding, request: AlarmToneRequest): boolean {
  return (
    gainOf(request) !== sounding.gain ||
    intervalOf(request, sounding.priority) !== sounding.intervalS
  );
}

/** The start of the first pass after the start of the sounding tone that is not before `nowMs`. */
function nextPassStartMs(sounding: Sounding, nowMs: number): number {
  const passes = Math.max(1, Math.ceil((nowMs - sounding.passStartMs) / sounding.passMs));
  return sounding.passStartMs + passes * sounding.passMs;
}

/** Plays the tone of a priority from its beginning at the gain of the request; the pass starts at `passStartMs`. */
function playTone(
  deps: AlarmToneDeps,
  priority: AlarmPriority,
  request: AlarmToneRequest,
  passStartMs: number,
): Sounding {
  const intervalS = intervalOf(request, priority);
  const tone = alarmTone(priority, intervalS);
  const gain = gainOf(request);
  deps.play(toneIdOf(priority), tone, gain);
  return { priority, gain, intervalS, passStartMs, passMs: passMsOf(tone) };
}

/** What the pass restarter needs: to play a tone and the clock. */
interface Restarter {
  /** Starts the tone of a priority from its beginning at a gain; the pass starts at `passStartMs`. */
  readonly start: (priority: AlarmPriority, request: AlarmToneRequest, passStartMs: number) => void;
  /**
   * Carries out a change of gain or interval at the start of the next pass of the sounding tone: the
   * timer carries out the boundary it waits for once the clock has reached it, however late it
   * fires, and waits again when it fires early. The pass starts when the tone starts to play. The
   * boundary is kept while the same tone sounds and the request differs from it: a request that
   * arrives between the boundary and a late timer is carried out at once and does not move it, and
   * a request equal to the sounding tone withdraws the change.
   */
  readonly refresh: (request: AlarmToneRequest) => void;
  /** Cancels the pending change; nothing sounds afterwards. */
  readonly forget: () => void;
  /** The priority that sounds, or `undefined`. */
  readonly current: () => AlarmPriority | undefined;
  /** Stops the tone that sounds, if one does. */
  readonly stop: () => void;
}

/**
 * The state of the tone that sounds and the timer of its pending restart: a new volume or interval
 * changes the next pass, not the running one (D3-ALM-126, D3-ALM-151).
 */
function createRestarter(deps: AlarmToneDeps): Restarter {
  let sounding: Sounding | undefined;
  let timer: ReturnType<Clock["setTimeout"]> | undefined;
  let pendingMs: number | undefined;
  const cancelTimer = (): void => {
    if (timer !== undefined) {
      deps.clock.clearTimeout(timer);
      timer = undefined;
    }
  };
  const start = (priority: AlarmPriority, request: AlarmToneRequest, passStartMs: number): void => {
    pendingMs = undefined;
    sounding = playTone(deps, priority, request, passStartMs);
  };
  const carryOutAt = (
    priority: AlarmPriority,
    request: AlarmToneRequest,
    boundaryMs: number,
  ): void => {
    const nowMs = deps.clock.now();
    if (nowMs >= boundaryMs) {
      start(priority, request, nowMs);
      return;
    }
    timer = deps.clock.setTimeout(
      () => {
        timer = undefined;
        carryOutAt(priority, request, boundaryMs);
      },
      Math.ceil(boundaryMs - nowMs),
    );
  };
  const refresh = (request: AlarmToneRequest): void => {
    cancelTimer();
    if (
      sounding === undefined ||
      soundingPriorityOf(request) !== sounding.priority ||
      !changed(sounding, request)
    ) {
      pendingMs = undefined;
      return;
    }
    pendingMs ??= nextPassStartMs(sounding, deps.clock.now());
    carryOutAt(sounding.priority, request, pendingMs);
  };
  const forget = (): void => {
    cancelTimer();
    pendingMs = undefined;
    sounding = undefined;
  };
  const stop = (): void => {
    if (sounding !== undefined) {
      deps.stop(toneIdOf(sounding.priority));
    }
    forget();
  };
  return { start, refresh, forget, stop, current: () => sounding?.priority };
}

/**
 * Creates the engine of the alarm tones. At most one alarm tone sounds: the one of the highest
 * audible priority. A change of that priority stops the old tone and starts the new one at the start
 * of its pass; the same priority staying does not restart it; silence stops it at once (D3-SND-009,
 * D3-SND-010). The final silence of the pass follows the interval of the profile (D3-SND-011). A
 * special request plays at gain 1.0 whatever the volume and is not silenced by the pause flag
 * (D3-SND-012). Every reminder trigger plays one pass of the reminder tone (D3-SND-013). The volume
 * and the interval are read when a pass starts: a change while the tone sounds is carried out at the
 * start of its next pass, by the timer of the injected clock (D3-ALM-126, D3-ALM-151).
 *
 * @param deps - The way to play and stop a tone, and the clock.
 * @returns The engine.
 */
export function createAlarmToneEngine(deps: AlarmToneDeps): AlarmToneEngine {
  const tone = createRestarter(deps);
  let reminderTriggers = 0;
  return {
    apply(request: AlarmToneRequest): void {
      if (request.reminderTriggers > reminderTriggers) {
        deps.play("tone-alarm-reminder", deps.reminder, gainOfVolume(request.reminderVolume));
      }
      reminderTriggers = request.reminderTriggers;
      const wanted = soundingPriorityOf(request);
      if (wanted === tone.current()) {
        tone.refresh(request);
        return;
      }
      tone.stop();
      if (wanted !== undefined) {
        tone.start(wanted, request, deps.clock.now());
      }
    },
    reset(): void {
      tone.forget();
      reminderTriggers = 0;
    },
  };
}
