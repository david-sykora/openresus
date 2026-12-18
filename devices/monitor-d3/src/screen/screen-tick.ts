const MS_PER_SECOND = 1000;

/**
 * The next time at which the main screen changes by the clock alone: the next whole second of the
 * date and time (D3-SCR-023) or the next whole second since the switch-on turn (the runtime,
 * D3-SCR-051), whichever comes first. Both are read from the injected session clock; the date and
 * time run ahead of it by a constant offset.
 *
 * @param nowMs - The session clock.
 * @param missionStartedAt - The session time of the switch-on turn.
 * @param wallOffsetMs - How far the wall clock is ahead of the session clock.
 * @returns The session time of the next edge, after `nowMs`.
 */
export function nextScreenEdge(
  nowMs: number,
  missionStartedAt: number,
  wallOffsetMs: number,
): number {
  const nextClockSecond =
    (Math.floor((nowMs + wallOffsetMs) / MS_PER_SECOND) + 1) * MS_PER_SECOND - wallOffsetMs;
  const sinceSwitchOn = Math.max(0, nowMs - missionStartedAt);
  const nextRuntimeSecond =
    missionStartedAt + (Math.floor(sinceSwitchOn / MS_PER_SECOND) + 1) * MS_PER_SECOND;
  return Math.min(nextClockSecond, nextRuntimeSecond);
}
