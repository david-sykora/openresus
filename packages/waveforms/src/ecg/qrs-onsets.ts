import { isContinuous } from "./rhythm-model.js";

import type { CrossFade } from "./cross-fade.js";
import type { OnsetsBetween } from "./pacing-window.js";
import type { RhythmModel } from "./rhythm-model.js";

/**
 * QRS onsets of a rhythm in a period; a continuous rhythm has none.
 *
 * @param model - The rhythm.
 * @param fromMs - Start of the period in milliseconds.
 * @param toMs - End of the period in milliseconds (exclusive).
 * @returns The onsets in ascending order.
 */
export function qrsOnsetsOf(model: RhythmModel, fromMs: number, toMs: number): readonly number[] {
  if (isContinuous(model.generator)) {
    return [];
  }
  return model.schedule
    .beatsBetween(fromMs, toMs)
    .filter((event) => event.qrsMs > 0)
    .map((event) => event.at);
}

/**
 * QRS onsets the pacing decisions are based on: those of the old rhythm up to
 * the start of a cross-fade and those of the new rhythm from then on.
 *
 * @param current - The current rhythm.
 * @param previous - The rhythm before the last change, while the change is fading.
 * @param fade - The fade of the change.
 * @returns A function giving the onsets of a period.
 */
export function onsetsBetweenOf(
  current: RhythmModel,
  previous: RhythmModel | undefined,
  fade: CrossFade | undefined,
): OnsetsBetween {
  if (previous === undefined || fade === undefined) {
    return (fromMs, toMs) => qrsOnsetsOf(current, fromMs, toMs);
  }
  return (fromMs, toMs) => [
    ...qrsOnsetsOf(previous, fromMs, Math.min(toMs, Math.max(fromMs, fade.boundaryMs))),
    ...qrsOnsetsOf(current, Math.max(fromMs, fade.boundaryMs), Math.max(toMs, fade.boundaryMs)),
  ];
}
