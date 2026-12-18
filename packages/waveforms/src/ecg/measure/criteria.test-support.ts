import type { EcgLead } from "../ecg-lead.js";
import type { LeadMeasures } from "./beat-measures.test-support.js";

/**
 * The clinical criteria of `docs/architecture/twelve-lead.md` section 1 that the preset tests
 * check: STEMI, ST depression, T inversion and the pathological Q wave, with the
 * contiguity of leads. Values are in millimetres at 10 mm/mV; the reference patient is a man of
 * 40 years or more (the V2-V3 limit is 2 mm).
 */

/** A number for each of the twelve leads. */
export type LeadValues = Readonly<Record<EcgLead, number>>;

/** A lead as it counts in a sequence of contiguous leads: aVR counts inverted (the lead -aVR). */
export interface SequenceLead {
  /** The recorded lead. */
  readonly lead: EcgLead;
  /** 1 for a lead as recorded, -1 for the inverted lead -aVR. */
  readonly sign: 1 | -1;
}

/** Two contiguous leads. */
export interface LeadPair {
  readonly first: EcgLead;
  readonly second: EcgLead;
}

/** The frontal plane in order: aVL, I, -aVR, II, aVF, III. */
export const FRONTAL_SEQUENCE: readonly SequenceLead[] = [
  { lead: "aVL", sign: 1 },
  { lead: "I", sign: 1 },
  { lead: "aVR", sign: -1 },
  { lead: "II", sign: 1 },
  { lead: "aVF", sign: 1 },
  { lead: "III", sign: 1 },
];

/** The horizontal plane in order: V1 to V6. */
export const CHEST_SEQUENCE: readonly SequenceLead[] = [
  { lead: "V1", sign: 1 },
  { lead: "V2", sign: 1 },
  { lead: "V3", sign: 1 },
  { lead: "V4", sign: 1 },
  { lead: "V5", sign: 1 },
  { lead: "V6", sign: 1 },
];

/** ST elevation of a STEMI in millimetres: 1 mm, and 2 mm in V2 and V3. */
const STEMI_LIMIT_MM = 1;
const STEMI_LIMIT_V2_V3_MM = 2;

/** Depth of an ST depression in millimetres. */
const ST_DEPRESSION_MM = 0.5;

/** Depth of an inverted T wave in millimetres. */
const T_INVERSION_MM = 1;

/** Duration of a pathological Q wave in milliseconds, and its depth as a share of R. */
const PATHOLOGICAL_Q_MS = 40;
const PATHOLOGICAL_Q_SHARE = 0.25;

/** Where the ST80 value may lie above the ST at J and still count as horizontal, in millimetres (rounding of the samples). */
const FLAT_SLACK_MM = 1e-6;

function pairsOf(
  sequence: readonly SequenceLead[],
  meets: (node: SequenceLead) => boolean,
): readonly LeadPair[] {
  return sequence.slice(1).flatMap((second, index) => {
    const first = sequence.at(index);
    return first !== undefined && meets(first) && meets(second)
      ? [{ first: first.lead, second: second.lead }]
      : [];
  });
}

function bothPlanes(meets: (node: SequenceLead) => boolean): readonly LeadPair[] {
  return [...pairsOf(FRONTAL_SEQUENCE, meets), ...pairsOf(CHEST_SEQUENCE, meets)];
}

function valueOf(values: LeadValues, node: SequenceLead): number {
  // A destructured computed key is a typed lookup of the twelve leads.
  const { [node.lead]: value } = values;
  return node.sign * value;
}

/**
 * The pairs of contiguous leads that meet the STEMI criteria: ST elevation at J of at least 1 mm
 * in both leads, 2 mm in V2 and V3.
 *
 * @param stJMm - The ST level at J of every lead in millimetres (the total signal).
 * @returns The pairs; empty when the criteria are not met.
 */
export function stemiPairs(stJMm: LeadValues): readonly LeadPair[] {
  return bothPlanes((node) => {
    const limit = node.lead === "V2" || node.lead === "V3" ? STEMI_LIMIT_V2_V3_MM : STEMI_LIMIT_MM;
    return valueOf(stJMm, node) >= limit;
  });
}

/** The ST levels of the beat in millimetres. */
export interface StLevelsMm {
  /** ST at J. */
  readonly stJ: LeadValues;
  /** ST 80 ms after J. */
  readonly st80: LeadValues;
}

/**
 * The pairs of contiguous leads with a horizontal or downsloping ST depression: ST at J of at
 * most -0.5 mm in both and ST80 not above ST at J.
 *
 * @param levels - The ST levels of the total signal.
 * @returns The pairs; empty when the criterion is not met.
 */
export function stDepressionPairs(levels: StLevelsMm): readonly LeadPair[] {
  return bothPlanes((node) => {
    const atJ = valueOf(levels.stJ, node);
    return atJ <= -ST_DEPRESSION_MM && valueOf(levels.st80, node) <= atJ + FLAT_SLACK_MM;
  });
}

/** What the T inversion criterion reads of a lead. */
export interface TInversionInput {
  /** The signed T extreme with the larger magnitude in millimetres. */
  readonly tPeakMm: number;
  /** R of the lead in millimetres. */
  readonly rMm: number;
  /** S of the lead in millimetres (at most 0). */
  readonly sMm: number;
}

/**
 * The pairs of contiguous leads with an inverted T wave: T peak of at most -1 mm in both leads
 * with a dominant R wave (R larger than the magnitude of S).
 *
 * @param inputs - T, R and S of every lead.
 * @returns The pairs; empty when the criterion is not met.
 */
export function tInversionPairs(
  inputs: Readonly<Record<EcgLead, TInversionInput>>,
): readonly LeadPair[] {
  return bothPlanes((node) => {
    // A destructured computed key is a typed lookup of the twelve leads.
    const {
      [node.lead]: { tPeakMm, rMm, sMm },
    } = inputs;
    const rNode = node.sign === 1 ? rMm : -sMm;
    const sNode = node.sign === 1 ? sMm : -rMm;
    return node.sign * tPeakMm <= -T_INVERSION_MM && rNode > Math.abs(sNode);
  });
}

/**
 * Whether the Q wave of a lead is pathological: at least 40 ms long and at least 25 % as deep as
 * the R wave, or a QS complex.
 *
 * @param measures - The measurements of the lead.
 * @returns `true` for a pathological Q wave.
 */
export function isPathologicalQ(measures: Pick<LeadMeasures, "q" | "isQs" | "rMv">): boolean {
  if (measures.isQs) {
    return true;
  }
  const { q } = measures;
  return (
    q !== undefined &&
    q.durationMs >= PATHOLOGICAL_Q_MS &&
    q.depthMv >= PATHOLOGICAL_Q_SHARE * measures.rMv
  );
}
