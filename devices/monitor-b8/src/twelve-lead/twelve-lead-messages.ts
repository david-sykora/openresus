import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import { electrodesOfSet } from "../ecg-lead-table.js";

import type { MessageKey } from "../messages/message-catalogue.js";

/** The cable of a patient that is not there: nothing attached (B8-L12-012). */
const NO_LEADS: EcgLeads = { set: "none", off: [] };

/** The chest electrodes of the 12-lead cable (B8-L12-012). */
const CHEST_ELECTRODES: readonly ElectrodeId[] = ["V1", "V2", "V3", "V4", "V5", "V6"];

/** What the message field reads (B8-L12-012). */
export interface MessageFacts {
  /** The cable and the electrodes that are off; `undefined` before the first patient snapshot. */
  readonly leads: EcgLeads | undefined;
  /** `twelveLead.patientDataRequired` of the settings in force (B8-SET-350). */
  readonly patientDataRequired: boolean;
  /** A sex was confirmed. */
  readonly sexConfirmed: boolean;
  /** The lead set has been complete for less than 10 s (B8-L12-013). */
  readonly collecting: boolean;
}

/**
 * The electrodes of the cable that are off.
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns The electrodes of the cable that `off` names, in the order of B8-ECG-041.
 */
export function electrodesOff(leads: EcgLeads): readonly ElectrodeId[] {
  return electrodesOfSet(leads.set).filter((electrode) => leads.off.includes(electrode));
}

/**
 * Whether the 12-lead cable is on with every electrode: the condition of the 10 s count
 * (B8-L12-013). The cable has the electrodes `RA`, `LA`, `LL`, `RL` and `V1` to `V6`.
 *
 * @param leads - The cable and the electrodes that are off; `undefined` for no patient yet.
 * @returns `true` when the lead set is `twelveLead` and no electrode of it is off.
 */
export function isLeadSetComplete(leads: EcgLeads | undefined): boolean {
  return leads?.set === "twelveLead" && electrodesOff(leads).length === 0;
}

/** The message of the lead set, `undefined` for a complete 12-lead cable (B8-L12-012, OQ-1302). */
function leadMessageOf(leads: EcgLeads): MessageKey | undefined {
  if (leads.set === "none") {
    return "l12CableOff";
  }
  if (leads.set !== "twelveLead") {
    return "l12NoCable";
  }
  const off = electrodesOff(leads);
  if (CHEST_ELECTRODES.every((electrode) => off.includes(electrode))) {
    return "l12VLeadsOff";
  }
  return off.length > 0 ? "l12DiagLeadsNeeded" : undefined;
}

/**
 * The message the view shows: the first that applies, in the order of B8-L12-012 (the place `lead12`
 * of B8-MSG-001): `Cable off`, `No 10 or 6 lead cable`, `V leads off`, `12 diagnostic leads needed`,
 * `Gender is not defined` while the patient data is required and no sex is confirmed, and
 * `Please wait - collecting waveform`.
 *
 * @param facts - The cable, the setting, the confirmed sex and the state of the 10 s count.
 * @returns The key of the message; `undefined` for none.
 */
export function twelveLeadMessageOf(facts: MessageFacts): MessageKey | undefined {
  const lead = leadMessageOf(facts.leads ?? NO_LEADS);
  if (lead !== undefined) {
    return lead;
  }
  if (facts.patientDataRequired && !facts.sexConfirmed) {
    return "l12GenderNotDefined";
  }
  return facts.collecting ? "l12CollectingWave" : undefined;
}
