import type { EcgLeadElectrodes, EcgLeadsDescription } from "@openresus/device-sdk";
import type { ElectrodeId } from "@openresus/protocol";

/**
 * The leads of the 4-pole ECG cable, in the order of the curve context menu without `Auto II/DE`
 * and `Lead DE` (C3-ECG-032), and the electrodes each is made from (C3-ECG-014, C3-ECG-030):
 * `R` is `RA`, `L` is `LA` and `F` is `LL`. The neutral electrode `N` (`RL`) is the reference and
 * is not listed.
 */
const LIMB_LEADS: readonly EcgLeadElectrodes[] = [
  { lead: "I", electrodes: ["RA", "LA"] },
  { lead: "II", electrodes: ["RA", "LL"] },
  { lead: "III", electrodes: ["LA", "LL"] },
  { lead: "aVR", electrodes: ["RA", "LA", "LL"] },
  { lead: "aVL", electrodes: ["RA", "LA", "LL"] },
  { lead: "aVF", electrodes: ["RA", "LA", "LL"] },
  { lead: "-aVR", electrodes: ["RA", "LA", "LL"] },
];

/** The chest electrodes of the 6-pole cable, `C1` to `C6` (C3-ECG-030: `V1` to `V6`). */
const CHEST_ELECTRODES: readonly ElectrodeId[] = ["V1", "V2", "V3", "V4", "V5", "V6"];

/** The chest leads `V1` to `V6`: the limb electrodes `R`, `L`, `F` and one chest electrode (C3-ECG-014). */
const CHEST_LEADS: readonly EcgLeadElectrodes[] = CHEST_ELECTRODES.map((electrode) => ({
  lead: electrode,
  electrodes: ["RA", "LA", "LL", electrode],
}));

/**
 * The ECG leads MonitorC3 offers per lead set and the electrodes of each lead, for the control
 * panel's ECG dialog (C3-ECG-001, C3-ECG-030, C3-ECG-032). Every lead set offers the limb leads; the
 * chest leads come with the lead set `twelveLead` only. `DE` (the therapy electrodes) is made from
 * no ECG electrode and is not listed.
 */
export const monitorC3EcgLeads: EcgLeadsDescription = {
  offeredLeads: {
    none: LIMB_LEADS.map((entry) => entry.lead),
    limb3: LIMB_LEADS.map((entry) => entry.lead),
    limb5: LIMB_LEADS.map((entry) => entry.lead),
    twelveLead: [...LIMB_LEADS, ...CHEST_LEADS].map((entry) => entry.lead),
  },
  electrodesOfLeads: [...LIMB_LEADS, ...CHEST_LEADS],
};
