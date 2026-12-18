import type { ElectrodeId, PatientSnapshot } from "@openresus/protocol";

import {
  TWELVE_LEAD_ACQUIRE_MS,
  TWELVE_LEAD_ANALYZE_MS,
  TWELVE_LEAD_NOISE_CANCEL_MS,
  TWELVE_LEAD_PROMPT_OPEN_MS,
} from "./twelve-lead-constants.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./events.js";

/** The arguments of a guard of the machine that reads the context only. */
interface ContextArgs {
  readonly context: MachineContext;
}

/** The arguments of a guard that reads the event too. */
interface EventArgs extends ContextArgs {
  readonly event: MachineEvent;
}

/** The limb electrodes the 12-lead needs (AQ01, OQ-364). */
const LIMB_ELECTRODES: readonly ElectrodeId[] = ["RA", "LA", "LL"];

/** The chest electrodes of the 12-lead cable (AQ02, OQ-364). */
const CHEST_ELECTRODES: readonly ElectrodeId[] = ["V1", "V2", "V3", "V4", "V5", "V6"];

/** The electrodes of the 12-lead cable whose being off is noise (AQ10, OQ-361); `RL` is the reference (OQ-254). */
const NOISE_ELECTRODES: readonly ElectrodeId[] = [...LIMB_ELECTRODES, ...CHEST_ELECTRODES];

function offElectrodes(patient: PatientSnapshot | undefined): ReadonlySet<ElectrodeId> {
  return new Set(patient?.attachments.ecgLeads.off ?? []);
}

/**
 * AQ01, OQ-364: there is no ECG cable, or `RA`, `LA` and `LL` are all off, so the necessary ECG
 * data are not available.
 *
 * @param context - The machine context.
 * @returns Whether `12-Lead ECG Unavailable` shows.
 */
export function ecgUnavailable(context: MachineContext): boolean {
  const { patient } = context;
  if (
    patient?.attachments.ecgLeads.set === undefined ||
    patient.attachments.ecgLeads.set === "none"
  ) {
    return true;
  }
  const off = offElectrodes(patient);
  return LIMB_ELECTRODES.every((electrode) => off.has(electrode));
}

/**
 * AQ02, OQ-364: the cable is a 3-wire or 5-wire cable, or the chest electrodes `V1` to `V6` of the
 * 12-lead cable are all off. Read after {@link ecgUnavailable}.
 *
 * @param context - The machine context.
 * @returns Whether `Connect Chest Leads` shows.
 */
export function chestLeadsMissing(context: MachineContext): boolean {
  if (cableNotTwelveLead(context)) {
    return true;
  }
  const off = offElectrodes(context.patient);
  return CHEST_ELECTRODES.every((electrode) => off.has(electrode));
}

/**
 * AQ17, OQ-362: the connected ECG cable is no longer the 12-lead cable.
 *
 * @param context - The machine context.
 * @returns Whether a 12-lead that runs must stop.
 */
export function cableNotTwelveLead(context: MachineContext): boolean {
  return context.patient?.attachments.ecgLeads.set !== "twelveLead";
}

/**
 * AQ10, AQ11, OQ-361: a cause of noise is present: the patient moves, electrical noise is on, or
 * an electrode of the 12-lead cable is off.
 *
 * @param context - The machine context.
 * @returns Whether the acquisition pauses.
 */
export function noiseNow(context: MachineContext): boolean {
  const { patient } = context;
  if (patient === undefined) {
    return false;
  }
  if (patient.flags.motion || patient.flags.ecgNoise) {
    return true;
  }
  const off = offElectrodes(patient);
  return NOISE_ELECTRODES.some((electrode) => off.has(electrode));
}

/**
 * The named guards of the acquisition region (13-statechart, region `acquisition`). They only read
 * the context and the event.
 */
export const twelveLeadGuards = {
  /** AQ01 */
  ecgUnavailable: ({ context }: ContextArgs): boolean => ecgUnavailable(context),
  /** AQ02 */
  chestLeadsMissing: ({ context }: ContextArgs): boolean => chestLeadsMissing(context),
  /** AQ04: age and sex are stored in this patient record (OQ-366, OQ-081). */
  patientStored: ({ context }: ContextArgs): boolean => context.twelveLead.stored,
  /** AQ17 */
  cableNotTwelveLead: ({ context }: ContextArgs): boolean => cableNotTwelveLead(context),
  /** AQ10 */
  noiseNow: ({ context }: ContextArgs): boolean => noiseNow(context),
  /** AQ11: the last cause of noise is gone. */
  noNoise: ({ context }: ContextArgs): boolean => !noiseNow(context),
  /** AQ07: the menu that timed out is the age prompt. */
  agePromptTimedOut: ({ event }: EventArgs): boolean =>
    event.type === "ui.menuTimeout" && event.id === "twelveLeadAge",
  /** AQ07: the menu that timed out is the sex prompt. */
  sexPromptTimedOut: ({ event }: EventArgs): boolean =>
    event.type === "ui.menuTimeout" && event.id === "twelveLeadSex",
};

/** The delays of the acquisition region (13-statechart, "Timers"). */
export const twelveLeadDelays = {
  /** AQ03: the age prompt opens this long after the press. */
  twelveLeadPromptOpen: TWELVE_LEAD_PROMPT_OPEN_MS,
  /** AQ09, AQ14: `Acquiring 12-Lead` lasts 11 s. */
  twelveLeadAcquire: TWELVE_LEAD_ACQUIRE_MS,
  /** AQ15: `Analyzing 12-Lead` lasts 1.2 s. */
  twelveLeadAnalyze: TWELVE_LEAD_ANALYZE_MS,
  /** AQ13: noise for 30 s cancels the 12-lead. */
  twelveLeadNoiseCancel: TWELVE_LEAD_NOISE_CANCEL_MS,
};
