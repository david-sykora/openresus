import {
  ECG12_DEFAULT_AGE_YEARS,
  ECG12_DEFAULT_SEX,
  ECG12_MAX_AGE_YEARS,
  ECG12_MIN_AGE_YEARS,
  ECG12_ANALYSIS_MS,
} from "./ecg12-constants.js";

import type {
  Ecg12DialogValues,
  Ecg12Result,
  Ecg12Row,
  Ecg12Sex,
  Ecg12State,
} from "./ecg12-model.js";
import type { Ecg12Step } from "./ecg12-step-types.js";

/** The other row of the dialog; the highlight wraps (DG11). */
function otherRow(row: Ecg12Row): Ecg12Row {
  return row === "sex" ? "age" : "sex";
}

/** The sex after one detent: unset gives male, then male and female alternate (DG13, OQ-836). */
function turnedSex(sex: Ecg12Sex | undefined): Ecg12Sex {
  if (sex === undefined) {
    return ECG12_DEFAULT_SEX;
  }
  return sex === "male" ? "female" : "male";
}

/** The age after one detent: unset gives 50 whichever way the dial turns, then one year per detent, clamped to 0..120 (DG13, OQ-836). */
function turnedAge(age: number | undefined, delta: 1 | -1): number {
  if (age === undefined) {
    return ECG12_DEFAULT_AGE_YEARS;
  }
  return Math.min(ECG12_MAX_AGE_YEARS, Math.max(ECG12_MIN_AGE_YEARS, age + delta));
}

/** The values of the dialog now. */
function valuesOf(state: Ecg12State): Ecg12DialogValues {
  return { sex: state.sex, age: state.age };
}

/**
 * DG11, DG13: a rotation moves the highlight to the other row, and in editing changes the value of
 * the highlighted row (C3-L12-028, OQ-836).
 *
 * @param state - The state of the region, `patientData.*`.
 * @param delta - One detent, clockwise is `+1`.
 * @returns The step.
 */
export function rotateDialog(state: Ecg12State, delta: 1 | -1): Ecg12Step {
  if (state.phase === "patientData.select") {
    return { state: { ...state, dialogRow: otherRow(state.dialogRow) }, effects: [] };
  }
  if (state.dialogRow === "sex") {
    return { state: { ...state, sex: turnedSex(state.sex) }, effects: [] };
  }
  return { state: { ...state, age: turnedAge(state.age, delta) }, effects: [] };
}

/**
 * DG12, DG14: a jog press edits the highlighted row, and in editing ends the edit with the shown
 * value (C3-L12-028).
 *
 * @param state - The state of the region, `patientData.*`.
 * @returns The step.
 */
export function pressDialog(state: Ecg12State): Ecg12Step {
  return state.phase === "patientData.select"
    ? { state: { ...state, phase: "patientData.edit", editStart: valuesOf(state) }, effects: [] }
    : { state: { ...state, phase: "patientData.select" }, effects: [] };
}

/**
 * DG15: Back in editing ends the edit with the value from before it (C3-L12-028).
 *
 * @param state - The state of the region, `patientData.edit`.
 * @returns The step.
 */
export function backInEdit(state: Ecg12State): Ecg12Step {
  return {
    state: {
      ...state,
      phase: "patientData.select",
      sex: state.editStart.sex,
      age: state.editStart.age,
    },
    effects: [],
  };
}

/** What `OK` takes from the dialog: an unset value becomes the default and is marked as one (C3-L12-029). */
function resultOf(state: Ecg12State): Ecg12Result {
  return {
    ageYears: state.age ?? ECG12_DEFAULT_AGE_YEARS,
    ageDefaulted: state.age === undefined,
    sex: state.sex ?? ECG12_DEFAULT_SEX,
    sexDefaulted: state.sex === undefined,
  };
}

/**
 * DG16: `OK` takes the shown values, also in editing, remembers what the user set for the next
 * 12-lead ECG and starts the 2.5 s analysis (C3-L12-029, C3-L12-030, C3-L12-031).
 *
 * @param state - The state of the region, `patientData.*`.
 * @returns The step.
 */
export function confirmDialog(state: Ecg12State): Ecg12Step {
  return {
    state: {
      ...state,
      phase: "analysing",
      lastSex: state.sex,
      lastAge: state.age,
      result: resultOf(state),
    },
    effects: [{ kind: "timer", name: "ecg12Analysis", delayMs: ECG12_ANALYSIS_MS }],
  };
}
