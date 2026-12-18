import type { EcgLeadsDescription } from "@openresus/device-sdk";
import type { EcgLeadSet, EcgLeads, ElectrodeId } from "@openresus/protocol";

/** Electrodes of a 3-wire limb cable (protocol attachments comments). */
const LIMB3: readonly ElectrodeId[] = ["RA", "LA", "LL"];

/** Electrodes of a 5-wire limb cable. */
const LIMB5: readonly ElectrodeId[] = ["RA", "LA", "RL", "LL", "V"];

/** Electrodes of a 12-lead cable. */
const TWELVE: readonly ElectrodeId[] = ["RA", "LA", "RL", "LL", "V1", "V2", "V3", "V4", "V5", "V6"];

/**
 * Electrodes that belong to a cable. `none` has none (DV-03).
 *
 * @param set - Connected cable.
 */
export function electrodesOfCable(set: EcgLeadSet): readonly ElectrodeId[] {
  switch (set) {
    case "none":
      return [];
    case "limb3":
      return LIMB3;
    case "limb5":
      return LIMB5;
    case "twelveLead":
      return TWELVE;
    default: {
      const unexpected: never = set;
      return unexpected;
    }
  }
}

/**
 * Builds an `ecgLeads` value with a cable and optional off electrodes limited
 * to that cable (DV-03, DV-06).
 *
 * @param set - Cable.
 * @param off - Requested off electrodes.
 */
export function ecgLeadsValue(set: EcgLeadSet, off: readonly ElectrodeId[]): EcgLeads {
  if (set === "none") {
    return { set, off: [] };
  }
  const allowed = new Set(electrodesOfCable(set));
  return { set, off: off.filter((electrode) => allowed.has(electrode)) };
}

/** Where an electrode sits on the patient (EL-05). */
export type ElectrodeGroup = "limb" | "chest";

/** The electrodes of a cable split by group, in cable order (EL-05). */
export interface ElectrodeGroups {
  readonly limb: readonly ElectrodeId[];
  readonly chest: readonly ElectrodeId[];
}

/** What the hint line says about an electrode; `leads` is filled for `limb` only (EL-07). */
export interface ElectrodeHint {
  readonly kind: "default" | "limb" | "reference" | "chest";
  /** Names of the leads the electrode takes part in, as the model's lead description gives them. */
  readonly leads: readonly string[];
}

const CHEST: readonly ElectrodeId[] = ["V", "V1", "V2", "V3", "V4", "V5", "V6"];

/**
 * Group of an electrode: RA, LA, RL, LL limb; V, V1..V6 chest (EL-05).
 *
 * @param electrode - Protocol electrode id.
 */
export function electrodeGroupOf(electrode: ElectrodeId): ElectrodeGroup {
  return CHEST.includes(electrode) ? "chest" : "limb";
}

/**
 * Electrodes of a cable by group, in cable order (EL-05).
 *
 * @param set - Cable.
 */
export function electrodeGroupsOf(set: EcgLeadSet): ElectrodeGroups {
  const all = electrodesOfCable(set);
  return {
    limb: all.filter((electrode) => electrodeGroupOf(electrode) === "limb"),
    chest: all.filter((electrode) => electrodeGroupOf(electrode) === "chest"),
  };
}

/**
 * Shown name of an electrode: the 5-wire chest electrode `V` reads `V1` (EL-02, L15-ECG-001).
 *
 * @param electrode - Protocol electrode id.
 */
export function electrodeLabelOf(electrode: ElectrodeId): string {
  return electrode === "V" ? "V1" : electrode;
}

/**
 * Joins items with ", " and the conjunction before the last item (EL-07).
 *
 * @param items - Items to join.
 * @param conjunction - Translated "and".
 */
export function joinWithConjunction(items: readonly string[], conjunction: string): string {
  const last = items.at(-1);
  if (last === undefined || items.length === 1) {
    return last ?? "";
  }
  return `${items.slice(0, -1).join(", ")} ${conjunction} ${last}`;
}

/**
 * What the hint line says for an electrode of the form's cable (EL-07). The leads come from the
 * lead description of the shown device's model; a model without one explains no leads and the
 * default text stays.
 *
 * @param electrode - Electrode, or `undefined` for the default text.
 * @param set - Cable of the form.
 * @param description - The `ecgLeads` of the model's definition.
 */
export function electrodeHintOf(
  electrode: ElectrodeId | undefined,
  set: EcgLeadSet,
  description: EcgLeadsDescription | undefined,
): ElectrodeHint {
  if (electrode === undefined) {
    return { kind: "default", leads: [] };
  }
  if (electrodeGroupOf(electrode) === "chest") {
    return { kind: "chest", leads: [] };
  }
  if (electrode === "RL") {
    return { kind: "reference", leads: [] };
  }
  if (description === undefined) {
    return { kind: "default", leads: [] };
  }
  const offered = new Map(Object.entries(description.offeredLeads)).get(set) ?? [];
  const leads = description.electrodesOfLeads
    .filter((entry) => offered.includes(entry.lead) && entry.electrodes.includes(electrode))
    .map((entry) => entry.lead);
  return { kind: "limb", leads };
}

/**
 * Whether two values are the same cable with the same off electrodes of it, order ignored (EL-09).
 *
 * @param a - One value.
 * @param b - The other value.
 */
export function ecgLeadsEqual(a: EcgLeads, b: EcgLeads): boolean {
  const left = ecgLeadsValue(a.set, a.off);
  const right = ecgLeadsValue(b.set, b.off);
  return (
    left.set === right.set &&
    left.off.length === right.off.length &&
    left.off.every((electrode) => right.off.includes(electrode))
  );
}
