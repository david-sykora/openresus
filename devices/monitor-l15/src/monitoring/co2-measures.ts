/**
 * The numbers of the CO2 area worked out from the detected breaths
 * (L15-CO2-002, L15-CO2-004).
 */

/** One detected breath. */
export interface Breath {
  /** Session time in milliseconds at which the waveform rose through the detection threshold. */
  readonly startedAtMs: number;
  /** Highest CO2 of the breath in mmHg. */
  readonly peakMmHg: number;
  /** Time in milliseconds at which the device detected the breath. */
  readonly detectedAtMs: number;
}

/** EtCO2 is the maximum of this window in milliseconds (L15-CO2-002). */
export const ETCO2_WINDOW_MS = 20_000;

/** RR is the average of this many breaths (L15-CO2-002). */
export const RR_BREATHS = 8;

/** The no-breath alarm message appears after this time without a breath in milliseconds (L15-CO2-004). */
export const APNEA_AFTER_MS = 30_000;

/** CO2 in mmHg above which a rise is a breath: the apnea rule's "EtCO2 below 8 mmHg" (OQ-258). */
export const BREATH_THRESHOLD_MMHG = 8;

const MS_PER_MINUTE = 60_000;

/**
 * Adds a breath and drops the ones that no value needs any more.
 *
 * @param breaths - The breaths so far, oldest first.
 * @param breath - The new breath.
 * @returns The breaths of the last 20 s and the last 8 breaths, whichever is more.
 */
export function addBreath(breaths: readonly Breath[], breath: Breath): readonly Breath[] {
  const all = [...breaths, breath];
  return all.filter(
    (entry, index) =>
      index >= all.length - RR_BREATHS ||
      breath.detectedAtMs - entry.detectedAtMs < ETCO2_WINDOW_MS,
  );
}

/**
 * EtCO2: the highest peak of the breaths of the last 20 s (L15-CO2-002).
 *
 * @param breaths - The breaths, oldest first.
 * @param nowMs - The time now.
 * @returns The value in mmHg; `undefined` when no breath is in the window.
 */
export function endTidal(breaths: readonly Breath[], nowMs: number): number | undefined {
  const peaks = breaths
    .filter((breath) => nowMs - breath.detectedAtMs < ETCO2_WINDOW_MS)
    .map((breath) => breath.peakMmHg);
  return peaks.length === 0 ? undefined : Math.max(...peaks);
}

/**
 * The breaths since the last pause of 20 s or more: a pause is no breathing interval (OQ-391).
 *
 * @param breaths - The breaths, oldest first.
 * @returns The breaths after the last pause, oldest first.
 */
function breathsSincePause(breaths: readonly Breath[]): readonly Breath[] {
  let first = breaths.length - 1;
  while (first > 0) {
    const earlier = breaths.at(first - 1);
    const later = breaths.at(first);
    if (
      earlier === undefined ||
      later === undefined ||
      later.startedAtMs - earlier.startedAtMs >= ETCO2_WINDOW_MS
    ) {
      break;
    }
    first -= 1;
  }
  return breaths.slice(Math.max(first, 0));
}

/**
 * RR: the average of the last 8 breaths, `0` after the first breath until two
 * breaths define a rate (L15-CO2-002). With no breath detected for 20 s the
 * value reads `0`, as the EtCO2 goes, and a pause of 20 s or more counts as no
 * interval, so the rate comes back from the new breaths only (OQ-391).
 *
 * @param breaths - The breaths, oldest first.
 * @param nowMs - The time now.
 * @returns Breaths per minute; `undefined` before the first breath.
 */
export function respiratoryRate(breaths: readonly Breath[], nowMs: number): number | undefined {
  const latest = breaths.at(-1);
  if (latest === undefined) {
    return undefined;
  }
  if (nowMs - latest.detectedAtMs >= ETCO2_WINDOW_MS) {
    return 0;
  }
  const last = breathsSincePause(breaths).slice(-RR_BREATHS);
  const first = last.at(0);
  const final = last.at(-1);
  if (first === undefined || final === undefined) {
    return undefined;
  }
  if (last.length < 2 || final.startedAtMs <= first.startedAtMs) {
    return 0;
  }
  const meanIntervalMs = (final.startedAtMs - first.startedAtMs) / (last.length - 1);
  return MS_PER_MINUTE / meanIntervalMs;
}
