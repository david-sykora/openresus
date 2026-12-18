import type { MonitorC3Mode, PatientSnapshot } from "@openresus/protocol";

import { pickAutoGain, rhythmKeyOf } from "./auto-gain.js";
import { ROW_IDS } from "./context-menus.js";
import { ecgFieldsOf, isCurveValid, leadOfCurve } from "./ecg-curves.js";
import { CURVE_SPEEDS, GAIN_CHOICES } from "./ecg-display.js";
import { leadChoicesShowing } from "./ecg-leads.js";

import type { FieldId } from "../menus/field-order.js";
import type { EcgCurveField, MonitoringState } from "./channel-state.js";
import type { CurveSpeed, GainChoice } from "./ecg-display.js";
import type { LeadChoice } from "./ecg-leads.js";

/** The trace of a new lead starts at the left edge this long after it was confirmed (C3-ECG-015, EC20). */
export const TRACE_START_DELAY_MS = 1000;

/**
 * `Auto` gain looks at the ECG curves again: when it is forced (a lead or the gain row changed, a
 * switch-on) or when the rhythm of the server changed (C3-ECG-010, OQ-599).
 *
 * @param state - The monitoring state.
 * @param patient - The patient snapshot.
 * @param mode - The device mode.
 * @param nowMs - The time now.
 * @param force - Evaluate even if the rhythm is the one of the last evaluation.
 * @returns The state with the gain `Auto` has picked.
 */
export function refreshAutoGain(
  state: MonitoringState,
  patient: PatientSnapshot | undefined,
  mode: MonitorC3Mode,
  nowMs: number,
  force: boolean,
): MonitoringState {
  const rhythm = rhythmKeyOf(patient);
  if (state.display.ecgGain !== "auto" || (!force && rhythm === state.ecg.autoGainRhythm)) {
    return state;
  }
  const leads = ecgFieldsOf(mode).map((field) => leadOfCurve(state.ecg.leads, field, mode));
  return {
    ...state,
    ecg: { ...state.ecg, autoGain: pickAutoGain(patient, leads, nowMs), autoGainRhythm: rhythm },
  };
}

/**
 * A lead is confirmed in the lead row: the label changes at once, the curve field is cleared and
 * the trace of the new lead starts at the left edge 1 s later; a lead that is not valid shows the
 * no-signal line (C3-ECG-015, C3-ECG-032, EC20).
 *
 * @param state - The monitoring state.
 * @param field - The curve field.
 * @param choice - The new lead.
 * @param patient - The patient snapshot.
 * @param mode - The device mode.
 * @param nowMs - The time now.
 * @returns The new state.
 */
export function selectLead(
  state: MonitoringState,
  field: EcgCurveField,
  choice: LeadChoice,
  patient: PatientSnapshot | undefined,
  mode: MonitorC3Mode,
  nowMs: number,
): MonitoringState {
  const ecg = {
    ...state.ecg,
    leads: { ...state.ecg.leads, [field]: choice },
    traceFrom: { ...state.ecg.traceFrom, [field]: nowMs + TRACE_START_DELAY_MS },
    marks: field === "curve1" ? [] : state.ecg.marks,
  };
  const valid = isCurveValid(ecg, field, mode, patient);
  const next = {
    ...state,
    ecg: {
      ...ecg,
      signal: { ...ecg.signal, [field]: { lostSince: undefined, off: !valid } },
    },
  };
  return refreshAutoGain(next, patient, mode, nowMs, true);
}

/**
 * A gain is confirmed: it applies to all ECG curves (C3-ECG-010, EC23).
 *
 * @param state - The monitoring state.
 * @param choice - The gain row.
 * @param patient - The patient snapshot.
 * @param mode - The device mode.
 * @param nowMs - The time now.
 * @returns The new state.
 */
export function selectGain(
  state: MonitoringState,
  choice: GainChoice,
  patient: PatientSnapshot | undefined,
  mode: MonitorC3Mode,
  nowMs: number,
): MonitoringState {
  return refreshAutoGain(
    { ...state, display: { ...state.display, ecgGain: choice } },
    patient,
    mode,
    nowMs,
    true,
  );
}

/**
 * A sweep speed is confirmed: it applies to all ECG curves; the markers of the old sweep go with
 * the trace (C3-ECG-012, EC23).
 *
 * @param state - The monitoring state.
 * @param speed - The speed in mm/s.
 * @returns The new state.
 */
export function selectEcgSpeed(state: MonitoringState, speed: CurveSpeed): MonitoringState {
  return {
    ...state,
    display: { ...state.display, ecgSpeed: speed },
    ecg: { ...state.ecg, marks: [] },
  };
}

/**
 * The filter row toggles the 20 Hz filter of all ECG curves (C3-ECG-016, EC21, EC22).
 *
 * @param state - The monitoring state.
 * @returns The new state.
 */
export function toggleFilter(state: MonitoringState): MonitoringState {
  return { ...state, display: { ...state.display, filter20Hz: !state.display.filter20Hz } };
}

/** A value confirmed in a row of the ECG curve context menu (MO12). */
export interface EcgSelection {
  readonly field: FieldId;
  readonly rowId: string;
  readonly valueIndex: number;
}

/**
 * Applies a confirmed row of the ECG curve context menu: the lead of that curve field, or the gain
 * or the sweep speed of all ECG curves (C3-ECG-027, EC20, EC23).
 *
 * @param state - The monitoring state.
 * @param selection - The field, the row and the index of the value.
 * @param patient - The patient snapshot.
 * @param mode - The device mode.
 * @param nowMs - The time now.
 * @returns The new state; unchanged for a row or an index that does not exist.
 */
export function applyEcgSelection(
  state: MonitoringState,
  selection: EcgSelection,
  patient: PatientSnapshot | undefined,
  mode: MonitorC3Mode,
  nowMs: number,
): MonitoringState {
  const { rowId, valueIndex } = selection;
  if (rowId === ROW_IDS.lead) {
    const field: EcgCurveField = selection.field === "curve2" ? "curve2" : "curve1";
    const shown = leadOfCurve(state.ecg.leads, field, mode);
    const choice = leadChoicesShowing(patient?.attachments.ecgLeads.set ?? "none", shown).at(
      valueIndex,
    );
    return choice === undefined ? state : selectLead(state, field, choice, patient, mode, nowMs);
  }
  if (rowId === ROW_IDS.gain) {
    const choice = GAIN_CHOICES.at(valueIndex);
    return choice === undefined ? state : selectGain(state, choice, patient, mode, nowMs);
  }
  const speed = rowId === ROW_IDS.sweep ? CURVE_SPEEDS.at(valueIndex) : undefined;
  return speed === undefined ? state : selectEcgSpeed(state, speed);
}
