/**
 * Injected source of real (wall clock) time, for values that must be real
 * dates, such as the timestamps of stored records.
 *
 * It is separate from {@link Clock}: a `Clock` is monotonic with an arbitrary
 * origin and drives timers, a `WallClock` follows the real calendar and can
 * jump (host suspend, NTP corrections). Domain code gets both by injection and
 * never reads `Date` itself (TS-40).
 */
export interface WallClock {
  /**
   * Current wall clock time in milliseconds since the Unix epoch
   * (1970-01-01T00:00:00.000Z), UTC.
   */
  nowEpochMs(): number;

  /**
   * Current wall clock time as an ISO 8601 string in UTC with millisecond
   * precision, for example `2026-10-11T16:14:00.000Z`. For dates between the
   * years 0000 and 9999 every value has the same shape, so values sort and
   * compare as plain strings.
   */
  nowIso(): string;
}
