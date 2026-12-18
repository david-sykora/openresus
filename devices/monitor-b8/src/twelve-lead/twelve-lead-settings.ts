import type { TwelveLeadSex } from "@openresus/device-sdk/twelve-lead";

import { AGE_FIRST_CHANGE_YEARS, AGE_MAX_YEARS, AGE_MIN_YEARS } from "./twelve-lead-constants.js";

import type { SettingsDraft, TwelveLeadPatient } from "./twelve-lead-state.js";

/** The choices of the list `Gender`, in the order of its rows (B8-L12-024). */
export const SEX_CHOICES: readonly TwelveLeadSex[] = ["male", "female"];

/**
 * The draft with which the panel opens: the confirmed values, in PANEL (B8-L12-024).
 *
 * @param patient - The confirmed sex and age.
 * @returns The draft.
 */
export function draftOf(patient: TwelveLeadPatient): SettingsDraft {
  return {
    sex: patient.sex,
    ageYears: patient.ageYears,
    mode: "panel",
    field: undefined,
    highlight: 0,
  };
}

/**
 * The values that `Confirm` takes.
 *
 * @param draft - The draft.
 * @returns The confirmed sex and age.
 */
export function patientOf(draft: SettingsDraft): TwelveLeadPatient {
  return { sex: draft.sex, ageYears: draft.ageYears };
}

/** B8-SCR-083: a touch or a knob press on the list `Gender` opens it at its current value (an unset sex opens at the first row). */
export function openGenderList(draft: SettingsDraft): SettingsDraft {
  const index = draft.sex === undefined ? 0 : SEX_CHOICES.indexOf(draft.sex);
  return { ...draft, mode: "list", field: "gender", highlight: Math.max(index, 0) };
}

/** B8-SCR-083, B8-SCR-085: a knob press on the spinner `Age` puts it into the edit state. */
export function enterAgeEdit(draft: SettingsDraft): SettingsDraft {
  return { ...draft, mode: "edit", field: "age" };
}

/** B8-SCR-087: a touch outside the open list closes it without a change. */
export function closeList(draft: SettingsDraft): SettingsDraft {
  return draft.mode === "list" ? { ...draft, mode: "panel", field: undefined } : draft;
}

/** B8-SCR-085: any touch leaves the edit state. */
export function leaveAgeEdit(draft: SettingsDraft): SettingsDraft {
  return draft.mode === "edit" ? { ...draft, mode: "panel", field: undefined } : draft;
}

/** B8-SCR-087: a row of the open list applies its value and closes the list; a row that does not exist changes nothing. */
export function chooseRow(draft: SettingsDraft, row: number): SettingsDraft {
  const sex = SEX_CHOICES.at(row);
  return sex === undefined || draft.mode !== "list"
    ? draft
    : { ...draft, sex, mode: "panel", field: undefined };
}

/**
 * B8-L12-024, B8-SCR-085: one step of the age spinner; the first change from unset gives 50 years
 * in either direction (OQ-1311), then one year per step without wrapping, so the ends 0 and 120 stay.
 */
export function stepAge(draft: SettingsDraft, delta: -1 | 1): SettingsDraft {
  if (draft.ageYears === undefined) {
    return { ...draft, ageYears: AGE_FIRST_CHANGE_YEARS };
  }
  const next = Math.min(AGE_MAX_YEARS, Math.max(AGE_MIN_YEARS, draft.ageYears + delta));
  return next === draft.ageYears ? draft : { ...draft, ageYears: next };
}

/**
 * B8-SCR-085, B8-SCR-087, B8-CTL-036: one detent while the list is open or the age is edited: in the
 * list the highlight moves one row without wrapping, in the edit state the age steps (clockwise up).
 */
export function detentOf(draft: SettingsDraft, delta: -1 | 1): SettingsDraft {
  if (draft.mode === "edit") {
    return stepAge(draft, delta);
  }
  if (draft.mode !== "list") {
    return draft;
  }
  const highlight = Math.min(SEX_CHOICES.length - 1, Math.max(0, draft.highlight + delta));
  return { ...draft, highlight };
}

/** B8-SCR-085, B8-SCR-087: a knob press applies the highlighted row of the open list, or leaves the edit state. */
export function pressOf(draft: SettingsDraft): SettingsDraft {
  return draft.mode === "list" ? chooseRow(draft, draft.highlight) : leaveAgeEdit(draft);
}
