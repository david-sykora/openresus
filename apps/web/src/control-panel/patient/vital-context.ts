import type { RhythmSummary } from "@openresus/protocol";

import { RHYTHM_GROUP_BY_ID } from "./rhythm-groups.js";

/**
 * Whether the HR channel shows "by rhythm" and disables its controls (MX-42). True when `rateRange`
 * is null or the rhythm is in the ventricular-fibrillation group.
 *
 * @param rhythms - Catalogue.
 * @param rhythmId - Snapshot rhythm id.
 */
export function hrFollowsRhythm(rhythms: readonly RhythmSummary[], rhythmId: string): boolean {
  const summary = rhythms.find((item) => item.id === rhythmId);
  if (summary === undefined) {
    return false;
  }
  if (summary.rateRange === null) {
    return true;
  }
  return RHYTHM_GROUP_BY_ID[summary.id] === "ventricularFibrillation";
}
