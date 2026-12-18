import type { PatientSnapshot } from "@openresus/protocol";

import { isLeadValid } from "../monitoring/ecg-leads.js";

import type { PacerMenuView, PacerState } from "./pacer-model.js";

/** What the view looks at besides the state of the region. */
export interface PacerViewInput {
  /** The pads are plugged into the device. */
  readonly cableConnected: boolean;
  /** Lead II of the 4-pole cable is valid. */
  readonly leadIiValid: boolean;
  /** The displayed HR; `undefined` shows the no-value bars. */
  readonly hr: number | undefined;
}

/**
 * Lead II of the 4-pole cable is valid: the cable is connected and the electrodes of lead II are
 * attached, as the ECG area decides (`leadIIValid`, C3-PAC-032, OQ-744).
 *
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @returns `true` while lead II delivers a valid ECG.
 */
export function leadIiValidOf(patient: PatientSnapshot | undefined): boolean {
  return patient !== undefined && isLeadValid("II", patient.attachments);
}

/**
 * The view of the state now, without the frozen panel of the switch to manual mode.
 *
 * @param state - The state of the region.
 * @param input - The cable, lead II and the HR.
 * @returns The view.
 */
export function liveViewOf(state: PacerState, input: PacerViewInput): PacerMenuView {
  const form = state.prompt?.kind === "defib" ? "okCancel" : "yesNo";
  const open = state.prompt !== undefined || state.therapy === "ecgPrompt";
  return {
    panel: state.panel,
    therapy: state.therapy,
    promptForm: open ? form : undefined,
    prompt: state.prompt?.kind,
    mode: state.mode,
    intensityMa: state.intensityMa,
    frequency: state.frequency,
    note: state.note,
    cableConnected: input.cableConnected,
    overdriveAllowed: input.leadIiValid && input.hr !== undefined,
  };
}

/**
 * What the pacer panel shows, as the labels, the instruction line and the selectors read it. The
 * panel of the pacer mode stays as it was at the Manual key while the manual panel switches in
 * (OQ-807).
 *
 * @param state - The state of the region.
 * @param input - The cable, lead II and the HR.
 * @returns The view.
 */
export function pacerMenuViewOf(state: PacerState, input: PacerViewInput): PacerMenuView {
  return state.frozen ?? liveViewOf(state, input);
}
