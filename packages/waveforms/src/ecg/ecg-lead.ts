import { z } from "zod";

/** The twelve standard ECG leads, limb leads first. */
export const ECG_LEADS = [
  "I",
  "II",
  "III",
  "aVR",
  "aVL",
  "aVF",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
] as const;

/** An ECG lead of the 12-lead ECG. */
export type EcgLead = (typeof ECG_LEADS)[number];

/** Validates a lead name. */
export const EcgLeadSchema = z.enum(ECG_LEADS);

/** The six limb leads. */
export type LimbLead = Extract<EcgLead, "I" | "II" | "III" | "aVR" | "aVL" | "aVF">;

/** The six chest (precordial) leads. */
export type ChestLead = Exclude<EcgLead, LimbLead>;

/** Limb leads, in display order. */
export const LIMB_LEADS: readonly LimbLead[] = ["I", "II", "III", "aVR", "aVL", "aVF"];

/** Chest leads, in display order. */
export const CHEST_LEADS: readonly ChestLead[] = ["V1", "V2", "V3", "V4", "V5", "V6"];

const LIMB_LEAD_SET: ReadonlySet<EcgLead> = new Set<EcgLead>(LIMB_LEADS);

/**
 * Narrows a lead to a limb lead.
 *
 * @param lead - Any lead.
 * @returns `true` for I, II, III, aVR, aVL and aVF.
 */
export function isLimbLead(lead: EcgLead): lead is LimbLead {
  return LIMB_LEAD_SET.has(lead);
}
