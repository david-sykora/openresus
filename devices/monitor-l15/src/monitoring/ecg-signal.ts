import type { Attachments, EcgLeads } from "@openresus/protocol";

import { electrodeLabel, missingElectrodes } from "./leads.js";

import type { Ch1Source } from "./leads.js";

/**
 * The state of the signal of channel 1 (13-statechart, ecg region, `signal`):
 * what the source and the attachments of the patient say, without time.
 */

/** The signal is good, or why it is not (L15-ECG-004 to L15-ECG-006). */
export type SignalKind = "ok" | "electrodesOff" | "paddlesOff" | "noLeads";

/** The signal of channel 1 and the labels of the electrodes that are off. */
export interface SignalStatus {
  readonly kind: SignalKind;
  /** The labels (`RA`, `LA`, `LL`, `V1`) of the electrodes of the lead that are off; empty unless `electrodesOff`. */
  readonly offLabels: readonly string[];
}

const OK: SignalStatus = { kind: "ok", offLabels: [] };

/**
 * Works out the signal of channel 1.
 *
 * - `Paddles` without the therapy electrodes on the patient: `paddlesOff` (EC12, L15-ECG-004).
 * - A limb lead with no ECG cable and no electrodes at all: `noLeads` (EC14, L15-ECG-006).
 * - A lead with an electrode of the lead off: `electrodesOff` (EC10, L15-ECG-005). A chest lead whose electrode the
 *   connected cable does not have counts as having it off (OQ-367).
 * - A lead with the therapy electrodes alone and no ECG cable: `ok` (OQ-256), unless the pacer is on: the pads cannot sense the ECG while pacing, so
 *   without an ECG cable the signal is `noLeads` (L15-PAC-012, OQ-186).
 *
 * @param source - What channel 1 shows.
 * @param attachments - What is attached to the patient; `undefined` before the first snapshot,
 * which is the same as nothing attached.
 * @param pacing - The pacer is on.
 * @returns The status.
 */
export function ecgSignal(
  source: Ch1Source,
  attachments: Attachments | undefined,
  pacing = false,
): SignalStatus {
  const pads = attachments?.pads === true;
  if (source === "paddles") {
    return pads ? OK : { kind: "paddlesOff", offLabels: [] };
  }
  return cableSignal(source, attachments, pads && !pacing);
}

/**
 * The signal of an ECG lead (EC10, EC14, OQ-256, OQ-367): with no ECG cable the therapy electrodes
 * give the ECG if they can sense it, else `noLeads`; with a cable the electrodes of the lead decide.
 */
function cableSignal(
  source: Ch1Source,
  attachments: Attachments | undefined,
  padsSenseEcg: boolean,
): SignalStatus {
  const leads: EcgLeads = attachments?.ecgLeads ?? { set: "none", off: [] };
  if (leads.set === "none") {
    return padsSenseEcg ? OK : { kind: "noLeads", offLabels: [] };
  }
  return electrodesOfLead(source, leads);
}

/**
 * `electrodesOff` when an electrode of the lead is off or not on the cable, else `ok` (EC10,
 * L15-ECG-005, OQ-367).
 */
function electrodesOfLead(source: Ch1Source, leads: EcgLeads): SignalStatus {
  const offLabels = missingElectrodes(source, leads).map(electrodeLabel);
  return offLabels.length === 0 ? OK : { kind: "electrodesOff", offLabels };
}
