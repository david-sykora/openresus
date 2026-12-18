import type { ReportId } from "@openresus/protocol";

import { ECG12_DEFAULT_GAIN, ECG12_LOW_PASS_HZ } from "./ecg12-constants.js";

import type { ECG12_ALT_LOW_PASS_HZ, Ecg12Gain } from "./ecg12-constants.js";

/** The sex of the patient as the dialog gives it (C3-L12-027). */
export type Ecg12Sex = "male" | "female";

/** The states of the region `ecg12` (10 "States", 13-statechart). */
export type Ecg12Phase =
  | "closed"
  | "preview.filling"
  | "preview.ready"
  | "patientData.select"
  | "patientData.edit"
  | "analysing"
  | "measured"
  | "destination.select";

/** The low pass of the preview in Hz (C3-L12-023). */
export type Ecg12LowPassHz = typeof ECG12_LOW_PASS_HZ | typeof ECG12_ALT_LOW_PASS_HZ;

/** The rows of the patient dialog (C3-L12-027). */
export type Ecg12Row = "sex" | "age";

/** What the two rows of the dialog hold; `undefined` is shown as `---` (C3-L12-027). */
export interface Ecg12DialogValues {
  readonly sex: Ecg12Sex | undefined;
  readonly age: number | undefined;
}

/** The values the analysis was started with: what the record keeps (C3-L12-029, C3-L12-032). */
export interface Ecg12Result {
  readonly ageYears: number;
  /** The age was unset at `OK` and taken as the default. */
  readonly ageDefaulted: boolean;
  readonly sex: Ecg12Sex;
  /** The sex was unset at `OK` and taken as the default. */
  readonly sexDefaulted: boolean;
}

/** Everything the region `ecg12` remembers for a mission (10 "States", context). */
export interface Ecg12State {
  readonly phase: Ecg12Phase;
  readonly gain: Ecg12Gain;
  readonly lowPassHz: Ecg12LowPassHz;
  /** Clock time in milliseconds at which the preview opened or restarted; the grid clears from it (C3-L12-020). */
  readonly previewStartMs: number | undefined;
  /** Session time at which the saved window starts, from `Start` until `Cont.` or the close (DG09). */
  readonly windowStartMs: number | undefined;
  /** The highlighted row of the dialog. */
  readonly dialogRow: Ecg12Row;
  /** The values of the dialog. */
  readonly sex: Ecg12Sex | undefined;
  readonly age: number | undefined;
  /** The values of the dialog before the edit of the highlighted row (DG12, DG15). */
  readonly editStart: Ecg12DialogValues;
  /** The values the user left at the previous 12-lead ECG of the mission; defaults stay unset (C3-L12-030, DG16). */
  readonly lastSex: Ecg12Sex | undefined;
  readonly lastAge: number | undefined;
  /** The values of the running analysis and of the measured state. */
  readonly result: Ecg12Result | undefined;
  /** The id of the record of the measured state (DG17). */
  readonly reportId: ReportId | undefined;
  /** The highlighted row of the destination dialog (`destRow`, C3-TX-006). */
  readonly destRow: number;
  /** The first visible row of the destination dialog (`destTop`, C3-TX-004). */
  readonly destTop: number;
}

/** No value set in the dialog. */
export const UNSET_DIALOG_VALUES: Ecg12DialogValues = { sex: undefined, age: undefined };

/** The state of a device that has not opened a 12-lead ECG in this mission (DG26). */
export const FRESH_ECG12: Ecg12State = {
  phase: "closed",
  gain: ECG12_DEFAULT_GAIN,
  lowPassHz: ECG12_LOW_PASS_HZ,
  previewStartMs: undefined,
  windowStartMs: undefined,
  dialogRow: "sex",
  sex: undefined,
  age: undefined,
  editStart: UNSET_DIALOG_VALUES,
  lastSex: undefined,
  lastAge: undefined,
  result: undefined,
  reportId: undefined,
  destRow: 0,
  destTop: 0,
};

/**
 * Whether the 12-lead ECG is open (guard `ecg12Open`, 13-statechart): the region is not `closed`.
 *
 * @param state - The state of the region.
 * @returns `true` in the preview, the dialog, the analysis and the measured state.
 */
export function isEcg12Open(state: Ecg12State): boolean {
  return state.phase !== "closed";
}

/**
 * Whether the preview is open (`preview.*`).
 *
 * @param phase - The state of the region.
 * @returns `true` while the preview fills or is ready.
 */
export function isPreview(phase: Ecg12Phase): boolean {
  return phase === "preview.filling" || phase === "preview.ready";
}

/**
 * Whether the patient dialog is open (`patientData.*`).
 *
 * @param phase - The state of the region.
 * @returns `true` while a row is highlighted or in editing.
 */
export function isDialog(phase: Ecg12Phase): boolean {
  return phase === "patientData.select" || phase === "patientData.edit";
}

/** One destination of the profile: the name that is shown and reported, and its kind (C3-SET-157). */
export interface Ecg12Destination {
  readonly name: string;
  readonly kind: "fax" | "server" | "serverAuto" | "email";
}

/**
 * Whether the destination dialog is open (`destination.select`, C3-TX-003).
 *
 * @param phase - The phase of the region `ecg12`.
 * @returns `true` in the destination dialog.
 */
export function isDestinationDialog(phase: Ecg12Phase): boolean {
  return phase === "destination.select";
}
