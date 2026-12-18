import type { EcgLeadElectrodes, EcgLeadsDescription } from "@openresus/device-sdk";
import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { leadElectrodes, leadList } from "./monitoring/leads.js";

import type { Ch1Source } from "./monitoring/leads.js";

/**
 * The ECG leads the `Lead` menu offers for a cable, without `Paddles` (which is not an ECG lead)
 * and without the combined entry (L15-ECG-012).
 */
function offeredLeads(set: EcgLeadSet): readonly Ch1Source[] {
  return leadList(set).flatMap((entry) =>
    entry.kind === "source" && entry.source !== "paddles" ? [entry.source] : [],
  );
}

/** The leads of the longest cable, which offers all the others (L15-ECG-012). */
const ALL_LEADS: readonly Ch1Source[] = offeredLeads("twelveLead");

/**
 * The electrodes of a lead on the 5-wire and on the 12-lead cable, each once: `V1` lists `RA`, `LA`,
 * `LL`, `V` and `V1` (L15-ECG-015); the control panel filters by the leads the cable offers.
 */
function electrodesOfLead(lead: Ch1Source): readonly ElectrodeId[] {
  return [...new Set([...leadElectrodes(lead, "limb5"), ...leadElectrodes(lead, "twelveLead")])];
}

/** The electrodes of every offered lead (L15-ECG-001, L15-ECG-015). */
const ELECTRODES_OF_LEADS: readonly EcgLeadElectrodes[] = ALL_LEADS.map((lead) => ({
  lead,
  electrodes: electrodesOfLead(lead),
}));

/**
 * The ECG leads MonitorL15 offers per lead set and the electrodes of each lead, for the control
 * panel's ECG dialog (L15-ECG-001, L15-ECG-012). It is derived from the device's own lead table.
 */
export const monitorL15EcgLeads: EcgLeadsDescription = {
  offeredLeads: {
    none: offeredLeads("none"),
    limb3: offeredLeads("limb3"),
    limb5: offeredLeads("limb5"),
    twelveLead: ALL_LEADS,
  },
  electrodesOfLeads: ELECTRODES_OF_LEADS,
};
