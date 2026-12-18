import { protocolEnergy } from "./energy.js";

import type { MachineContext } from "./context.js";
import type { ManualDialog, PasscodeDialogState, PulsePrompt } from "./therapy-context.js";

/**
 * The pure rules of the Manual access and of the special setup options of the AED protocol
 * (06-aed, "Switching to Manual mode" and "Special setup options"; 13-statechart, TH051 to TH062,
 * TH120 to TH131). The working defaults the specification leaves open are OQ-048, OQ-049, OQ-050
 * and OQ-309.
 */

/** The shocks of a stack of stacked shocks (L15-AED-054). */
export const STACK_SIZE = 3;

/** The digits of the passcode (L15-SET-030). */
export const PASSCODE_DIGITS = 4;

/** What a request for Manual mode does (L15-AED-061 to L15-AED-064, L15-AED-067). */
export type ManualAccessKind = "direct" | "confirm" | "passcode" | "restricted";

/**
 * What ENERGY SELECT, CHARGE and PACER do in the AED protocol and in advisory monitoring: the
 * manual access of the setup profile, where the `...Once` settings ask only until one request
 * was confirmed since power on.
 *
 * @param context - The machine context.
 * @returns `direct`, `confirm`, `passcode` or `restricted`.
 */
export function manualAccessKind(context: MachineContext): ManualAccessKind {
  const confirmed = context.therapy.manualAccessConfirmed;
  switch (context.setup.manual.manualAccess) {
    case "manualDirect":
    case "aedDirect":
      return "direct";
    case "aedConfirmOnce":
      return confirmed ? "direct" : "confirm";
    case "aedConfirmAlways":
      return "confirm";
    case "aedPasscodeOnce":
      return confirmed ? "direct" : "passcode";
    case "aedPasscodeAlways":
      return "passcode";
    case "aedRestricted":
      return "restricted";
  }
}

/**
 * The Manual energy after the switch from the AED protocol: the entry of an active manual energy
 * protocol, else the pads default energy (TH051, OQ-043).
 *
 * @param context - The machine context.
 * @returns The energy in joules.
 */
export function energyAfterSwitch(context: MachineContext): number {
  return (
    protocolEnergy(context.setup.manual.energyProtocolJ, context.shockCount) ??
    context.setup.manual.padsDefaultEnergyJ
  );
}

/** The passcode dialog of a dialog state, if it is one. */
export function passcodeOf(dialog: ManualDialog | undefined): PasscodeDialogState | undefined {
  return dialog?.kind === "passcode" ? dialog : undefined;
}

/**
 * The code the passcode dialog holds when its active digit is accepted.
 *
 * @param dialog - The passcode dialog.
 * @returns The digits entered so far with the active one, as text.
 */
export function enteredCode(dialog: PasscodeDialogState): string {
  return [...dialog.accepted, dialog.digit].join("");
}

/** The CPR time of the interval that runs, in seconds (L15-SET-036 to L15-SET-040). */
export function cprTimeS(context: MachineContext): number {
  const { aed } = context.setup;
  switch (context.therapy.cprReason) {
    case "initial":
      return aed.initialCprTimeS;
    case "preShock":
      return aed.preShockCprS === "off" ? 0 : aed.preShockCprS;
    case "afterNoShock":
      return aed.cprTimeAfterNoShockS;
    case "afterShock":
    case undefined:
      return aed.cprTimeAfterShockS;
  }
}

/** The decision that is being made is the first of the power on (the initial CPR and the pulse check treat it specially). */
export function firstAnalysis(context: MachineContext): boolean {
  return context.therapy.analysesDecided === 0;
}

/**
 * Initial CPR = analyse first: the first analysis is a normal one, and the CPR it asks for is the
 * initial CPR (L15-AED-051).
 */
export function initialCprAfterAnalysis(context: MachineContext): boolean {
  return (
    context.setup.aed.initialCpr === "analyzeFirst" &&
    firstAnalysis(context) &&
    context.therapy.enteredFrom === "start"
  );
}

/**
 * Pre-shock CPR applies to the shockable decision that is being made (L15-AED-052): the option is
 * on, the decision is not the first one with initial CPR analyse first (that charge runs during
 * the initial CPR), and, with stacked shocks, it is the first of a stack (OQ-309).
 */
export function preShockCprApplies(context: MachineContext): boolean {
  return (
    context.setup.aed.preShockCprS !== "off" &&
    !initialCprAfterAnalysis(context) &&
    context.therapy.stackCount === 0
  );
}

/**
 * Whether the pulse check prompts apply to the CPR interval that follows a decision
 * (L15-AED-053, OQ-309): `always` after a shock and after no shock, `afterEveryNsa` after no
 * shock, `afterSecondNsa` after no shock except that of the first analysis.
 *
 * @param context - The context before the decision is counted.
 * @param shock - The decision was a shock.
 * @returns True when the prompts show.
 */
export function pulsePromptsApplyAfter(context: MachineContext, shock: boolean): boolean {
  switch (context.setup.aed.pulseCheck) {
    case "never":
      return false;
    case "always":
      return true;
    case "afterEveryNsa":
      return !shock;
    case "afterSecondNsa":
      return !shock && !firstAnalysis(context);
  }
}

/** The prompts after a shock (OQ-309): `Check for pulse` only after the last shock of a stack of stacked shocks. */
export function promptsAfterShock(context: MachineContext): readonly PulsePrompt[] {
  return context.setup.aed.stackedShocks
    ? ["checkForPulse", "ifNoPulseStartCpr"]
    : ["ifNoPulseStartCpr"];
}

/** The prompts after no shock advised: `Check for pulse`, then `If no pulse, start CPR` (OQ-309). */
export const PROMPTS_AFTER_NO_SHOCK: readonly PulsePrompt[] = [
  "checkForPulse",
  "ifNoPulseStartCpr",
];

/** The prompt after a CPR interval (OQ-309). */
export const PROMPTS_AFTER_CPR: readonly PulsePrompt[] = ["ifNoPulsePushAnalyze"];

/** Stacked shocks are on and the stack is not complete: the next analysis follows without CPR (TH131). */
export function stackContinues(context: MachineContext): boolean {
  return (
    context.setup.aed.stackedShocks &&
    context.therapy.stackCount > 0 &&
    context.therapy.stackCount < STACK_SIZE
  );
}

/** The next analysis of the stack starts by itself (L15-AED-055, OQ-050). */
export function autoAnalyzeNext(context: MachineContext): boolean {
  return context.setup.aed.autoAnalyze === "afterFirstShock" && stackContinues(context);
}
