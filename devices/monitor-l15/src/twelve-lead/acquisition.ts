import type { DeviceContext } from "@openresus/device-sdk";
import { TWELVE_LEAD_WINDOW_MS, TwelveLeadError } from "@openresus/device-sdk/twelve-lead";
import type {
  TwelveLeadPublication,
  TwelveLeadRecord,
  TwelveLeadSignal,
} from "@openresus/device-sdk/twelve-lead";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { MonitorL15DeviceCommand } from "@openresus/protocol";

import { clockText } from "../screen/clock-text.js";
import { createLiveTwelveLeadPublication } from "./publication.js";

import type { monitorL15Machine, RecordTwelveLeadEffect } from "../machine/index.js";
import type { SetupProfile } from "../setup-profile.js";
import type { DeviceHistory } from "./device-history.js";
import type { Actor } from "xstate";

/** What the 12-lead records of the runtime are made from. */
export interface TwelveLeadAcquisitionOptions {
  /** The machine; its effects `recordTwelveLead` and `openTwelveLead` end here. */
  readonly actor: Actor<typeof monitorL15Machine>;
  /** What the host gives the device that the records need: the instance id and the way to report actions. */
  readonly context: Pick<
    DeviceContext<SetupProfile, MonitorL15DeviceCommand>,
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

/**
 * Freezes the window of a 12-lead from the signal history (L15-L12-015, OQ-369): the window starts
 * where the machine says, or at the start of the current history when that began later (a power on
 * that brought another mains frequency); it is still 10 s long.
 *
 * @param history - The signal history of the device.
 * @param startMs - The start of the window by the machine, in session time.
 * @returns The window; `undefined` when the history covers nothing yet.
 */
export function freezeWindow(history: DeviceHistory, startMs: number): FrozenWindow | undefined {
  const coveredFromMs = history.coveredFromMs();
  const windowStartMs = Math.max(
    startMs,
    coveredFromMs === undefined ? 0 : Math.ceil(coveredFromMs),
  );
  try {
    return { windowStartMs, signal: history.current().freeze(windowStartMs) };
  } catch (error) {
    // A history that covers nothing yet cannot give a window: the 12-lead makes no record (OQ-369).
    // Every other error is a defect and goes on.
    if (error instanceof TwelveLeadError && error.code === "WINDOW_NOT_COVERED") {
      return undefined;
    }
    throw error;
  }
}

/** The record of a 12-lead from the effect of the machine and the window frozen for it (TL-01, L15-L12-007). */
function recordOf(
  effect: RecordTwelveLeadEffect,
  window: FrozenWindow,
  options: TwelveLeadAcquisitionOptions,
): TwelveLeadRecord {
  const { setup, poweredOnAtMs } = options.actor.getSnapshot().context;
  return {
    id: effect.reportId,
    deviceInstanceId: options.context.deviceInstanceId,
    deviceId: "monitor-l15",
    windowStartMs: window.windowStartMs,
    windowMs: TWELVE_LEAD_WINDOW_MS,
    acquiredAtMs: effect.at,
    acquiredClockText: clockText(
      setup.general.clockMode,
      effect.wallEpochMs,
      effect.at,
      poweredOnAtMs,
    ),
    ageYears: effect.ageYears,
    ageDefaulted: effect.ageDefaulted,
    sex: effect.sex,
    sexDefaulted: effect.sexDefaulted,
    signal: window.signal,
  };
}

/**
 * Connects the 12-lead of the machine to the shared 12-lead view and to the server (L15-L12-007,
 * TL-02, TL-12): when the machine completes a 12-lead the window is frozen from the signal history,
 * the record is kept and `twelveLeadAcquired` is reported; when the machine asks for the view the
 * request is published for the host. A 12-lead whose window the history does not cover leaves no
 * record, no action and no request (OQ-369).
 *
 * @param options - The machine, the host's context and the signal history.
 * @returns What the device publishes for the host.
 */
export function startTwelveLeadRecords(
  options: TwelveLeadAcquisitionOptions,
): TwelveLeadPublication {
  const live = createLiveTwelveLeadPublication();
  options.actor.on("recordTwelveLead", (effect) => {
    const window = freezeWindow(options.history, effect.windowStartMs);
    if (window === undefined) {
      return;
    }
    live.add(recordOf(effect, window, options));
    options.context.sendAction({
      type: "twelveLeadAcquired",
      reportId: effect.reportId,
      at: effect.at,
      windowStartMs: SessionTimeMsSchema.parse(window.windowStartMs),
      ageYears: effect.ageYears,
      ageDefaulted: effect.ageDefaulted,
      sex: effect.sex,
      sexDefaulted: effect.sexDefaulted,
    });
  });
  options.actor.on("openTwelveLead", (effect) => {
    live.requestOpen(effect.reportId);
  });
  return live.publication;
}
