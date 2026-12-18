import type { EcgLeads } from "@openresus/protocol";
import { ECG_LEADS } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { missingElectrodes } from "../monitoring/index.js";

/**
 * The standard leads that are unusable with the connected cable and the electrodes that are off
 * (L15-ECG-015, TL-08): a lead is off while the cable does not carry one of its electrodes or
 * one of them is off; with no cable every lead is off. The therapy electrodes and `Paddles` take no part.
 *
 * @param leads - The connected cable and the electrodes that are off.
 * @returns The unusable leads in the order of the 12-lead ECG.
 */
export function unusableLeads(leads: EcgLeads): readonly EcgLead[] {
  return ECG_LEADS.filter((lead) => missingElectrodes(lead, leads).length > 0);
}
