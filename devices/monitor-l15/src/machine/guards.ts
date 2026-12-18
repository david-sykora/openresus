import {
  chargeStatus,
  failureKey,
  fallbackWell,
  hasUsableCapacity,
  levelStatus,
} from "./battery.js";
import { RESUME_WINDOW_MS } from "./constants.js";

import type { ChargeStatus, LevelKind } from "./battery.js";
import type { MachineContext } from "./context.js";

/** `offFor30s`: the device was off 30 s or longer, or has not been off before (TOP01, TOP02, OQ-175). */
export function offFor30s(context: MachineContext): boolean {
  return (
    context.offSince === undefined ||
    context.wallClock.nowEpochMs() - context.offSince >= RESUME_WINDOW_MS
  );
}

/**
 * `instantStartFresh`: the device was off 30 s or longer, so the pending profile is taken into force,
 * and that profile starts instantly (TOP18, L15-PWR-042).
 */
export function instantStartFresh(context: MachineContext): boolean {
  return offFor30s(context) && context.pendingSetup.simulation.startMode === "instant";
}

/** `instantStartResumed`: the device was off less than 30 s and the profile in force starts instantly (TOP17, L15-PWR-042). */
export function instantStartResumed(context: MachineContext): boolean {
  return !offFor30s(context) && context.setup.simulation.startMode === "instant";
}

/** The setup profile says the self-test passes (`simulation.selfTestResult`, TOP06, TOP07). */
export function selfTestPasses(context: MachineContext): boolean {
  return context.setup.simulation.selfTestResult === "pass";
}

/** A drain rate above 0 is configured (PW06). */
export function drainEnabled(context: MachineContext): boolean {
  return context.drainPercentPerMinute > 0;
}

/** No battery can power the device any longer (PW12). */
export function noUsableCapacity(context: MachineContext): boolean {
  return !hasUsableCapacity(context.wells);
}

/** The battery in use is in the given level class (PW02 to PW05). */
export function levelIs(context: MachineContext, kind: LevelKind): boolean {
  return levelStatus(context.wells, context.auxConnected, context.inUse).kind === kind;
}

/** The battery in use is another well than the one the message names (PW04). */
export function announcedWellChanged(context: MachineContext): boolean {
  return context.inUse !== context.announcedWell;
}

/** The batteries are in the given charge state (PW10, PW11). */
export function chargeIs(context: MachineContext, kind: ChargeStatus["kind"]): boolean {
  return chargeStatus(context.wells, context.auxConnected).kind === kind;
}

/** The faulty wells are not the ones the failure message names (PW10). */
export function chargeFailureChanged(context: MachineContext): boolean {
  const { failedWells } = chargeStatus(context.wells, context.auxConnected);
  return failedWells.length > 0 && failureKey(failedWells) !== context.announcedFailure;
}

/** `cableOk`: the therapy cable is connected and not faulty (13-statechart, named guards). */
export function cableOk(context: MachineContext): boolean {
  return context.cableOk;
}

/** The therapy state is an AED protocol state (`aed.*`, L15-AED-002); the placeholder reads the mode. */
export function aedProtocolState(context: MachineContext): boolean {
  return context.mode === "aed";
}

/** The battery in use must be replaced and the other one can take over (PW04). */
export function otherBatteryTakesOver(context: MachineContext): boolean {
  return (
    levelStatus(context.wells, context.auxConnected, context.inUse).kind === "veryLow" &&
    fallbackWell(context.wells, context.inUse) !== undefined
  );
}

/** The therapy pads are on the patient (the `patient.padsOn` side of the adapter). */
export function padsOn(context: MachineContext): boolean {
  return context.patient?.attachments.pads === true;
}

/**
 * CHARGE is allowed to start a charge: the cable is `cableOk` and the pads are on the patient
 * (TH073, TH104). In Sync mode the rows of a missing ECG source (TH105) are tried before this one.
 */
export function chargeReady(context: MachineContext): boolean {
  return context.cableOk && padsOn(context);
}

/** The cable is `cableOk` and the pads are off the patient (TH074). */
export function cableOkPadsOff(context: MachineContext): boolean {
  return context.cableOk && !padsOn(context);
}

/** The disarm sequence ends with `Connect cable`, and the cable is still not `cableOk` (TH086). */
export function disarmEndsAtConnectCable(context: MachineContext): boolean {
  return context.therapy.afterDisarm === "connectCable" && !context.cableOk;
}

/** The disarm sequence ends with the energy dialog (TH081, TH086). */
export function disarmEndsAtEnergySelect(context: MachineContext): boolean {
  return context.therapy.afterDisarm === "energySelect";
}

/** The device is in Manual mode (`start.manual` was the start mode). */
export function manualMode(context: MachineContext): boolean {
  return context.mode === "manual";
}
