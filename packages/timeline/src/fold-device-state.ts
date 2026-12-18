import type { DeviceInstanceId, EventLogEntry, NibpFailureKind } from "@openresus/protocol";

import type {
  DeviceStateContext,
  DeviceStateLabelKey,
  DeviceStateLabelName,
  DeviceStateRow,
  PacingEventKind,
  PacingMode,
  PacingRow,
  PacingRowKind,
} from "./device-state-types.js";
import type { TimelineItem } from "./timeline-types.js";

/** The catalogue key of a label name. */
function labelKeyOf(name: DeviceStateLabelName): DeviceStateLabelKey {
  return `controlPanel.debriefing.entry.${name}`;
}

const NIBP_FAILURE_LABELS: Readonly<Record<NibpFailureKind, DeviceStateLabelName>> = {
  weakPulse: "nibpFailureWeakPulse",
  motion: "nibpFailureMotion",
  timeOut: "nibpFailureTimeOut",
  overpressure: "nibpFailureOverpressure",
  airLeak: "nibpFailureAirLeak",
};

const PACING_MODE_LABELS: Readonly<Record<PacingMode, DeviceStateLabelName>> = {
  demand: "pacingModeDemand",
  nonDemand: "pacingModeNonDemand",
};

/** The kind, and so the label name, of each derived pacing row. */
const PACING_ROW_KINDS: Readonly<Record<PacingRowKind, PacingEventKind>> = {
  started: "pacingStarted",
  set: "pacingSet",
  changed: "pacingChanged",
  paused: "pacingPaused",
  stopped: "pacingStopped",
};

function itemDeviceId(item: TimelineItem): DeviceInstanceId | null {
  return item.source.kind === "device" ? item.source.deviceInstanceId : null;
}

/** A row of an item with the source and time of the item. */
function rowOfItem(
  item: TimelineItem,
  kind: DeviceStateRow["kind"],
  name: DeviceStateLabelName,
  params: DeviceStateRow["params"] = {},
  paramLabelKeys: DeviceStateRow["paramLabelKeys"] = {},
): DeviceStateRow {
  return {
    kind,
    labelKey: labelKeyOf(name),
    params,
    paramLabelKeys,
    source: item.source,
    sourceLabel: null,
    deviceInstanceId: itemDeviceId(item),
    timeMs: item.timeMs,
    seq: item.seq,
  };
}

function captureLabelName(captured: boolean, mechanical: boolean): DeviceStateLabelName {
  if (!captured) {
    return "pacingCaptureLost";
  }
  return mechanical ? "pacingCaptureMechanical" : "pacingCaptureElectrical";
}

/** The row of a `nibpFailed` or `pacingCaptureChanged` entry, else `null`. */
function rowOfNibpFailureOrCapture(
  item: TimelineItem,
  entry: EventLogEntry,
): DeviceStateRow | null {
  if (entry.type === "nibpFailed") {
    return rowOfItem(
      item,
      "nibpFailed",
      "nibpFailed",
      {},
      { kind: labelKeyOf(NIBP_FAILURE_LABELS[entry.payload.kind]) },
    );
  }
  if (entry.type === "pacingCaptureChanged") {
    const { captured, mechanical, deviceInstanceId } = entry.payload;
    return {
      ...rowOfItem(item, "pacingCaptureChanged", captureLabelName(captured, mechanical)),
      sourceLabel: "patient",
      deviceInstanceId,
    };
  }
  return null;
}

/** The row of an entry of one of the types that have one, else `null`. */
function rowOfEntry(item: TimelineItem, entry: EventLogEntry): DeviceStateRow | null {
  if (entry.type === "syncChanged") {
    const { on, mode } = entry.payload;
    const row = rowOfItem(item, "syncChanged", on ? "syncOn" : "syncOff");
    return on && mode !== undefined ? { ...row, syncMode: mode } : row;
  }
  if (entry.type === "analysisStarted") {
    return rowOfItem(item, "analysisStarted", "analysisStarted");
  }
  if (entry.type === "nibpMeasured") {
    const { systolic, diastolic, mean } = entry.payload;
    return rowOfItem(item, "nibpMeasured", "nibpMeasured", { systolic, diastolic, mean });
  }
  return rowOfNibpFailureOrCapture(item, entry);
}

/** The row of a derived pacing event. */
function rowOfPacing(row: PacingRow): DeviceStateRow {
  const kind = PACING_ROW_KINDS[row.kind];
  const stopped = row.kind === "stopped";
  return {
    kind,
    labelKey: labelKeyOf(kind),
    params: stopped ? {} : { rate: row.rateBpm, current: row.currentMa },
    paramLabelKeys: stopped ? {} : { mode: labelKeyOf(PACING_MODE_LABELS[row.mode]) },
    source: { kind: "device", deviceInstanceId: row.deviceInstanceId },
    sourceLabel: null,
    deviceInstanceId: row.deviceInstanceId,
    timeMs: row.timeMs,
    seq: row.sourceSeq,
    ...(row.overdrive === undefined ? {} : { overdrive: row.overdrive }),
    ...(row.pauseKind === undefined ? {} : { pauseKind: row.pauseKind }),
  };
}

/** The row with the model of the reporting device, when the context knows it. */
function withModel(row: DeviceStateRow, context: DeviceStateContext): DeviceStateRow {
  const deviceId =
    row.deviceInstanceId === null ? undefined : context.deviceModels?.get(row.deviceInstanceId);
  return deviceId === undefined ? row : { ...row, deviceId };
}

/**
 * The run-record row of a device state change (DS-01..DS-03), or `null` for an item that has none.
 * A pure function of its arguments; `foldTimeline` is not changed by it.
 *
 * - `syncChanged`, `analysisStarted`, `nibpMeasured` and `nibpFailed` items give a row with the
 *   source of the item (the device).
 * - A `pacingCaptureChanged` item gives a row that keeps the source `server`, names the device in
 *   `deviceInstanceId` and has `sourceLabel` `patient`.
 * - A `PacingRow` from `pacingRows` gives the row of that pacing event. A `pacingChanged` item
 *   itself gives `null`: its rows are derived by `pacingRows`.
 * - Every other item, `eventMarked` included, gives `null`. No row is a drug or matches a
 *   catalogue matcher: they are not `recordEvent` items.
 * - The fields a MonitorC3 adds (CP-09) are on the row only when the entry carries them: the sync
 *   mode of a `syncChanged` that switches Sync on (`syncMode`), `overdrive` and the stopped
 *   `pauseKind` of a pacing row. A row of a MonitorL15 entry has none of them.
 * - With `context.deviceModels` the row names the model of the reporting device (`deviceId`) when
 *   the instance is in the map, so two models in one run can be told apart.
 *
 * @param subject - An item of the timeline, or a row of `pacingRows`.
 * @param context - What the caller knows about the devices; nothing by default.
 * @returns The row, or `null`.
 */
export function deviceStateRow(
  subject: TimelineItem | PacingRow,
  context: DeviceStateContext = {},
): DeviceStateRow | null {
  const row = "entry" in subject ? rowOfEntry(subject, subject.entry) : rowOfPacing(subject);
  return row === null ? null : withModel(row, context);
}
