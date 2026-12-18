import type { DeviceStateLabelKey, DeviceStateParams, DeviceStateRow } from "@openresus/timeline";

import type { Translate } from "./formatter-support.js";

/** Writes one label from the values of its parameters. */
type LabelText = (t: Translate, params: DeviceStateParams) => string;

/** The values of a pacing label: the mode (already translated), the rate and the current. */
interface PacingValues {
  readonly mode: number | string;
  readonly rate: number | string;
  readonly current: number | string;
}

/** A parameter of a row; a row that lacks one gets an empty text, never a thrown error. */
function value(params: DeviceStateParams, name: string): number | string {
  return Object.entries(params).find(([key]) => key === name)?.[1] ?? "";
}

function pacingValues(params: DeviceStateParams): PacingValues {
  return {
    mode: value(params, "mode"),
    rate: value(params, "rate"),
    current: value(params, "current"),
  };
}

/** One writer for each label key a device-state row can have (DS-01..DS-03). */
const LABEL_TEXT_LIST: Readonly<Record<DeviceStateLabelKey, LabelText>> = {
  "controlPanel.debriefing.entry.syncOn": (t) => t("controlPanel.debriefing.entry.syncOn"),
  "controlPanel.debriefing.entry.syncOff": (t) => t("controlPanel.debriefing.entry.syncOff"),
  "controlPanel.debriefing.entry.analysisStarted": (t) =>
    t("controlPanel.debriefing.entry.analysisStarted"),
  "controlPanel.debriefing.entry.nibpMeasured": (t, params) =>
    t("controlPanel.debriefing.entry.nibpMeasured", {
      systolic: value(params, "systolic"),
      diastolic: value(params, "diastolic"),
      mean: value(params, "mean"),
    }),
  "controlPanel.debriefing.entry.nibpFailed": (t, params) =>
    t("controlPanel.debriefing.entry.nibpFailed", { kind: value(params, "kind") }),
  "controlPanel.debriefing.entry.nibpFailureWeakPulse": (t) =>
    t("controlPanel.debriefing.entry.nibpFailureWeakPulse"),
  "controlPanel.debriefing.entry.nibpFailureMotion": (t) =>
    t("controlPanel.debriefing.entry.nibpFailureMotion"),
  "controlPanel.debriefing.entry.nibpFailureTimeOut": (t) =>
    t("controlPanel.debriefing.entry.nibpFailureTimeOut"),
  "controlPanel.debriefing.entry.nibpFailureOverpressure": (t) =>
    t("controlPanel.debriefing.entry.nibpFailureOverpressure"),
  "controlPanel.debriefing.entry.nibpFailureAirLeak": (t) =>
    t("controlPanel.debriefing.entry.nibpFailureAirLeak"),
  "controlPanel.debriefing.entry.pacingCaptureMechanical": (t) =>
    t("controlPanel.debriefing.entry.pacingCaptureMechanical"),
  "controlPanel.debriefing.entry.pacingCaptureElectrical": (t) =>
    t("controlPanel.debriefing.entry.pacingCaptureElectrical"),
  "controlPanel.debriefing.entry.pacingCaptureLost": (t) =>
    t("controlPanel.debriefing.entry.pacingCaptureLost"),
  "controlPanel.debriefing.entry.pacingStarted": (t, params) =>
    t("controlPanel.debriefing.entry.pacingStarted", pacingValues(params)),
  "controlPanel.debriefing.entry.pacingSet": (t, params) =>
    t("controlPanel.debriefing.entry.pacingSet", pacingValues(params)),
  "controlPanel.debriefing.entry.pacingChanged": (t, params) =>
    t("controlPanel.debriefing.entry.pacingChanged", pacingValues(params)),
  "controlPanel.debriefing.entry.pacingPaused": (t, params) =>
    t("controlPanel.debriefing.entry.pacingPaused", pacingValues(params)),
  "controlPanel.debriefing.entry.pacingStopped": (t) =>
    t("controlPanel.debriefing.entry.pacingStopped"),
  "controlPanel.debriefing.entry.pacingModeDemand": (t) =>
    t("controlPanel.debriefing.entry.pacingModeDemand"),
  "controlPanel.debriefing.entry.pacingModeNonDemand": (t) =>
    t("controlPanel.debriefing.entry.pacingModeNonDemand"),
};

const LABEL_TEXTS: ReadonlyMap<string, LabelText> = new Map(Object.entries(LABEL_TEXT_LIST));

/** Writes a label by its key; a key the table lacks (not possible for a derived row) is written as it is. */
function labelText(t: Translate, key: DeviceStateLabelKey, params: DeviceStateParams): string {
  return LABEL_TEXTS.get(key)?.(t, params) ?? key;
}

/**
 * The parameters of a row with the keys translated. A pacing row of a MonitorC3 in OVERDRIVE names
 * that mode instead of Demand (CC-14).
 */
function translatedParams(t: Translate, row: DeviceStateRow): DeviceStateParams {
  const translated = Object.entries(row.paramLabelKeys).map(([name, key]) => {
    const overdrive = name === "mode" && row.overdrive === true;
    return [
      name,
      overdrive ? t("controlPanel.debriefing.entry.pacingModeOverdrive") : labelText(t, key, {}),
    ] as const;
  });
  return Object.fromEntries([...Object.entries(row.params), ...translated]);
}

/**
 * The label that fits the details of a MonitorC3 row: "Auto Sync on" for Sync switched on in the
 * automatic mode, and the stopped pause that delivers no pulse (CC-14). Other rows keep their
 * label.
 */
function detailText(t: Translate, row: DeviceStateRow, params: DeviceStateParams): string {
  if (row.labelKey === "controlPanel.debriefing.entry.syncOn" && row.syncMode === "autoSync") {
    return t("controlPanel.debriefing.entry.syncAutoOn");
  }
  if (row.kind === "pacingPaused" && row.pauseKind === "stopped") {
    return t("controlPanel.debriefing.entry.pacingPausedStopped", pacingValues(params));
  }
  return labelText(t, row.labelKey, params);
}

/**
 * The one-line text of a device-state row (NX-03): the label of the row, with the parameters that
 * are themselves keys (the NIBP failure kind, the pacing mode) translated first. The package holds
 * no text; the labels live in the `controlPanel.debriefing.entry` group of the catalogue. The
 * details of a MonitorC3 (Auto Sync, OVERDRIVE, the stopped pause) are in the text (CC-14).
 *
 * @param t - Translates one key.
 * @param row - A row of `deviceStateRow`.
 * @returns The translated text.
 */
export function deviceStateText(t: Translate, row: DeviceStateRow): string {
  return detailText(t, row, translatedParams(t, row));
}
