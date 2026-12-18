/**
 * The heart rate of the HR area (L15-SCR-039, L15-ECG-013): a weighted average
 * of the last 8 s of QRS complexes.
 */

/** Length of the averaging window in milliseconds (L15-SCR-039). */
export const HR_WINDOW_MS = 8000;

/** Time from the first beat of a valid ECG to the first HR value in milliseconds (OQ-177). */
export const HR_FIRST_DELAY_MS = 3000;

/** The HR is redrawn at least this often in milliseconds (L15-SCR-039). */
export const HR_UPDATE_MS = 2000;

const MS_PER_MINUTE = 60_000;

/**
 * Keeps the beats of the averaging window.
 *
 * @param beats - Times of QRS complexes in milliseconds, oldest first.
 * @param nowMs - The time now.
 * @returns The beats not older than 8 s.
 */
export function beatsInWindow(beats: readonly number[], nowMs: number): readonly number[] {
  return beats.filter((at) => nowMs - at < HR_WINDOW_MS);
}

/**
 * The weighted average rate of the last 8 s. Every interval between two
 * neighbouring beats gives a rate; its weight falls linearly from 1 for an
 * interval that ends now to 0 for one that ended 8 s ago (OQ-257).
 *
 * @param beats - Times of QRS complexes in milliseconds, oldest first.
 * @param nowMs - The time now.
 * @returns The rate in beats per minute; `undefined` when the window holds fewer than two beats.
 */
export function weightedRate(beats: readonly number[], nowMs: number): number | undefined {
  const window = beatsInWindow(beats, nowMs);
  let weighted = 0;
  let weights = 0;
  window.forEach((at, index) => {
    const previous = window.at(index - 1);
    if (index === 0 || previous === undefined || at <= previous) {
      return;
    }
    const weight = 1 - (nowMs - at) / HR_WINDOW_MS;
    weighted += weight * (MS_PER_MINUTE / (at - previous));
    weights += weight;
  });
  return weights > 0 ? weighted / weights : undefined;
}

/**
 * Whether the HR area dashes because of the pacer (L15-PAC-017, L15-SCR-032): while the pacer is on
 * with a current above 0, also when its pulses are inhibited. At 0 mA the HR stays numeric.
 *
 * @param pacerOn - The pacer is on.
 * @param currentMa - The set current in milliamperes.
 * @returns `true` when the HR shows dashes.
 */
export function pacingDashesHr(pacerOn: boolean, currentMa: number): boolean {
  return pacerOn && currentMa > 0;
}
