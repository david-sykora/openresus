import type { EcgLeads, EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import type { EcgLead } from "../setup-values.js";

/**
 * Sources, leads and sizes of channel 1 (L15-ECG-001, L15-ECG-003, L15-ECG-012):
 * pure tables and rules; the machine only applies them.
 */

/** What channel 1 shows: the therapy electrodes (`paddles`) or an ECG lead. */
export type Ch1Source = "paddles" | EcgLead;

/** An entry of the `Lead` menu: a source, or the combined entry `II, ---, CO2` (OQ-154). */
export type LeadEntry = LeadSourceEntry | LeadComboEntry;

/** An entry that selects the source of channel 1. */
export interface LeadSourceEntry {
  readonly kind: "source";
  readonly source: Ch1Source;
}

/** The entry `II, ---, CO2`: channel 1 `II`, channel 2 none, channel 3 the CO2 waveform (EC06, OQ-154). */
export interface LeadComboEntry {
  readonly kind: "combo";
}

/** The ECG sizes in cm/mV, ascending (L15-ECG-003). */
export const LEAD_SIZES: readonly number[] = [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4];

/** Index of the default size `x1.0` in {@link LEAD_SIZES}. */
export const DEFAULT_SIZE_INDEX = 2;

/** The lead of channel 1 that a power on without a setup choice starts with; the profile decides (L15-SET-070). */
export const FALLBACK_LIMB_LEAD: EcgLead = "II";

const COMBO_ENTRY: LeadComboEntry = { kind: "combo" };
const SOURCE_ENTRY_ORDER: readonly Ch1Source[] = ["paddles", "I", "II", "III", "aVR", "aVL", "aVF"];
const SHORT_CABLE_ENTRY_ORDER: readonly Ch1Source[] = ["paddles", "I", "II", "III"];

/** The chest leads of the 5-wire cable: the single chest electrode gives `V1` (L15-ECG-001). */
const FIVE_WIRE_CHEST_LEADS: readonly Ch1Source[] = ["V1"];

/** The chest leads of the 12-lead cable (L15-ECG-001). */
const TWELVE_LEAD_CHEST_LEADS: readonly Ch1Source[] = ["V1", "V2", "V3", "V4", "V5", "V6"];

/** The electrodes of `Paddles` and of the limb leads; `RL` is the reference and is not listed (OQ-254). */
const LIMB_ELECTRODES: ReadonlyMap<Ch1Source, readonly ElectrodeId[]> = new Map<
  Ch1Source,
  readonly ElectrodeId[]
>([
  ["paddles", []],
  ["I", ["RA", "LA"]],
  ["II", ["RA", "LL"]],
  ["III", ["LA", "LL"]],
  ["aVR", ["RA", "LA", "LL"]],
  ["aVL", ["RA", "LA", "LL"]],
  ["aVF", ["RA", "LA", "LL"]],
]);

/** The chest electrode of each chest lead on the 12-lead cable (L15-ECG-015). */
const CHEST_ELECTRODES: ReadonlyMap<Ch1Source, ElectrodeId> = new Map<Ch1Source, ElectrodeId>([
  ["V1", "V1"],
  ["V2", "V2"],
  ["V3", "V3"],
  ["V4", "V4"],
  ["V5", "V5"],
  ["V6", "V6"],
]);

/** The base of every chest lead: the three limb electrodes. */
const CHEST_BASE_ELECTRODES: readonly ElectrodeId[] = ["RA", "LA", "LL"];

/** The electrodes each cable carries, `RL` included (the control panel's cable table). */
const CABLE_ELECTRODES: ReadonlyMap<EcgLeadSet, readonly ElectrodeId[]> = new Map<
  EcgLeadSet,
  readonly ElectrodeId[]
>([
  ["none", []],
  ["limb3", ["RA", "LA", "LL"]],
  ["limb5", ["RA", "LA", "RL", "LL", "V"]],
  ["twelveLead", ["RA", "LA", "RL", "LL", "V1", "V2", "V3", "V4", "V5", "V6"]],
]);

/**
 * The text of the size in the lead label and the `Size` menu (L15-ECG-003, L15-ECG-014).
 *
 * @param index - An index into {@link LEAD_SIZES}.
 * @returns `0.25` for the smallest size, else one decimal (`1.0`, `2.5`).
 */
export function sizeText(index: number): string {
  const size = LEAD_SIZES.at(clampSizeIndex(index)) ?? 1;
  return size === 0.25 ? "0.25" : size.toFixed(1);
}

/**
 * Keeps a size index inside the list: no wrap (EC08, EC09).
 *
 * @param index - Any index.
 * @returns The nearest valid index.
 */
export function clampSizeIndex(index: number): number {
  return Math.min(LEAD_SIZES.length - 1, Math.max(0, index));
}

/**
 * The size in cm/mV of an index.
 *
 * @param index - An index into {@link LEAD_SIZES}.
 * @returns The size; 1 for an index outside the list.
 */
export function sizeFactor(index: number): number {
  return LEAD_SIZES.at(clampSizeIndex(index)) ?? 1;
}

function chestLeadsOf(set: EcgLeadSet): readonly Ch1Source[] {
  if (set === "twelveLead") {
    return TWELVE_LEAD_CHEST_LEADS;
  }
  return set === "limb5" ? FIVE_WIRE_CHEST_LEADS : [];
}

/**
 * The leads the `Lead` menu offers for the connected cable (L15-ECG-012, OQ-154, OQ-272).
 *
 * @param set - The ECG cable: a 3-wire cable or the therapy electrodes alone give `Paddles, I, II, III`
 * and the combined entry; the 5-wire cable adds `aVR, aVL, aVF` and `V1`, the 12-lead cable `aVR, aVL, aVF`
 * and `V1` to `V6`, after `aVF` and before the combined entry, also while their electrodes are off.
 * @returns The entries in menu order.
 */
export function leadList(set: EcgLeadSet): readonly LeadEntry[] {
  const order =
    set === "none" || set === "limb3"
      ? SHORT_CABLE_ENTRY_ORDER
      : [...SOURCE_ENTRY_ORDER, ...chestLeadsOf(set)];
  return [...order.map((source): LeadEntry => ({ kind: "source", source })), COMBO_ENTRY];
}

/**
 * The source the first LEAD press selects (L15-ECG-002, EC01, EC02).
 *
 * @param source - What channel 1 shows now.
 * @returns `II` for `Paddles`, else `Paddles`.
 */
export function toggledSource(source: Ch1Source): Ch1Source {
  return source === "paddles" ? FALLBACK_LIMB_LEAD : "paddles";
}

/**
 * The electrodes a lead needs on a cable (L15-ECG-015, OQ-254): a limb lead the limb electrodes
 * it is made from, a chest lead `RA`, `LA`, `LL` and its chest electrode. `V1` uses the electrode `V1`
 * of the 12-lead cable and the single chest electrode `V` of every other cable; `V2` to `V6` use
 * the electrode of the same name. `RL` belongs to no lead.
 *
 * @param source - The source of channel 1.
 * @param set - The connected ECG cable.
 * @returns The electrodes; none for `Paddles`.
 */
export function leadElectrodes(source: Ch1Source, set: EcgLeadSet): readonly ElectrodeId[] {
  const limb = LIMB_ELECTRODES.get(source);
  if (limb !== undefined) {
    return limb;
  }
  const chest = CHEST_ELECTRODES.get(source);
  if (chest === undefined) {
    return [];
  }
  return [...CHEST_BASE_ELECTRODES, source === "V1" && set !== "twelveLead" ? "V" : chest];
}

/**
 * The electrodes of a cable (L15-ECG-015): the electrodes of a lead that a cable does not
 * carry count as off.
 *
 * @param set - The connected ECG cable.
 * @returns The electrodes the cable carries, `RL` included; none without a cable.
 */
export function cableElectrodes(set: EcgLeadSet): readonly ElectrodeId[] {
  return CABLE_ELECTRODES.get(set) ?? [];
}

/**
 * The lead the waveform engine draws for a source: `Paddles` is drawn as lead `II` (OQ-255).
 *
 * @param source - The source of channel 1.
 * @returns A lead of the waveform engine.
 */
export function waveformLead(source: Ch1Source): EcgLead {
  return source === "paddles" ? FALLBACK_LIMB_LEAD : source;
}

/**
 * The name of an electrode in the message `<X> Leads Off`: the chest electrode of a 5-wire cable is `V1` (L15-ECG-001).
 *
 * @param electrode - An electrode.
 * @returns The label.
 */
export function electrodeLabel(electrode: ElectrodeId): string {
  return electrode === "V" ? "V1" : electrode;
}

/**
 * The electrodes of a lead that are not usable: those that are off and those the connected cable does
 * not have (L15-ECG-005, OQ-367). With no cable every electrode of the lead is missing.
 *
 * @param source - The source of channel 1 or a lead of the 12-lead ECG.
 * @param leads - The connected cable and the electrodes that are off.
 * @returns The missing electrodes in the order of {@link leadElectrodes}; empty when the lead is usable.
 */
export function missingElectrodes(source: Ch1Source, leads: EcgLeads): readonly ElectrodeId[] {
  const off = new Set(leads.off);
  const carried = new Set(cableElectrodes(leads.set));
  return leadElectrodes(source, leads.set).filter(
    (electrode) => off.has(electrode) || !carried.has(electrode),
  );
}
