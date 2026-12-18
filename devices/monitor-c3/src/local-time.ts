/** The time of day in the time zone of the host, the browser of the device page. */
export interface LocalTimeOfDay {
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
}

/**
 * Reads a wall clock time as the local time of day (C3-PWR-072): the time zone and its daylight
 * saving time are those of the host.
 *
 * @param epochMs - Wall clock time in milliseconds since the epoch.
 * @returns The hour 0 to 23, the minute and the second.
 */
export function localTimeOfDay(epochMs: number): LocalTimeOfDay {
  const date = new Date(epochMs);
  return { hours: date.getHours(), minutes: date.getMinutes(), seconds: date.getSeconds() };
}
