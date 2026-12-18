import { createSignal } from "solid-js";

import type { DeviceContext } from "@openresus/device-sdk";
import { TWELVE_LEAD_WINDOW_MS, TwelveLeadError } from "@openresus/device-sdk/twelve-lead";
import type {
  TwelveLeadPublication,
  TwelveLeadRecord,
  TwelveLeadSignal,
} from "@openresus/device-sdk/twelve-lead";
import type { WallClock } from "@openresus/kernel";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { MonitorC3DeviceCommand, MonitorC3SetupProfile } from "@openresus/protocol";

import { timeOfDayText } from "../screen/text-format.js";
import { createLiveTwelveLeadPublication } from "./publication.js";

import type { RecordTwelveLeadEffect } from "../machine/index.js";
import type { MonitorC3Actor } from "../services.js";
import type { DeviceHistory } from "./device-history.js";
import type { Accessor } from "solid-js";

/** What the 12-lead records of the runtime are made from. */
export interface TwelveLeadAcquisitionOptions {
  /** The machine; its effects `ecg12WindowSaved`, `recordTwelveLead` and `openTwelveLeadView` end here. */
  readonly actor: MonitorC3Actor;
  /** What the host gives the device that the records need: the instance id and the way to report actions. */
  readonly context: Pick<
    DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
    "deviceInstanceId" | "sendAction"
  >;
  /** The signal history the window is frozen from. */
  readonly history: DeviceHistory;
  /** The wall clock of the host: the time of day of a record (C3-PWR-072). */
  readonly wallClock: WallClock;
}

/** The part of the history a record holds and where it starts. */
export interface FrozenWindow {
  /** Session time at which the window starts, in whole milliseconds. */
  readonly windowStartMs: number;
  /** The signal frozen from the history for the window. */
  readonly signal: TwelveLeadSignal;
}

/** What the runtime reads of the 12-lead records and the saved window. */
export interface TwelveLeadAcquisition {
  /** The records and the requests for the host. */
  readonly publication: TwelveLeadPublication;
  /** The window `Start` saved, from `Start` until `Cont.` or the close of the 12-lead ECG; `undefined` otherwise (DG09). */
  readonly window: Accessor<FrozenWindow | undefined>;
}

/**
 * Freezes the window `Start` saved from the signal history (C3-L12-026, OQ-845): the window starts
 * where the machine says, or at the start of the history when that began later (the first patient
 * snapshot came less than 10 s before the press); it is still 10 s long and the part after the
 * press is drawn with the inputs in force at the press.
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
    return { windowStartMs, signal: history.history.freeze(windowStartMs) };
  } catch (error) {
    // A history that covers nothing yet cannot give a window: the 12-lead ECG makes no record (OQ-845).
    // Every other error is a defect and goes on.
    if (error instanceof TwelveLeadError && error.code === "WINDOW_NOT_COVERED") {
      return undefined;
    }
    throw error;
  }
}

/** The states of the 12-lead ECG in which the saved window is needed (DG09 to DG21, DG28 to DG32: the destination dialog draws the frozen grid). */
const KEEPS_WINDOW: ReadonlySet<string> = new Set([
  "patientData.select",
  "patientData.edit",
  "analysing",
  "measured",
  "destination.select",
]);

/** The record of a 12-lead ECG from the effect of the machine and the window saved for it (TL-01, C3-L12-032). */
function recordOf(
  effect: RecordTwelveLeadEffect,
  window: FrozenWindow,
  options: TwelveLeadAcquisitionOptions,
): TwelveLeadRecord {
  return {
    id: effect.reportId,
    deviceInstanceId: options.context.deviceInstanceId,
    deviceId: "monitor-c3",
    windowStartMs: window.windowStartMs,
    windowMs: TWELVE_LEAD_WINDOW_MS,
    acquiredAtMs: effect.at,
    acquiredClockText: timeOfDayText(options.wallClock.nowEpochMs()),
    ageYears: effect.ageYears,
    ageDefaulted: effect.ageDefaulted,
    sex: effect.sex,
    sexDefaulted: effect.sexDefaulted,
    signal: window.signal,
  };
}

/**
 * Connects the 12-lead ECG of the machine to the shared 12-lead view and to the server (C3-L12-032,
 * C3-L12-040, C3-L12-043, TL-02, TL-12): `Start` freezes the window at once into a pending window,
 * because the dialog has no timeout and the history keeps 60 s only; the pending window goes when
 * the 12-lead ECG returns to the preview or closes, and with a switch-off. When the analysis ends the
 * record is made from it, kept, and `twelveLeadAcquired` is reported exactly once; `Print` publishes
 * the request for the host. A 12-lead ECG whose window the history does not cover leaves no record, no
 * action and no request (OQ-845).
 *
 * @param options - The machine, the host's context and the signal history.
 * @returns The publication for the host and the pending window.
 */
export function startTwelveLeadRecords(
  options: TwelveLeadAcquisitionOptions,
): TwelveLeadAcquisition {
  const live = createLiveTwelveLeadPublication();
  const [pending, setPending] = createSignal<FrozenWindow | undefined>(undefined);
  options.actor.on("ecg12WindowSaved", (effect) => {
    setPending(freezeWindow(options.history, effect.windowStartMs));
  });
  options.actor.on("recordTwelveLead", (effect) => {
    const window = pending();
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
  });
  options.actor.on("openTwelveLeadView", (effect) => {
    live.requestOpen(effect.reportId);
  });
  options.actor.subscribe((snapshot) => {
    if (!KEEPS_WINDOW.has(snapshot.context.ecg12.phase)) {
      setPending(undefined);
    }
  });
  return { publication: live.publication, window: pending };
}
