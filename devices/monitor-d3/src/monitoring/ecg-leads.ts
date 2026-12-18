import type { EcgLeads, ElectrodeId } from "@openresus/protocol";
import type { EcgLead } from "@openresus/waveforms";

import {
  electrodesOfLead,
  electrodesOfSetting,
  suppliedElectrodesOf,
  waveformLeadOf,
} from "../ecg-lead-table.js";

import type { LeadName, LeadSetting } from "../ecg-lead-table.js";
import type { Ecg1Choice } from "./ecg-settings.js";

/** What the ECG sources read from the patient and the device (D3-ECG-001, D3-ECG-003). */
export interface EcgSourceInput {
  /** The cable on the patient and the electrodes that are off. */
  readonly leads: EcgLeads;
  /** The pads are on the patient (`attachments.pads`). */
  readonly padsOnPatient: boolean;
  /** The pads cable is plugged in (`therapyCable`, D3-SET-042). */
  readonly therapyCable: boolean;
}

/** The input of a device without a patient: nothing attached. */
export const NO_ECG_SOURCE: EcgSourceInput = {
  leads: { set: "none", off: [] },
  padsOnPatient: false,
  therapyCable: false,
};

/** The electrode names a server `off` entry stands for: the chest electrode of the 12-lead cable is `V1` (D3-ECG-003). */
function offNameOf(electrode: ElectrodeId): ElectrodeId {
  return electrode === "V1" ? "V" : electrode;
}

/**
 * Whether an electrode is on (D3-ECG-003): the server cable supplies it and it is not in
 * `ecgLeads.off`; an electrode the setting uses but the cable does not supply counts as off. The
 * chest electrode `V1` of the 12-lead cable stands for `V`.
 *
 * @param leads - The cable and the electrodes that are off.
 * @param electrode - The electrode as the device names it.
 * @returns `true` while the electrode is on.
 */
export function isElectrodeOn(leads: EcgLeads, electrode: ElectrodeId): boolean {
  const supplied = suppliedElectrodesOf(leads.set).map(offNameOf);
  return supplied.includes(electrode) && !leads.off.map(offNameOf).includes(electrode);
}

/**
 * Whether a cable lead is valid (D3-ECG-004): all its electrodes are on. `RL` belongs to no lead.
 *
 * @param leads - The cable and the electrodes that are off.
 * @param lead - The lead.
 * @returns `true` while the lead is valid.
 */
export function isLeadValid(leads: EcgLeads, lead: LeadName): boolean {
  return electrodesOfLead(lead).every((electrode) => isElectrodeOn(leads, electrode));
}

/**
 * Whether the `Pads` source is valid (D3-ECG-001): the pads cable is plugged in and the pads are on
 * the patient.
 *
 * @param input - The sources.
 * @returns `true` while `Pads` gives an ECG.
 */
export function isPadsValid(input: EcgSourceInput): boolean {
  return input.therapyCable && input.padsOnPatient;
}

/**
 * Whether an ECG1 choice is valid now.
 *
 * @param choice - The choice.
 * @param input - The sources.
 * @returns `true` while the source or lead gives an ECG.
 */
export function isChoiceValid(choice: Ecg1Choice, input: EcgSourceInput): boolean {
  return choice === "pads" ? isPadsValid(input) : isLeadValid(input.leads, choice);
}

/**
 * The lead the waveform engine draws for an ECG1 choice. The pads draw lead II of the engine, as
 * MonitorC3 draws its pads lead.
 *
 * @param choice - The choice.
 * @returns The engine lead.
 */
export function drawnLeadOf(choice: Ecg1Choice): EcgLead {
  return waveformLeadOf(choice === "pads" ? "II" : choice);
}

/** The text key of a lead-off message (D3-ECG-061, D3-MSG-019). */
export type LeadOffMessage =
  "ecgLeadOff" | "ecgRaLeadOff" | "ecgLaLeadOff" | "ecgLlLeadOff" | "ecgVLeadOff";

/** The electrodes that can be named in a lead-off text (D3-ECG-061). */
const NAMED_MESSAGES: ReadonlyMap<ElectrodeId, LeadOffMessage> = new Map<
  ElectrodeId,
  LeadOffMessage
>([
  ["RA", "ecgRaLeadOff"],
  ["LA", "ecgLaLeadOff"],
  ["LL", "ecgLlLeadOff"],
  ["V", "ecgVLeadOff"],
]);

/**
 * The electrodes of the set in use that are off (D3-ECG-062).
 *
 * @param leads - The cable and the electrodes that are off.
 * @param setting - The `Lead Set`.
 * @returns The electrodes that are off, in the order of the set.
 */
export function electrodesOffOf(leads: EcgLeads, setting: LeadSetting): readonly ElectrodeId[] {
  return electrodesOfSetting(setting).filter((electrode) => !isElectrodeOn(leads, electrode));
}

/**
 * The lead-off message of a set of off electrodes (D3-ECG-061, D3-MSG-019, OQ-2425): `ECG <YY> Lead
 * Off` when exactly one of `RA`, `LA`, `LL`, `V` is off and `RL`, where the set uses it, is on;
 * `ECG Lead Off` in every other case.
 *
 * @param off - The electrodes of the set in use that are off.
 * @returns The key of the message.
 */
export function leadOffMessageOf(off: readonly ElectrodeId[]): LeadOffMessage {
  const [only] = off;
  const named = off.length === 1 && only !== undefined ? NAMED_MESSAGES.get(only) : undefined;
  return named ?? "ecgLeadOff";
}
