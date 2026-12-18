import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import {
  LIMB_LEAD_NAMES,
  electrodesOfLead,
  electrodesOfSet,
  offeredLeadsOf,
} from "../ecg-lead-table.js";

import type { LeadName } from "../ecg-lead-table.js";

/** The leads ECG 1 falls back to, in this order, while its own lead is not valid (B8-ECG-005). */
export const FALLBACK_LEADS: readonly LeadName[] = ["II", "I", "III"];

/**
 * Whether a lead is valid (B8-ECG-002): the lead set offers it and none of its electrodes is off.
 * The reference electrode `RL` belongs to no lead.
 *
 * @param leads - The cable and the electrodes that are off.
 * @param lead - The lead.
 * @returns `true` while the lead is valid.
 */
export function isLeadValid(leads: EcgLeads, lead: LeadName): boolean {
  return (
    offeredLeadsOf(leads.set).includes(lead) &&
    electrodesOfLead(leads.set, lead).every((electrode) => !leads.off.includes(electrode))
  );
}

/**
 * Every lead the lead set offers that is valid now, in the order of B8-ECG-001.
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns The valid leads.
 */
export function validLeadsOf(leads: EcgLeads): readonly LeadName[] {
  return offeredLeadsOf(leads.set).filter((lead) => isLeadValid(leads, lead));
}

/**
 * The lead the ECG 1 row shows (B8-ECG-005): the lead of the setting while it is valid, otherwise
 * the first valid lead of `II`, `I`, `III`. `undefined` when none of them is valid.
 *
 * @param leads - The cable and the electrodes that are off.
 * @param setLead - The lead of the `ECG 1 Lead` setting.
 * @returns The lead shown, or `undefined` for the flat line.
 */
export function shownLeadOf(leads: EcgLeads, setLead: LeadName): LeadName | undefined {
  return isLeadValid(leads, setLead)
    ? setLead
    : FALLBACK_LEADS.find((lead) => isLeadValid(leads, lead));
}

/**
 * Whether a limb lead is valid (B8-ECG-042): `Leads off` shows while none is.
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns `true` while at least one of `I`, `II`, `III`, `aVR`, `aVL`, `aVF` is valid.
 */
export function anyLimbLeadValid(leads: EcgLeads): boolean {
  return LIMB_LEAD_NAMES.some((lead) => isLeadValid(leads, lead));
}

/**
 * The electrode that gives the lead-off text (B8-ECG-041): the first of `RA`, `LA`, `LL`, `RL`, `V`,
 * `V1` to `V6` that the cable has and that is off.
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns The electrode, or `undefined` when none is off.
 */
export function firstElectrodeOff(leads: EcgLeads): ElectrodeId | undefined {
  return electrodesOfSet(leads.set).find((electrode) => leads.off.includes(electrode));
}
