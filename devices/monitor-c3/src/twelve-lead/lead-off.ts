import type { Attachments } from "@openresus/protocol";
import { ECG_LEADS } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { isLeadValid } from "../monitoring/ecg-leads.js";

/**
 * The standard leads that are not valid (C3-L12-019, C3-ECG-014, TL-08): a limb lead while its
 * electrodes are not on the cable or are off, a chest lead also without the 6-pole cable (lead set
 * `twelveLead`); with no cable every lead is off. The therapy electrodes take no part.
 *
 * @param attachments - What is attached to the patient.
 * @returns The leads in the order of the 12-lead ECG.
 */
export function unusableLeads(attachments: Attachments): readonly EcgLead[] {
  return ECG_LEADS.filter((lead) => !isLeadValid(lead, attachments));
}
