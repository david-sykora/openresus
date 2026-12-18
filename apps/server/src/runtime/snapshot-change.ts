import type { PatientSnapshot } from "@openresus/protocol";

/** Displayed content of the snapshots seen so far; the runtime compares each new snapshot with the last published one at 4 Hz. */
const CONTENT_OF = new WeakMap<PatientSnapshot, string>();

/** What a client displays of a snapshot: everything except `seq` and the time of the evaluation. */
function displayedContent(snapshot: PatientSnapshot): string {
  const known = CONTENT_OF.get(snapshot);
  if (known !== undefined) {
    return known;
  }
  const content = JSON.stringify([
    snapshot.rhythm,
    snapshot.vitals,
    snapshot.attachments,
    snapshot.flags,
    snapshot.pacingResponse,
    snapshot.ecgPathology,
    snapshot.respiration,
    snapshot.hemodynamics,
  ]);
  CONTENT_OF.set(snapshot, content);
  return content;
}

/**
 * Tells whether a snapshot shows anything different from an earlier one. The
 * snapshots are already rounded to what a device displays, so equal values are
 * equal as written; `seq` and `sessionTimeMs` are not compared.
 *
 * @param previous - The snapshot clients have.
 * @param next - The snapshot that might replace it.
 * @returns `true` when a rhythm, vital, attachment, flag, pacing, ECG pathology, breathing or hemodynamic value differs.
 */
export function hasDisplayChanged(previous: PatientSnapshot, next: PatientSnapshot): boolean {
  return displayedContent(previous) !== displayedContent(next);
}
