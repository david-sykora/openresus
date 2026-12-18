import type { Attachments } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { isLeadValid } from "./ecg-leads.js";

/** The state of the auto lead `Auto II/DE` (13-statechart, region `ecg`, part `auto`). */
export type AutoState = "none" | "de" | "ii" | "lost";

/** The source an auto lead shows, and the one its label names. */
export type AutoSource = "de" | "ii";

/** Which sources deliver a valid ECG now (C3-ECG-014). */
export interface SourceValidity {
  readonly de: boolean;
  readonly ii: boolean;
}

/** What changed on the patient and can move the auto lead (EC03 to EC06, EC26 to EC28). */
export type SourceEvent =
  | "updated"
  | "padsOn"
  | "padsOff"
  | "leadOn"
  | "leadOff"
  | "ecgCableOn"
  | "ecgCableOff"
  | "enterPacer"
  | "pacerStart"
  | "pacerStop";

/**
 * Which of the two sources are valid.
 *
 * @param attachments - What is attached to the patient.
 * @returns The validity of the pads lead `DE` and of lead II.
 */
export function validityOf(attachments: Attachments): SourceValidity {
  return { de: isLeadValid("DE", attachments), ii: isLeadValid("II", attachments) };
}

/**
 * The source the auto lead prefers: `DE`, or lead II in pacer mode and while the pacer is active
 * (C3-ECG-003).
 *
 * @param preferIi - Lead II is preferred.
 * @returns The preferred source.
 */
export function preferredSource(preferIi: boolean): AutoSource {
  return preferIi ? "ii" : "de";
}

function otherOf(source: AutoSource): AutoSource {
  return source === "de" ? "ii" : "de";
}

/**
 * The source the auto lead takes while it has none: since switch-on (`none`) or after a loss
 * (`lost`) it takes the preferred source when that delivers a valid ECG, else the other one
 * (EC01, EC02, EC06).
 *
 * @param validity - Which sources are valid.
 * @param preferIi - Lead II is preferred (pacer mode or active pacer).
 * @returns The source to show, or `undefined` while none is valid.
 */
export function acquiredSource(
  validity: SourceValidity,
  preferIi: boolean,
): AutoSource | undefined {
  const preferred = preferredSource(preferIi);
  if (entryOf(validity, preferred)) {
    return preferred;
  }
  return entryOf(validity, otherOf(preferred)) ? otherOf(preferred) : undefined;
}

/**
 * Whether a change brings the preferred source in: `DE` comes in when the pads are put on (EC03);
 * lead II comes in when an electrode or the cable is put on or the pacer preference starts (pacer
 * mode entered or the pacer started; EC26, EC28). A change that only removes something never does.
 */
function bringsPreferredIn(event: SourceEvent, preferred: AutoSource): boolean {
  if (preferred === "de") {
    return event === "padsOn";
  }
  return (
    event === "leadOn" || event === "ecgCableOn" || event === "enterPacer" || event === "pacerStart"
  );
}

/**
 * The state after a change of the patient while a source is shown. When the shown source is lost
 * the other one takes over if it is valid, else the label stays with the last source and the
 * curve has no signal (EC04, EC05, EC27). While the shown source stays valid it changes only when
 * the preferred source becomes valid, never on the mere connection of a cable (EC03, EC26, EC28,
 * OQ-639).
 *
 * @param shown - The source shown now.
 * @param validity - Which sources are valid now.
 * @param event - What changed.
 * @param preferIi - Lead II is preferred.
 * @returns The new state.
 */
export function stateAfter(
  shown: AutoSource,
  validity: SourceValidity,
  event: SourceEvent,
  preferIi: boolean,
): AutoSource | "lost" {
  if (!entryOf(validity, shown)) {
    return entryOf(validity, otherOf(shown)) ? otherOf(shown) : "lost";
  }
  const preferred = preferredSource(preferIi);
  return shown !== preferred && entryOf(validity, preferred) && bringsPreferredIn(event, preferred)
    ? preferred
    : shown;
}
