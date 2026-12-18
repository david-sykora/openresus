import type { Attachments, EcgLeads, EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { monitorC3EcgLeads } from "../ecg-lead-table.js";
import { entryOf } from "../lookup.js";

/** The leads a curve field can show, `DE` being the therapy electrodes (C3-ECG-001, C3-ECG-032). */
export const LEAD_IDS = [
  "DE",
  "I",
  "II",
  "III",
  "aVR",
  "aVL",
  "aVF",
  "-aVR",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
] as const;

/** One lead of the monitor. */
export type LeadId = (typeof LEAD_IDS)[number];

/** What the lead row of a curve context menu chooses: the auto lead `Auto II/DE` or one lead. */
export type LeadChoice = "auto" | LeadId;

/** The leads of the 4-pole cable, in menu order (C3-ECG-032). */
const LIMB_LEAD_IDS: readonly LeadId[] = ["I", "II", "III", "aVR", "aVL", "aVF", "-aVR"];

/** The chest leads of the 6-pole cable (C3-ECG-001). */
const CHEST_LEAD_IDS: readonly LeadId[] = ["V1", "V2", "V3", "V4", "V5", "V6"];

/**
 * The lead row of an ECG curve context menu in rotation order, clockwise = down the list: `Auto
 * II/DE`, `Lead DE`, the limb leads, and the chest leads only while the server lead set is
 * `twelveLead` (C3-ECG-032, OQ-592).
 *
 * @param leadSet - The cable on the patient.
 * @returns The choices from top to bottom.
 */
export function leadChoicesOf(leadSet: EcgLeadSet): readonly LeadChoice[] {
  const chest = leadSet === "twelveLead" ? CHEST_LEAD_IDS : [];
  return ["auto", "DE", ...LIMB_LEAD_IDS, ...chest];
}

/**
 * The lead row of a curve field that shows `current`: the list of {@link leadChoicesOf}, and a
 * chest lead that is still shown after the lead set left `twelveLead` stays at the end of it, so
 * that the row shows the current lead and a confirm without rotation keeps it (OQ-718).
 *
 * @param leadSet - The cable on the patient.
 * @param current - The lead the curve field shows now.
 * @returns The choices from top to bottom.
 */
export function leadChoicesShowing(
  leadSet: EcgLeadSet,
  current: LeadChoice,
): readonly LeadChoice[] {
  const choices = leadChoicesOf(leadSet);
  return choices.includes(current) ? choices : [...choices, current];
}

/** The electrodes of the limb and chest leads, from the lead table of the device. */
function electrodesOf(lead: LeadId): readonly ElectrodeId[] {
  return monitorC3EcgLeads.electrodesOfLeads.find((entry) => entry.lead === lead)?.electrodes ?? [];
}

/**
 * Whether a lead delivers a valid ECG (C3-ECG-014): `DE` while the pads are on the patient; a limb
 * lead while its electrodes are on, with either cable; a chest lead while the limb electrodes and
 * its chest electrode are on, with the 6-pole cable (`twelveLead`). One electrode off loses only
 * the leads that use it; the neutral electrode loses none (OQ-584).
 *
 * @param lead - The lead.
 * @param attachments - What is attached to the patient.
 * @returns `true` while the lead is valid.
 */
export function isLeadValid(lead: LeadId, attachments: Attachments): boolean {
  if (lead === "DE") {
    return attachments.pads;
  }
  const { set, off } = attachments.ecgLeads;
  const isChest = CHEST_LEAD_IDS.includes(lead);
  if (set === "none" || (isChest && set !== "twelveLead")) {
    return false;
  }
  return electrodesOf(lead).every((electrode) => !off.includes(electrode));
}

/** The letters of the electrodes by colour code; the single chest electrode `V` has none (C3-ECG-031). */
const ELECTRODE_NAMES: Readonly<
  Record<"code1" | "code2", Readonly<Record<ElectrodeId, string | undefined>>>
> = {
  code1: {
    RA: "R",
    LA: "L",
    LL: "F",
    RL: "N",
    V: undefined,
    V1: "V1",
    V2: "V2",
    V3: "V3",
    V4: "V4",
    V5: "V5",
    V6: "V6",
  },
  code2: {
    RA: "RA",
    LA: "LA",
    LL: "LL",
    RL: "RL",
    V: undefined,
    V1: "V1",
    V2: "V2",
    V3: "V3",
    V4: "V4",
    V5: "V5",
    V6: "V6",
  },
};

/**
 * The names of the electrodes in texts (C3-ECG-031): `code1` gives `R`, `L`, `F`, `N`, `code2` gives
 * `RA`, `LA`, `LL`, `RL`; chest electrodes are always `V1` to `V6`.
 *
 * @param electrode - The server electrode.
 * @param code - The colour code of the setup profile.
 * @returns The letters, or `undefined` for the single chest electrode `V` of the 5-wire cable.
 */
export function electrodeName(electrode: ElectrodeId, code: "code1" | "code2"): string | undefined {
  return entryOf(entryOf(ELECTRODE_NAMES, code), electrode);
}

/**
 * The electrodes of the cable in the order of the texts: `R`, `L`, `F`, `N`, then `V1` to `V6`.
 * The neutral electrode is treated as on with `limb3` (C3-ECG-030).
 */
const CABLE_ELECTRODES: Readonly<Record<EcgLeadSet, readonly ElectrodeId[]>> = {
  none: [],
  limb3: ["RA", "LA", "LL"],
  limb5: ["RA", "LA", "LL", "RL"],
  twelveLead: ["RA", "LA", "LL", "RL", "V1", "V2", "V3", "V4", "V5", "V6"],
};

/**
 * The electrodes of the connected cable that are off the patient. The single chest electrode `V` of
 * the 5-wire cable is ignored (no lead uses it, C3-ECG-030).
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns The electrodes in the order of the texts.
 */
export function offElectrodes(leads: EcgLeads): readonly ElectrodeId[] {
  return entryOf(CABLE_ELECTRODES, leads.set).filter((electrode) => leads.off.includes(electrode));
}

/**
 * Whether the 4-pole cable delivers a valid limb lead (C3-ECG-019: the lead-off texts are armed
 * after it did).
 *
 * @param attachments - What is attached to the patient.
 * @returns `true` while a limb lead is valid.
 */
export function hasValidLimbLead(attachments: Attachments): boolean {
  return LIMB_LEAD_IDS.some((lead) => isLeadValid(lead, attachments));
}

/**
 * Whether the 6-pole cable delivers a valid chest lead (the chest cable was seen, C3-ECG-019).
 *
 * @param attachments - What is attached to the patient.
 * @returns `true` while a chest lead is valid.
 */
export function hasValidChestLead(attachments: Attachments): boolean {
  return CHEST_LEAD_IDS.some((lead) => isLeadValid(lead, attachments));
}
