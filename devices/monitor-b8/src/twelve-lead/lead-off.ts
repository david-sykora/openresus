import type { EcgLeads } from "@openresus/protocol";
import { ECG_LEADS } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { isLeadValid } from "../monitoring/ecg-leads.js";

/**
 * The standard leads of the record that are not usable (B8-L12-010, B8-ECG-002): a lead that the
 * cable does not offer, or one of whose electrodes is off. The single chest electrode `V` of the
 * 5-wire cable belongs to no standard chest lead of the record, so `V1` is off on `limb5` although
 * the monitor offers its Va lead there (OQ-1487). With no cable every lead is off.
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns The leads in the order of the 12-lead ECG.
 */
export function unusableLeads(leads: EcgLeads): readonly EcgLead[] {
  return ECG_LEADS.filter(
    (lead) => !isLeadValid(leads, lead) || (leads.set === "limb5" && lead === "V1"),
  );
}
