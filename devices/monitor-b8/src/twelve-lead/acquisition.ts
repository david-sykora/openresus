import type { DeviceContext } from "@openresus/device-sdk";
import { TWELVE_LEAD_WINDOW_MS, TwelveLeadError } from "@openresus/device-sdk/twelve-lead";
import type {
  TwelveLeadPublication,
  TwelveLeadRecord,
  TwelveLeadSignal,
} from "@openresus/device-sdk/twelve-lead";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { MonitorB8DeviceCommand, MonitorB8SetupProfile } from "@openresus/protocol";

import { createLiveTwelveLeadPublication } from "./publication.js";

import type { DeviceHistory } from "./device-history.js";
import type { OpenTwelveLeadViewEffect, RecordTwelveLeadEffect } from "./twelve-lead-effects.js";
import type { HistorySource } from "./twelve-lead-sources.js";

/** What the 12-lead records of the runtime are made from. */
export interface TwelveLeadRecordsOptions {
  /** What the host gives the device that the records need: the instance id and the way to report actions. */
  readonly context: Pick<
    DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>,
    "deviceInstanceId" | "sendAction"
  >;
  /** The signal history the window is frozen from. */
  readonly history: DeviceHistory;
}

/** The part of the history a record holds and where it starts. */
export interface FrozenWindow {
  /** Session time at which the window starts, in whole milliseconds. */
  readonly windowStartMs: number;
  /** The signal frozen from the history for the window. */
  readonly signal: TwelveLeadSignal;
}

/** What the runtime connects to the effects of the machine. */
export interface TwelveLeadRecords {
  /** The records and the requests for the host. */
  readonly publication: TwelveLeadPublication;
  /** Carries out `recordTwelveLead`: keeps the record and reports `twelveLeadAcquired` once. */
  readonly record: (effect: RecordTwelveLeadEffect) => void;
  /** Carries out `openTwelveLeadView`: publishes the request for the host. */
  readonly open: (effect: OpenTwelveLeadViewEffect) => void;
}

/**
 * Freezes the window of a record from the signal history (B8-L12-015, B8-L12-016): the window
 * starts where the machine says, or at the start of the history when that began later (OQ-1494); it
 * is still 10 s long.
 *
 * @param history - The signal history of the device.
 * @param startMs - The start of the window by the machine, in session time.
 * @returns The window; `undefined` when the history covers nothing yet.
 */
export function freezeWindow(history: HistorySource, startMs: number): FrozenWindow | undefined {
  const coveredFromMs = history.coveredFromMs();
  const windowStartMs = Math.max(
    startMs,
    coveredFromMs === undefined ? 0 : Math.ceil(coveredFromMs),
  );
  try {
    return { windowStartMs, signal: history.history.freeze(windowStartMs) };
  } catch (error) {
    // A history that covers nothing yet cannot give a window: no record is made (OQ-1494).
    // Every other error is a defect and goes on.
    if (error instanceof TwelveLeadError && error.code === "WINDOW_NOT_COVERED") {
      return undefined;
    }
    throw error;
  }
}

/** The record of an analysis from the effect of the machine and the window frozen for it (TL-01). */
function recordOf(
  effect: RecordTwelveLeadEffect,
  window: FrozenWindow,
  options: TwelveLeadRecordsOptions,
): TwelveLeadRecord {
  return {
    id: effect.reportId,
    deviceInstanceId: options.context.deviceInstanceId,
    deviceId: "monitor-b8",
    windowStartMs: window.windowStartMs,
    windowMs: TWELVE_LEAD_WINDOW_MS,
    acquiredAtMs: effect.at,
    acquiredClockText: effect.clockText,
    ageYears: effect.ageYears,
    ageDefaulted: effect.ageDefaulted,
    sex: effect.sex,
    sexDefaulted: effect.sexDefaulted,
    signal: window.signal,
  };
}

/**
 * Connects the 12-lead view of the machine to the shared 12-lead view and to the server (B8-L12-016,
 * B8-L12-020, B8-L12-023, B8-L12-030, B8-L12-031, TL-02, TL-12): the record is made from the window
 * of the history and kept, and `twelveLeadAcquired` is reported exactly once; the machine asks for
 * the request after the record, so the record is published before the request that names it. An
 * analysis whose window the history does not cover leaves no record and no action (OQ-1494).
 *
 * @param options - The host's context and the signal history.
 * @returns The publication for the host and the two effects to carry out.
 */
export function createTwelveLeadRecords(options: TwelveLeadRecordsOptions): TwelveLeadRecords {
  const live = createLiveTwelveLeadPublication();
  return {
    publication: live.publication,
    record: (effect): void => {
      const window = freezeWindow(options.history, effect.windowStartMs);
      if (window === undefined) {
        return;
      }
      live.add(recordOf(effect, window, options));
      options.context.sendAction({
        type: "twelveLeadAcquired",
        reportId: effect.reportId,
        at: SessionTimeMsSchema.parse(effect.at),
        windowStartMs: SessionTimeMsSchema.parse(window.windowStartMs),
        ageYears: effect.ageYears,
        ageDefaulted: effect.ageDefaulted,
        sex: effect.sex,
        sexDefaulted: effect.sexDefaulted,
      });
    },
    open: (effect): void => {
      live.requestOpen(effect.reportId);
    },
  };
}
