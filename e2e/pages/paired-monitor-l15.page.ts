import { MonitorL15Page } from "./monitor-l15.page.js";

import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/**
 * The longest slice the session clock and the page clock are moved by together. The tablet measures
 * its offset to session time every minute of page time. When the page clock leads the session clock
 * at that moment, the new offset is lower than the old one and the session time of the tablet
 * (it never decreases, `createSessionClock`) stands still until the page clock has caught up: two
 * actions of the same type then get the same time and the server keeps only the first. Moving both
 * clocks slice by slice keeps the lead of the page clock below one slice (OQ-359).
 */
const SLICE_MS = 1_000;

/**
 * A MonitorL15 page whose clock moves the session clock of the server by the same time (TE-03,
 * TE-12). Every step of a journey that moves the page clock (`advance`, the waits inside `boot` and
 * `hold`, the helpers that poll) is therefore also a step of session time, and session time is a
 * function of the steps of the test and nothing else.
 */
export class PairedMonitorL15Page extends MonitorL15Page {
  private readonly serverControl: ServerControl;

  public constructor(page: Page, serverControl: ServerControl) {
    super(page);
    this.serverControl = serverControl;
  }

  /** Moves the session clock and the page clock forward by `ms`, slice by slice, and runs everything that is due. */
  public override async advance(ms: number): Promise<void> {
    for (let done = 0; done < ms; done += SLICE_MS) {
      const slice = Math.min(SLICE_MS, ms - done);
      await this.serverControl.advanceClock(slice);
      await super.advance(slice);
    }
  }

  /** Moves the session clock by `ms` and jumps the page clock by the same time in one step (see {@link MonitorL15Page.jump}). */
  public override async jump(ms: number): Promise<void> {
    await this.serverControl.advanceClock(ms);
    await super.jump(ms);
  }
}
