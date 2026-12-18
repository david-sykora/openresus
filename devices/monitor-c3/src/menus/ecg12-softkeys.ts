import { BLANK_LABEL, BLANK_LINE } from "./softkey-label.js";

import type { Ecg12Phase } from "../ecg12/index.js";
import type { SoftkeyLabel } from "./softkey-label.js";

const AMPL_UP: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.amplUp" };
const AMPL_DOWN: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.amplDown" };
const FILTER: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.filter" };
const START: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.start" };
const START_GREYED: SoftkeyLabel = { ...START, greyed: true };
const CANCEL: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.cancel" };
const OK: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.ok" };
const CONFIG: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.config" };
const CONT: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.cont" };
const SEND: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.send" };
const PRINT: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.print" };
const LEAD_22_GREYED: SoftkeyLabel = {
  kind: "text",
  textKey: "device.monitorC3.softkey.lead22",
  greyed: true,
};

/** C3-L12-016: `Ampl+`, `Ampl-`, -, -, `Filter`, `Start` (greyed while `Preview...` shows), `Cancel`. */
const FILLING_LINE: readonly SoftkeyLabel[] = [
  AMPL_UP,
  AMPL_DOWN,
  BLANK_LABEL,
  BLANK_LABEL,
  FILTER,
  START_GREYED,
  CANCEL,
];

/** C3-L12-016: as the filling preview with `Start` drawn normally. */
const READY_LINE: readonly SoftkeyLabel[] = [
  AMPL_UP,
  AMPL_DOWN,
  BLANK_LABEL,
  BLANK_LABEL,
  FILTER,
  START,
  CANCEL,
];

/** C3-L12-027: -, -, -, -, -, `OK`, -. */
const DIALOG_LINE: readonly SoftkeyLabel[] = [
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  OK,
  BLANK_LABEL,
];

/** C3-L12-035: `Config.`, -, `Cont.`, `Send`, `Print`, `22-lead` (greyed), `Cancel`. */
/** The destination dialog: `Cancel` at softkey 5 and `OK` at softkey 6 (C3-TX-003, OQ-857). */
const DESTINATION_LINE: readonly SoftkeyLabel[] = [
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  CANCEL,
  OK,
  BLANK_LABEL,
];

const MEASURED_LINE: readonly SoftkeyLabel[] = [
  CONFIG,
  BLANK_LABEL,
  CONT,
  SEND,
  PRINT,
  LEAD_22_GREYED,
  CANCEL,
];

/**
 * The seven labels of the open 12-lead ECG (13-statechart, "Softkey line resolution" order 9; C3-L12-016,
 * C3-L12-027, C3-L12-031, C3-L12-035): the preview, the patient dialog, the analysis (all empty)
 * and the measured state. The same list is returned for the same state, so that the screen does
 * not redraw labels that did not change.
 *
 * @param phase - The state of the region `ecg12`, not `closed`.
 * @returns The seven labels.
 */
export function ecg12Softkeys(phase: Ecg12Phase): readonly SoftkeyLabel[] {
  switch (phase) {
    case "preview.filling":
      return FILLING_LINE;
    case "preview.ready":
      return READY_LINE;
    case "patientData.select":
    case "patientData.edit":
      return DIALOG_LINE;
    case "measured":
      return MEASURED_LINE;
    case "destination.select":
      return DESTINATION_LINE;
    case "analysing":
    case "closed":
      return BLANK_LINE;
  }
}
