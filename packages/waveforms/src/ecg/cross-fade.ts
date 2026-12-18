import { isContinuous } from "./rhythm-model.js";

import type { RhythmModel } from "./rhythm-model.js";

/** Longest cross-fade in milliseconds. */
export const MAX_FADE_MS = 500;

/**
 * Longest wait for the next beat boundary of the old rhythm in milliseconds.
 * An old rhythm without a beat in this time (a very slow rhythm) is left at
 * once after it.
 */
export const MAX_BOUNDARY_WAIT_MS = 1500;

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/** When and how long the signal of the old rhythm changes into that of the new rhythm. */
export interface CrossFade {
  /** Session time at which the fade starts: the next beat boundary of the old rhythm, in milliseconds. */
  readonly boundaryMs: number;
  /** Duration of the fade in milliseconds. */
  readonly durationMs: number;
}

/**
 * Plans the cross-fade of a rhythm change. The old rhythm continues until its
 * next beat boundary after the change (the onset of its next QRS; at once when
 * it has no beats); from there the signal changes smoothly into the new rhythm
 * over one beat of the new rhythm or {@link MAX_FADE_MS}, whichever is shorter.
 *
 * @param previous - The old rhythm.
 * @param current - The new rhythm; it starts at the time of the change.
 * @returns The fade.
 */
export function planCrossFade(previous: RhythmModel, current: RhythmModel): CrossFade {
  const changeMs = current.rhythm.startedAtMs;
  return {
    boundaryMs: nextBoundaryMs(previous, changeMs),
    durationMs: fadeDurationMs(current),
  };
}

function nextBoundaryMs(previous: RhythmModel, changeMs: number): number {
  if (isContinuous(previous.generator)) {
    return changeMs;
  }
  const next = previous.schedule
    .beatsBetween(changeMs, changeMs + MAX_BOUNDARY_WAIT_MS)
    .find((event) => event.qrsMs > 0);
  return next?.at ?? changeMs + MAX_BOUNDARY_WAIT_MS;
}

function fadeDurationMs(current: RhythmModel): number {
  if (isContinuous(current.generator)) {
    return MAX_FADE_MS;
  }
  const rate = current.rhythm.rateBpm;
  return rate !== null && rate > 0 ? Math.min(MAX_FADE_MS, MS_PER_MINUTE / rate) : MAX_FADE_MS;
}

/**
 * Weight of the new rhythm at a time: 0 before the fade, 1 after it, a smooth
 * step in between.
 *
 * @param fade - The fade.
 * @param timeMs - Session time in milliseconds.
 * @returns The weight between 0 and 1.
 */
export function fadeWeight(fade: CrossFade, timeMs: number): number {
  const share = Math.min(1, Math.max(0, (timeMs - fade.boundaryMs) / fade.durationMs));
  return share * share * (3 - 2 * share);
}
