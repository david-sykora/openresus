import type { TimelineItem } from "@openresus/timeline";

import { deviceListNames } from "../shell/device-title.js";
import { formatter, nibpFailureText } from "./formatter-support.js";

import type {
  EntryFormatter,
  EntryOf,
  FormatContext,
  RowEntryType,
  Translate,
} from "./formatter-support.js";

/** The entry types that come from a device or from the server. */
type DeviceRowType = Extract<
  RowEntryType,
  | "sessionStarted"
  | "sessionEnded"
  | "defibrillate"
  | "pacingChanged"
  | "pacingCaptureChanged"
  | "syncChanged"
  | "analysisStarted"
  | "analysisDecided"
  | "nibpMeasured"
  | "nibpFailed"
  | "twelveLeadAcquired"
  | "reportTransmitted"
  | "eventMarked"
  | "cprMetronome"
  | "powerChanged"
>;

/**
 * The pattern of a running CPR metronome: the ratio, or "continuous" for continuous compressions,
 * and ", child" when the pattern is for a child (MonitorC3, C3-CPR-020). A MonitorL15 entry has
 * only the ratio.
 */
function metronomePattern(t: Translate, entry: EntryOf<"cprMetronome">): string {
  const { ratio, continuous, patient } = entry.payload;
  const pattern =
    continuous === true ? t("controlPanel.debriefing.entry.cprMetronomeContinuous") : (ratio ?? "");
  return patient === "child"
    ? `${pattern}, ${t("controlPanel.debriefing.entry.cprMetronomeChild")}`
    : pattern;
}

/** The words of a transmitted report entry: the device that sent it and the site it went to. */
interface ReportTransmittedParts {
  readonly device: string;
  readonly site: string;
}

/** The text of a transmitted report by its kind: the 12-lead and the Event Summary have their own, every other kind the general one. */
function reportTransmittedText(
  t: Translate,
  kind: EntryOf<"reportTransmitted">["payload"]["reportKind"],
  parts: ReportTransmittedParts,
): string {
  switch (kind) {
    case "twelveLead":
      return t("controlPanel.debriefing.entry.reportTransmittedTwelveLead", parts);
    case "eventSummary":
      return t("controlPanel.debriefing.entry.reportTransmittedEventSummary", parts);
    case "vitalSigns":
    case "snapshot":
    case "continuous":
      return t("controlPanel.debriefing.entry.reportTransmitted", parts);
  }
}

/**
 * The name of the device an entry came from, as the device list names it (label, else model, and
 * the instance suffix when two devices share the name; FX-06). When the entry names no device the
 * session knows (a removed device, a reload) the generic word "device" stands in, as in the
 * chronology.
 */
function deviceNameOf(context: FormatContext, item: TimelineItem): string {
  const { source } = item;
  const named =
    source.kind === "device" && source.deviceInstanceId !== null
      ? deviceListNames(context.devices, context.modelNameOf).get(source.deviceInstanceId)
      : undefined;
  return named ?? context.t("controlPanel.debriefing.chronology.source.device");
}

/** Formatters of the device actions and the lifecycle entries of the server (DB-04). */
export const DEVICE_FORMATTERS: Readonly<Record<DeviceRowType, EntryFormatter>> = {
  sessionStarted: formatter("sessionStarted", ({ t }) =>
    t("controlPanel.debriefing.entry.sessionStarted"),
  ),
  sessionEnded: formatter("sessionEnded", ({ t }) =>
    t("controlPanel.debriefing.entry.sessionEnded"),
  ),
  defibrillate: formatter("defibrillate", ({ t }, entry) =>
    entry.payload.synchronized
      ? t("controlPanel.debriefing.entry.defibrillateSynchronized", {
          number: entry.payload.shockNumber,
          energy: entry.payload.energyJ,
        })
      : t("controlPanel.debriefing.entry.defibrillate", {
          number: entry.payload.shockNumber,
          energy: entry.payload.energyJ,
        }),
  ),
  pacingChanged: formatter("pacingChanged", ({ t }, entry) =>
    entry.payload.on
      ? t("controlPanel.debriefing.entry.pacingOn", {
          rate: entry.payload.rateBpm,
          current: entry.payload.currentMa,
        })
      : t("controlPanel.debriefing.entry.pacingOff"),
  ),
  pacingCaptureChanged: formatter("pacingCaptureChanged", ({ t }, entry) => {
    const { captured, mechanical } = entry.payload;
    if (!captured) {
      return t("controlPanel.debriefing.entry.pacingCaptureLost");
    }
    return mechanical
      ? t("controlPanel.debriefing.entry.pacingCaptureMechanical")
      : t("controlPanel.debriefing.entry.pacingCaptureElectrical");
  }),
  syncChanged: formatter("syncChanged", ({ t }, entry) =>
    entry.payload.on
      ? t("controlPanel.debriefing.entry.syncOn")
      : t("controlPanel.debriefing.entry.syncOff"),
  ),
  analysisStarted: formatter("analysisStarted", ({ t }) =>
    t("controlPanel.debriefing.entry.analysisStarted"),
  ),
  analysisDecided: formatter("analysisDecided", ({ t }, entry) =>
    entry.payload.decision === "shock"
      ? t("controlPanel.debriefing.entry.analysisShock")
      : t("controlPanel.debriefing.entry.analysisNoShock"),
  ),
  nibpMeasured: formatter("nibpMeasured", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.nibpMeasured", {
      systolic: entry.payload.systolic,
      diastolic: entry.payload.diastolic,
      mean: entry.payload.mean,
    }),
  ),
  nibpFailed: formatter("nibpFailed", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.nibpFailed", { kind: nibpFailureText(t, entry.payload.kind) }),
  ),
  twelveLeadAcquired: formatter("twelveLeadAcquired", ({ t }) =>
    t("controlPanel.debriefing.entry.twelveLeadAcquired"),
  ),
  reportTransmitted: formatter("reportTransmitted", (context, entry, item) =>
    reportTransmittedText(context.t, entry.payload.reportKind, {
      device: deviceNameOf(context, item),
      site: entry.payload.site,
    }),
  ),
  eventMarked: formatter("eventMarked", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.eventMarked", { key: entry.payload.eventKey }),
  ),
  cprMetronome: formatter("cprMetronome", ({ t }, entry) =>
    entry.payload.on
      ? t("controlPanel.debriefing.entry.cprMetronomeOn", { ratio: metronomePattern(t, entry) })
      : t("controlPanel.debriefing.entry.cprMetronomeOff"),
  ),
  powerChanged: formatter("powerChanged", ({ t }, entry) =>
    entry.payload.on
      ? t("controlPanel.debriefing.entry.powerOn")
      : t("controlPanel.debriefing.entry.powerOff"),
  ),
};
