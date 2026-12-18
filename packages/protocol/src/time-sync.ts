import { z } from "zod";

import { SessionTimeMsSchema } from "./identifiers.js";

import type { SessionTimeMs } from "./identifiers.js";

/**
 * Payload of the `time:sync` event: the client's own clock reading, in
 * milliseconds, taken when the request was sent. The value is opaque to the
 * server and echoed back unchanged.
 */
export const TimeSyncRequestSchema = z.strictObject({
  clientSentAt: z.number(),
});

/** Request of a time synchronisation ping. */
export type TimeSyncRequest = z.infer<typeof TimeSyncRequestSchema>;

/**
 * Success payload of the `time:sync` acknowledgement: the echoed
 * `clientSentAt` and the server's session time when it answered.
 */
export const TimeSyncAckSchema = z.strictObject({
  clientSentAt: z.number(),
  sessionTimeMs: SessionTimeMsSchema,
});

/** Acknowledgement payload of a time synchronisation ping. */
export type TimeSyncAck = z.infer<typeof TimeSyncAckSchema>;

/** One completed `time:sync` round trip, as measured by the client. */
export interface ClockSyncSample {
  /** Client clock (ms) when the request was sent; equals the echoed `clientSentAt`. */
  readonly clientSentAt: number;
  /** Client clock (ms), same clock as `clientSentAt`, when the acknowledgement arrived. */
  readonly clientReceivedAt: number;
  /** Session time the server reported in the acknowledgement. */
  readonly sessionTimeMs: SessionTimeMs;
}

/** Offset of one sample: the server stamp is assumed to be taken halfway through the round trip. */
function offsetOf(sample: ClockSyncSample): number {
  const roundTripMidpoint = (sample.clientSentAt + sample.clientReceivedAt) / 2;
  return sample.sessionTimeMs - roundTripMidpoint;
}

/**
 * Estimates how far the client clock is behind the session clock.
 *
 * Each sample yields a round-trip-corrected offset
 * `sessionTimeMs - (clientSentAt + clientReceivedAt) / 2`. The estimate is the
 * median of these offsets (the mean of the two middle values for an even
 * number of samples), which ignores outliers caused by a slow round trip.
 * Session time is then `clientClock + offset`.
 *
 * The function does not validate samples; round trips are measured on one
 * client clock, so `clientReceivedAt` is expected to be at least `clientSentAt`.
 *
 * @param samples - Completed round trips, in any order.
 * @returns The offset in milliseconds (not rounded), or `undefined` when there are no samples.
 */
export function estimateClockOffset(samples: readonly ClockSyncSample[]): number | undefined {
  if (samples.length === 0) {
    return undefined;
  }
  const sorted = samples.map(offsetOf).sort((first, second) => first - second);
  const middleValues = sorted.slice(
    Math.floor((sorted.length - 1) / 2),
    Math.floor(sorted.length / 2) + 1,
  );
  return middleValues.reduce((sum, value) => sum + value, 0) / middleValues.length;
}
