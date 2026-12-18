import type { MonitorC3Mode, PatientSnapshot } from "@openresus/protocol";
import type { EcgLead } from "@openresus/waveforms";

import { entryOf } from "../lookup.js";
import { isLeadValid } from "./ecg-leads.js";

import type { EcgChannel, EcgCurveField } from "./channel-state.js";
import type { GainChoice, GainFactor } from "./ecg-display.js";
import type { LeadChoice, LeadId } from "./ecg-leads.js";
import type { AutoSource } from "./ecg-source.js";

/** Whether a mode shows the defibrillator view, where curve field 1 is fixed (C3-ECG-004). */
function isDefibrillatorView(mode: MonitorC3Mode): boolean {
  return mode === "aed" || mode === "manual";
}

/**
 * The lead a curve field shows now. In AED and manual mode curve field 1 is pre-set to `Auto
 * II/DE` and cannot be configured; the monitoring lead returns with monitoring mode
 * (C3-ECG-004, EC24).
 *
 * @param leads - The leads the curve fields are set to in monitoring mode.
 * @param field - The ECG curve field.
 * @param mode - The device mode.
 * @returns The lead choice in force.
 */
export function leadOfCurve(
  leads: Readonly<Record<EcgCurveField, LeadChoice>>,
  field: EcgCurveField,
  mode: MonitorC3Mode,
): LeadChoice {
  return field === "curve1" && isDefibrillatorView(mode) ? "auto" : entryOf(leads, field);
}

/**
 * Whether the lead and gain rows of the curve context menu of a field are fixed: curve field 1 in
 * AED and manual mode (C3-ECG-004, OQ-597).
 *
 * @param field - The ECG curve field.
 * @param mode - The device mode.
 * @returns `true` when the rows are greyed.
 */
export function isFieldFixed(field: EcgCurveField, mode: MonitorC3Mode): boolean {
  return field === "curve1" && isDefibrillatorView(mode);
}

/**
 * The gain a curve field shows now: the common gain, and `x1` for curve field 1 in AED and manual
 * mode (C3-ECG-004, OQ-638).
 *
 * @param choice - The gain row.
 * @param autoGain - The gain `Auto` has picked.
 * @param field - The ECG curve field.
 * @param mode - The device mode.
 * @returns The fixed gain in force.
 */
export function gainOfCurve(
  choice: GainChoice,
  autoGain: GainFactor,
  field: EcgCurveField,
  mode: MonitorC3Mode,
): GainFactor {
  if (field === "curve1" && isDefibrillatorView(mode)) {
    return 1;
  }
  return choice === "auto" ? autoGain : choice;
}

/**
 * The ECG curve fields of a mode: curve field 2 shows the CO2 curve in the pacer view (C3-ECG-005).
 *
 * @param mode - The device mode.
 * @returns The fields that show an ECG.
 */
export function ecgFieldsOf(mode: MonitorC3Mode): readonly EcgCurveField[] {
  return mode === "pacer" ? ["curve1"] : ["curve1", "curve2"];
}

/**
 * Whether a curve shows the pads lead `DE` or `DEauto`, which cannot show pacer spikes
 * (C3-ECG-002, C3-PAC-048).
 *
 * @param choice - The lead the curve is set to.
 * @param label - The source the auto lead names.
 * @returns `true` while the curve shows the pads lead.
 */
export function isPadsLead(choice: LeadChoice, label: AutoSource): boolean {
  return choice === "DE" || (choice === "auto" && label === "de");
}

/**
 * Whether the lead of a curve field delivers a valid ECG. The auto lead is valid while a source is
 * shown (EC01 to EC06); a fixed lead while its electrodes are on (C3-ECG-014).
 *
 * @param ecg - The ECG channel.
 * @param field - The ECG curve field.
 * @param mode - The device mode.
 * @param patient - The patient, or `undefined` before the first snapshot.
 * @returns `true` while the curve has a signal.
 */
export function isCurveValid(
  ecg: EcgChannel,
  field: EcgCurveField,
  mode: MonitorC3Mode,
  patient: PatientSnapshot | undefined,
): boolean {
  if (patient === undefined) {
    return false;
  }
  const choice = leadOfCurve(ecg.leads, field, mode);
  return choice === "auto"
    ? ecg.auto === "de" || ecg.auto === "ii"
    : isLeadValid(choice, patient.attachments);
}

/** A lead as the waveform engine draws it. */
export interface WaveformLead {
  readonly lead: EcgLead;
  /** The trace is turned upside down: lead `-aVR`. */
  readonly inverted: boolean;
}

const ENGINE_LEADS: ReadonlyMap<LeadId, EcgLead> = new Map<LeadId, EcgLead>([
  ["DE", "II"],
  ["I", "I"],
  ["II", "II"],
  ["III", "III"],
  ["aVR", "aVR"],
  ["aVL", "aVL"],
  ["aVF", "aVF"],
  ["-aVR", "aVR"],
  ["V1", "V1"],
  ["V2", "V2"],
  ["V3", "V3"],
  ["V4", "V4"],
  ["V5", "V5"],
  ["V6", "V6"],
]);

/**
 * The lead of the waveform engine behind a lead choice. The pads lead `DE` is drawn as lead II
 * (OQ-676, analogy OQ-255 of the first device), `-aVR` is aVR upside down, the auto lead is lead II.
 *
 * @param choice - The lead choice of the curve field.
 * @returns The engine lead and whether the trace is inverted.
 */
export function waveformLeadOf(choice: LeadChoice): WaveformLead {
  const id: LeadId = choice === "auto" ? "II" : choice;
  return { lead: ENGINE_LEADS.get(id) ?? "II", inverted: id === "-aVR" };
}
