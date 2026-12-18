import type { EcgLeadElectrodes, EcgLeadsDescription } from "@openresus/device-sdk";
import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { entryOf } from "./lookup.js";

/** The six limb leads in menu order (B8-ECG-001). */
export const LIMB_LEAD_NAMES = ["I", "II", "III", "aVR", "aVL", "aVF"] as const;

/** The chest leads of the 12-lead cable `V1` to `V6` (B8-ECG-001). */
export const CHEST_LEAD_NAMES = ["V1", "V2", "V3", "V4", "V5", "V6"] as const;

/** Every lead of the monitor, in menu order (B8-ECG-001, B8-SET-100). */
export const LEAD_NAMES = [...LIMB_LEAD_NAMES, ...CHEST_LEAD_NAMES] as const;

/** The name of a lead. */
export type LeadName = (typeof LEAD_NAMES)[number];

/** The electrodes of every lead on the 12-lead cable (B8-ECG-002); the reference electrode `RL` is in none. */
const ELECTRODES_OF_LEAD: Readonly<Record<LeadName, readonly ElectrodeId[]>> = {
  I: ["RA", "LA"],
  II: ["RA", "LL"],
  III: ["LA", "LL"],
  aVR: ["RA", "LA", "LL"],
  aVL: ["RA", "LA", "LL"],
  aVF: ["RA", "LA", "LL"],
  V1: ["RA", "LA", "LL", "V1"],
  V2: ["RA", "LA", "LL", "V2"],
  V3: ["RA", "LA", "LL", "V3"],
  V4: ["RA", "LA", "LL", "V4"],
  V5: ["RA", "LA", "LL", "V5"],
  V6: ["RA", "LA", "LL", "V6"],
};

/** On the 5-wire cable the Va lead `V1` is made from the single chest electrode `V` (B8-ECG-001). */
const FIVE_WIRE_V1: readonly ElectrodeId[] = ["RA", "LA", "LL", "V"];

/**
 * The leads the lead set offers in the order of B8-ECG-001: `none` none, `limb3` `I`, `II`, `III`,
 * `limb5` the six limb leads and `V1`, `twelveLead` the six limb leads and `V1` to `V6`.
 *
 * @param set - The cable on the patient.
 * @returns The leads.
 */
export function offeredLeadsOf(set: EcgLeadSet): readonly LeadName[] {
  switch (set) {
    case "none":
      return [];
    case "limb3":
      return ["I", "II", "III"];
    case "limb5":
      return [...LIMB_LEAD_NAMES, "V1"];
    case "twelveLead":
      return LEAD_NAMES;
  }
}

/**
 * The electrodes a lead is made from on a lead set (B8-ECG-002): none for a lead the set does not
 * offer.
 *
 * @param set - The cable on the patient.
 * @param lead - The lead.
 * @returns The electrodes; empty when the set does not offer the lead.
 */
export function electrodesOfLead(set: EcgLeadSet, lead: LeadName): readonly ElectrodeId[] {
  if (!offeredLeadsOf(set).includes(lead)) {
    return [];
  }
  return set === "limb5" && lead === "V1" ? FIVE_WIRE_V1 : entryOf(ELECTRODES_OF_LEAD, lead);
}

/** The electrodes of each cable, in the order of B8-ECG-041 (`RA`, `LA`, `LL`, `RL`, `V`, `V1` to `V6`). */
const ELECTRODES_OF_SET: Readonly<Record<EcgLeadSet, readonly ElectrodeId[]>> = {
  none: [],
  limb3: ["RA", "LA", "LL"],
  limb5: ["RA", "LA", "LL", "RL", "V"],
  twelveLead: ["RA", "LA", "LL", "RL", "V1", "V2", "V3", "V4", "V5", "V6"],
};

/**
 * The electrodes of a cable in the order of B8-ECG-041: the first one that is off gives the text.
 *
 * @param set - The cable on the patient.
 * @returns The electrodes.
 */
export function electrodesOfSet(set: EcgLeadSet): readonly ElectrodeId[] {
  const { [set]: electrodes } = ELECTRODES_OF_SET;
  return electrodes;
}

/** One entry per lead for the control panel; `V1` is the lead of the 12-lead cable. */
const LEAD_TABLE: readonly EcgLeadElectrodes[] = LEAD_NAMES.map((lead) => ({
  lead,
  electrodes: electrodesOfLead("twelveLead", lead),
}));

/**
 * The ECG leads MonitorB8 offers per lead set and the electrodes of each lead, from the same
 * functions the channels use, for the leads tile and dialog of the control panel (B8-ECG-001,
 * B8-ECG-002).
 */
export const monitorB8EcgLeads: EcgLeadsDescription = {
  offeredLeads: {
    none: offeredLeadsOf("none"),
    limb3: offeredLeadsOf("limb3"),
    limb5: offeredLeadsOf("limb5"),
    twelveLead: offeredLeadsOf("twelveLead"),
  },
  electrodesOfLeads: LEAD_TABLE,
};
