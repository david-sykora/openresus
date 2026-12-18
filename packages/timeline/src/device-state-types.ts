import type { DeviceId, DeviceInstanceId, PacerPauseKind, SyncMode } from "@openresus/protocol";

import type { TimelineSource } from "./timeline-types.js";

/** Pacing mode of the device: `demand` inhibits pulses on sensed beats, `nonDemand` paces at the set rate. */
export type PacingMode = "demand" | "nonDemand";

/** Why a pacing row exists (L15-PAC-025): the five events of the pacer. */
export type PacingRowKind = "started" | "changed" | "paused" | "stopped" | "set";

/**
 * A pacing event derived from the `pacingChanged` entries of one device (DS-03). The values are
 * those of the entry that caused the row (for `set`, of the change it follows).
 */
export interface PacingRow {
  /** Which pacing event this is. */
  readonly kind: PacingRowKind;
  /** The device whose pacer it is, `null` when the entries name none. */
  readonly deviceInstanceId: DeviceInstanceId | null;
  /** Effective session time of the row; for `set` the time of the change plus 10 000 ms. */
  readonly timeMs: number;
  /** `seq` of the `pacingChanged` entry the row comes from (for `set`, of the change it follows). */
  readonly sourceSeq: number;
  /** Set pacing rate in pulses per minute. */
  readonly rateBpm: number;
  /** Set pacing current in milliamperes. */
  readonly currentMa: number;
  /** Pacing mode. */
  readonly mode: PacingMode;
  /** `true` while OVERDRIVE is selected (MonitorC3); absent otherwise, also for a MonitorL15. */
  readonly overdrive?: true;
  /** `stopped` while the pause delivers no pulse (MonitorC3); absent for a pause at a quarter of the rate and while not paused. */
  readonly pauseKind?: Extract<PacerPauseKind, "stopped">;
}

/** Options of `pacingRows`. */
export interface PacingRowsOptions {
  /**
   * The session time up to which the record is read (the current session time, or the end of the
   * run). A `set` row after the last change of a device is only given when this time is at least
   * 10 000 ms after that change; without it there is none.
   */
  readonly untilMs?: number;
}

/** The kind of a derived pacing row; it is also the name of its label. */
export type PacingEventKind =
  "pacingStarted" | "pacingSet" | "pacingChanged" | "pacingPaused" | "pacingStopped";

/** The kind of a device-state row: the entry type, or the pacing event for the derived rows. */
export type DeviceStateRowKind =
  | "syncChanged"
  | "analysisStarted"
  | "nibpMeasured"
  | "nibpFailed"
  | "pacingCaptureChanged"
  | PacingEventKind;

/** The names in the `controlPanel.debriefing.entry` group of the catalogue that device-state rows use. */
export type DeviceStateLabelName =
  | "syncOn"
  | "syncOff"
  | "analysisStarted"
  | "nibpMeasured"
  | "nibpFailed"
  | "nibpFailureWeakPulse"
  | "nibpFailureMotion"
  | "nibpFailureTimeOut"
  | "nibpFailureOverpressure"
  | "nibpFailureAirLeak"
  | "pacingCaptureMechanical"
  | "pacingCaptureElectrical"
  | "pacingCaptureLost"
  | PacingEventKind
  | "pacingModeDemand"
  | "pacingModeNonDemand";

/** A key of the i18n catalogue (`controlPanel.debriefing.entry.<name>`). */
export type DeviceStateLabelKey = `controlPanel.debriefing.entry.${DeviceStateLabelName}`;

/** Values for the placeholders of a label; numbers and texts as `t(key, params)` takes them. */
export type DeviceStateParams = Readonly<Record<string, number | string>>;

/**
 * What the timeline knows about the devices that is not in the log (CP-09): the model of each
 * device instance. The log names the instance only.
 */
export interface DeviceStateContext {
  /** The model of each device instance; a row of an instance that is not in the map has no `deviceId`. */
  readonly deviceModels?: ReadonlyMap<DeviceInstanceId, DeviceId>;
}

/**
 * One row of the run record about the state of a device (DS-01..DS-03): what the trainee did with
 * Sync, the pacer, the analysis or NIBP. It is a description, not a text: the caller translates
 * `labelKey` with `params`, after translating each key of `paramLabelKeys` into the parameter of
 * the same name.
 */
export interface DeviceStateRow {
  /** Which row this is. */
  readonly kind: DeviceStateRowKind;
  /** Key of the label in the catalogue. */
  readonly labelKey: DeviceStateLabelKey;
  /** Values for the placeholders of the label. */
  readonly params: DeviceStateParams;
  /** Parameters whose value is itself a catalogue key to translate first (NIBP failure kind, pacing mode). */
  readonly paramLabelKeys: Readonly<Record<string, DeviceStateLabelKey>>;
  /** The source tag of the timeline item (`device`, or `server` for capture); derived pacing rows are `device`. */
  readonly source: TimelineSource;
  /** `patient` when the row shows something the patient did (capture); the caller shows that name instead of the source. */
  readonly sourceLabel: "patient" | null;
  /** The device instance the row is about, `null` when none is named. */
  readonly deviceInstanceId: DeviceInstanceId | null;
  /** Effective session time of the row. */
  readonly timeMs: number;
  /** `seq` of the entry the row comes from. */
  readonly seq: number;
  /**
   * The model of the reporting device (CP-09), when the caller gave the models of the instances
   * (`DeviceStateContext`). Two models can appear in one run, so the formatter needs it.
   */
  readonly deviceId?: DeviceId;
  /** How the Sync was switched on, when the entry states it (MonitorC3: `sync` or `autoSync`); absent for a MonitorL15 and for `syncOff`. */
  readonly syncMode?: SyncMode;
  /** `true` on a pacing row while OVERDRIVE is selected (MonitorC3). */
  readonly overdrive?: true;
  /** `stopped` on a pacing row while the pause delivers no pulse (MonitorC3). */
  readonly pauseKind?: Extract<PacerPauseKind, "stopped">;
}
