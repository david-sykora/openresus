import { DEFAULT_DECISION_SETTINGS, decideShock, isShockable } from "../therapy/index.js";
import { nextCompressionCycleEnd } from "./metronome-schedule.js";

import type { MachineContext } from "./context.js";

/**
 * The pure questions the AED and advisory states ask of the context (13-statechart, named guards).
 * The scenario setting for the intermediate rhythms has no source yet, so the default of OQ-040
 * is used (OQ-296).
 */

/** The device is in advisory monitoring (`start.advisory`, TH006). */
export function advisoryMode(context: MachineContext): boolean {
  return context.mode === "advisory";
}

/** The AED protocol was entered from advisory monitoring: LEAD returns to it (TH063, L15-AED-074). */
export function enteredFromAdvisory(context: MachineContext): boolean {
  return context.therapy.enteredFrom === "advisory";
}

/** Motion detection is on and the patient moves: the analysis cannot go on (L15-AED-014, TH031). */
export function motionBlocksAnalysis(context: MachineContext): boolean {
  return (
    context.setup.aed.motionDetection &&
    context.patient?.flags.motion === true &&
    !context.therapy.motionIgnored
  );
}

/** The decision of the analysis now is a shock (`isShockable` or `server.forceDecision shock`, TH034, TH035). */
export function decisionIsShock(context: MachineContext): boolean {
  const { patient } = context;
  if (patient === undefined) {
    return false;
  }
  return decideShock(patient.rhythm, patient, DEFAULT_DECISION_SETTINGS, context.decisionOverride)
    .shock;
}

/** VF/VT surveillance sees a shockable rhythm (`isShockable`, TH010, TH011); an override does not count. */
export function surveillanceSeesShockable(context: MachineContext): boolean {
  const { patient } = context;
  return patient !== undefined && isShockable(patient, DEFAULT_DECISION_SETTINGS);
}

/**
 * The end of the CPR interval: the set time, extended to the end of a compression cycle while the
 * metronome runs (L15-AED-023, OQ-182).
 *
 * @param context - The machine context.
 * @returns The clock time in milliseconds; `undefined` outside a CPR interval.
 */
export function adjustedCprEndMs(context: MachineContext): number | undefined {
  const { cprNominalEndMs } = context.therapy;
  return cprNominalEndMs === undefined
    ? undefined
    : nextCompressionCycleEnd(context, cprNominalEndMs);
}

/** The CPR interval is over: the countdown shows `0:00` (TH048, TH049). */
export function cprIntervalOver(context: MachineContext): boolean {
  const endMs = adjustedCprEndMs(context);
  return endMs !== undefined && context.clock.now() >= endMs;
}
