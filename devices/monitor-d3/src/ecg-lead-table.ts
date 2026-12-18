import type { EcgLeadElectrodes, EcgLeadsDescription } from "@openresus/device-sdk";
import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";
import type { EcgLead } from "@openresus/waveforms";

import { entryOf } from "./lookup.js";

/** The cable leads of the device in the order of D3-ECG-002 and D3-ECG-006. */
export const LEAD_NAMES = ["I", "II", "III", "aVR", "aVL", "aVF", "V"] as const;

/** The name of a cable lead. */
export type LeadName = (typeof LEAD_NAMES)[number];

/** The `Lead Set` setting (D3-ECG-002): the cable the device is set up for. */
export type LeadSetting = "threeLead" | "fiveLead";

/** The leads a three-lead cable offers (D3-ECG-002). */
const THREE_LEADS: readonly LeadName[] = ["I", "II", "III"];

/** The electrodes of each lead as the device names them (D3-ECG-004); `RL` is in no lead. */
const ELECTRODES_OF_LEAD: Readonly<Record<LeadName, readonly ElectrodeId[]>> = {
  I: ["RA", "LA"],
  II: ["RA", "LL"],
  III: ["LA", "LL"],
  aVR: ["RA", "LA", "LL"],
  aVL: ["RA", "LA", "LL"],
  aVF: ["RA", "LA", "LL"],
  V: ["RA", "LA", "LL", "V"],
};

/** The waveform engine's lead of each device lead: `V` is the chest lead `V1` (D3-ECG-003). */
const WAVEFORM_LEAD: Readonly<Record<LeadName, EcgLead>> = {
  I: "I",
  II: "II",
  III: "III",
  aVR: "aVR",
  aVL: "aVL",
  aVF: "aVF",
  V: "V1",
};

/**
 * The leads of the `Lead Set` setting (D3-ECG-002).
 *
 * @param setting - The setting.
 * @returns `I`, `II`, `III` for `threeLead`, all seven leads for `fiveLead`.
 */
export function leadsOfSetting(setting: LeadSetting): readonly LeadName[] {
  return setting === "threeLead" ? THREE_LEADS : LEAD_NAMES;
}

/**
 * The electrodes a `Lead Set` uses (D3-ECG-003): `RA`, `LA`, `LL`, and with five leads `RL` and `V`.
 *
 * @param setting - The setting.
 * @returns The electrodes in the order of the lead-off texts.
 */
export function electrodesOfSetting(setting: LeadSetting): readonly ElectrodeId[] {
  return setting === "threeLead" ? ["RA", "LA", "LL"] : ["RA", "LA", "LL", "RL", "V"];
}

/**
 * The electrodes a lead is made from (D3-ECG-004).
 *
 * @param lead - The lead.
 * @returns The electrodes; `RL` is never in the list.
 */
export function electrodesOfLead(lead: LeadName): readonly ElectrodeId[] {
  return entryOf(ELECTRODES_OF_LEAD, lead);
}

/**
 * The lead the waveform engine draws for a device lead (D3-ECG-003: `V1` stands for `V`).
 *
 * @param lead - The lead.
 * @returns The engine lead.
 */
export function waveformLeadOf(lead: LeadName): EcgLead {
  return entryOf(WAVEFORM_LEAD, lead);
}

/**
 * The electrodes the server cable supplies, in the names of the device (D3-ECG-003): `limb3` `RA`,
 * `LA`, `LL`; `limb5` and `twelveLead` also `RL` and the chest electrode, which the 12-lead cable
 * calls `V1`.
 *
 * @param set - The cable the server says is on the patient.
 * @returns The supplied electrodes.
 */
export function suppliedElectrodesOf(set: EcgLeadSet): readonly ElectrodeId[] {
  switch (set) {
    case "none":
      return [];
    case "limb3":
      return ["RA", "LA", "LL"];
    case "limb5":
      return ["RA", "LA", "LL", "RL", "V"];
    case "twelveLead":
      return ["RA", "LA", "LL", "RL", "V1"];
  }
}

/**
 * The leads the server cable offers (EL-01): `none` none, `limb3` `I`, `II`, `III`, `limb5` and
 * `twelveLead` the seven leads of D3-ECG-002.
 *
 * @param set - The cable.
 * @returns The leads.
 */
export function offeredLeadsOf(set: EcgLeadSet): readonly LeadName[] {
  switch (set) {
    case "none":
      return [];
    case "limb3":
      return THREE_LEADS;
    case "limb5":
    case "twelveLead":
      return LEAD_NAMES;
  }
}

/** One entry per lead for the control panel; the chest lead of the 12-lead cable is the electrode `V1` (D3-ECG-003). */
const LEAD_TABLE: readonly EcgLeadElectrodes[] = LEAD_NAMES.map((lead) => ({
  lead,
  electrodes: lead === "V" ? [...electrodesOfLead(lead), "V1"] : electrodesOfLead(lead),
}));

/**
 * The ECG leads MonitorD3 offers per cable of the server and the electrodes of each lead, from the
 * same functions the channels use, for the leads tile and dialog of the control panel (EL-01,
 * D3-ECG-002 to D3-ECG-004). The lead `V` lists the electrode `V1` too: the 12-lead cable supplies
 * its chest electrode under that name.
 */
export const monitorD3EcgLeads: EcgLeadsDescription = {
  offeredLeads: {
    none: offeredLeadsOf("none"),
    limb3: offeredLeadsOf("limb3"),
    limb5: offeredLeadsOf("limb5"),
    twelveLead: offeredLeadsOf("twelveLead"),
  },
  electrodesOfLeads: LEAD_TABLE,
};
