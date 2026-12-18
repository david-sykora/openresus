import type { PatientSnapshot } from "@openresus/protocol";

import type { PatientConditionEvent } from "./events.js";

/** `patient.padsOn` or `patient.padsOff` when the pads changed. */
function padsEvent(
  before: PatientSnapshot | undefined,
  after: PatientSnapshot,
): PatientConditionEvent | undefined {
  const padsBefore = before?.attachments.pads ?? false;
  if (after.attachments.pads === padsBefore) {
    return undefined;
  }
  return { type: after.attachments.pads ? "patient.padsOn" : "patient.padsOff" };
}

/** `patient.cuffOff` when the NIBP cuff came off (NB14). */
function cuffEvent(
  before: PatientSnapshot | undefined,
  after: PatientSnapshot,
): PatientConditionEvent | undefined {
  const cuffBefore = before?.attachments.nibpCuff ?? false;
  return cuffBefore && !after.attachments.nibpCuff ? { type: "patient.cuffOff" } : undefined;
}

/** `patient.motionStart` or `patient.motionStop` when the motion flag changed. */
function motionEvent(
  before: PatientSnapshot | undefined,
  after: PatientSnapshot,
): PatientConditionEvent | undefined {
  const motionBefore = before?.flags.motion ?? false;
  if (after.flags.motion === motionBefore) {
    return undefined;
  }
  return { type: after.flags.motion ? "patient.motionStart" : "patient.motionStop" };
}

/**
 * What changed between two patient snapshots that the regions react to (13-statechart, "Events",
 * the `patient.*` family): the pads on or off, the NIBP cuff coming off and the motion flag. Before
 * the first snapshot the pads and the cuff are off and there is no motion.
 *
 * @param before - The previous snapshot; `undefined` before the first.
 * @param after - The new snapshot.
 * @returns The events to raise, in the order pads, cuff, motion.
 */
export function conditionEventsOf(
  before: PatientSnapshot | undefined,
  after: PatientSnapshot,
): readonly PatientConditionEvent[] {
  return [padsEvent(before, after), cuffEvent(before, after), motionEvent(before, after)].filter(
    (event) => event !== undefined,
  );
}
