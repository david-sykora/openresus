import type { TimerHandle } from "@openresus/kernel";

import { SYNC_INTERVAL_MS, measureClockOffset } from "./time-sync.js";

import type { RequestBase } from "./message-transport.js";

/** What {@link ClockSynchroniser} needs from the session client. */
export interface ClockSynchroniserOptions {
  /** How the client sends a request. */
  readonly base: () => RequestBase;
  /** Milliseconds to wait for one acknowledgement. */
  readonly ackTimeoutMs: number;
  /** Changes with every connection event; a measurement of an older epoch is abandoned. */
  readonly epoch: () => number;
  /** Whether the client is joined, so that the periodic measurement may run. */
  readonly isConnected: () => boolean;
  /** Receives the measured offset (session time minus local time) in milliseconds. */
  readonly onOffset: (offsetMs: number) => void;
}

/**
 * Measures the clock offset after a (re-)join and then once a minute. Only one
 * measurement per epoch runs at a time, and one whose epoch has passed is dropped.
 */
export class ClockSynchroniser {
  private syncingEpoch: number | undefined;
  private timer: TimerHandle | undefined;

  constructor(private readonly options: ClockSynchroniserOptions) {}

  /** Measures the offset for `epoch` and hands it on unless the connection changed meanwhile. */
  async synchronise(epoch: number): Promise<void> {
    if (this.syncingEpoch === epoch) {
      return;
    }
    this.syncingEpoch = epoch;
    try {
      const offset = await measureClockOffset({
        ...this.options.base(),
        ackTimeoutMs: this.options.ackTimeoutMs,
        shouldContinue: () => epoch === this.options.epoch(),
      });
      if (offset !== undefined && epoch === this.options.epoch()) {
        this.options.onOffset(offset);
      }
    } finally {
      if (this.syncingEpoch === epoch) {
        this.syncingEpoch = undefined;
      }
    }
  }

  /** Starts the periodic measurement; calling it again changes nothing. */
  startPeriodic(): void {
    this.timer ??= this.options.base().clock.setInterval(() => {
      if (this.options.isConnected()) {
        void this.synchronise(this.options.epoch());
      }
    }, SYNC_INTERVAL_MS);
  }

  /** Stops the periodic measurement. */
  stop(): void {
    if (this.timer !== undefined) {
      this.options.base().clock.clearInterval(this.timer);
      this.timer = undefined;
    }
  }
}
