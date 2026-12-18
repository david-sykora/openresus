import { RhythmIdSchema } from "@openresus/protocol";
import type { RhythmId, RhythmSummary } from "@openresus/protocol";

/**
 * Control-panel groups of the rhythm catalogue. Every selectable catalogue rhythm must appear here.
 */
export type RhythmGroupId =
  | "sinus"
  | "supraventricular"
  | "junctional"
  | "ventricular"
  | "ventricularFibrillation"
  | "conductionBlocks"
  | "withoutOutput";

/** One rhythm together with its group. */
export interface GroupedRhythm {
  readonly rhythm: RhythmSummary;
  readonly group: RhythmGroupId;
}

/** Groups in display order. */
export const RHYTHM_GROUP_ORDER: readonly RhythmGroupId[] = [
  "sinus",
  "supraventricular",
  "junctional",
  "ventricular",
  "ventricularFibrillation",
  "conductionBlocks",
  "withoutOutput",
] as const;

/**
 * Map from rhythm id to group. A catalogue rhythm missing from this map fails {@link
 * assertEveryRhythmGrouped}.
 */
export const RHYTHM_GROUP_BY_ID: Readonly<Record<string, RhythmGroupId>> = {
  sinus: "sinus",
  "sinus-bradycardia": "sinus",
  "sinus-tachycardia": "sinus",
  "atrial-fibrillation": "supraventricular",
  "atrial-flutter": "supraventricular",
  svt: "supraventricular",
  junctional: "junctional",
  "vt-pulse": "ventricular",
  "vt-pulseless": "ventricular",
  "polymorphic-vt": "ventricular",
  idioventricular: "ventricular",
  vf: "ventricularFibrillation",
  "vf-coarse": "ventricularFibrillation",
  "vf-fine": "ventricularFibrillation",
  "bundle-branch-block": "conductionBlocks",
  "right-bundle-branch-block": "conductionBlocks",
  "av-block-1": "conductionBlocks",
  "av-block-2-mobitz-1": "conductionBlocks",
  "av-block-2-mobitz-2": "conductionBlocks",
  "av-block-3": "conductionBlocks",
  asystole: "withoutOutput",
  pea: "withoutOutput",
};

/** Quick-rhythm buttons of the run screen, in grid order. */
export const QUICK_RHYTHM_IDS: readonly RhythmId[] = [
  RhythmIdSchema.parse("sinus"),
  RhythmIdSchema.parse("sinus-tachycardia"),
  RhythmIdSchema.parse("vf-coarse"),
  RhythmIdSchema.parse("vf-fine"),
  RhythmIdSchema.parse("vt-pulseless"),
  RhythmIdSchema.parse("asystole"),
];

/**
 * Throws when a catalogue rhythm has no group, so a new rhythm is placed deliberately.
 *
 * @param rhythms - The selectable catalogue from `GET /api/rhythms`.
 */
export function assertEveryRhythmGrouped(rhythms: readonly RhythmSummary[]): void {
  for (const rhythm of rhythms) {
    if (RHYTHM_GROUP_BY_ID[rhythm.id] === undefined) {
      throw new Error(`Rhythm ${rhythm.id} has no control-panel group`);
    }
  }
}

/**
 * Groups the catalogue in section order. Rhythms without a group are omitted
 * after {@link assertEveryRhythmGrouped} has been called in tests.
 *
 * @param rhythms - Selectable rhythms.
 * @returns Grouped entries in catalogue order within each group.
 */
export function groupRhythms(rhythms: readonly RhythmSummary[]): readonly GroupedRhythm[] {
  const grouped: GroupedRhythm[] = [];
  for (const group of RHYTHM_GROUP_ORDER) {
    for (const rhythm of rhythms) {
      if (RHYTHM_GROUP_BY_ID[rhythm.id] === group) {
        grouped.push({ rhythm, group });
      }
    }
  }
  return grouped;
}

/**
 * Quick rhythms that exist in the catalogue. A missing id is not shown.
 *
 * @param rhythms - Selectable catalogue.
 */
export function quickRhythmsOf(rhythms: readonly RhythmSummary[]): readonly RhythmSummary[] {
  const byId = new Map(rhythms.map((rhythm) => [rhythm.id, rhythm] as const));
  const found: RhythmSummary[] = [];
  for (const id of QUICK_RHYTHM_IDS) {
    const rhythm = byId.get(id);
    if (rhythm !== undefined) {
      found.push(rhythm);
    }
  }
  return found;
}
