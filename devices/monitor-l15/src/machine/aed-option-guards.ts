import {
  PASSCODE_DIGITS,
  autoAnalyzeNext,
  enteredCode,
  initialCprAfterAnalysis,
  manualAccessKind,
  passcodeOf,
  preShockCprApplies,
  stackContinues,
} from "./aed-options.js";
import { MAX_PASSCODE_ATTEMPTS } from "./constants.js";

import type { MachineContext } from "./context.js";

/** The arguments of a guard of the machine that reads the context only. */
interface ContextArgs {
  readonly context: MachineContext;
}

/**
 * The named guards of the Manual access and of the special setup options (13-statechart, "Named
 * guards": `manualAccessIs`, `initialCpr`, `silentCharge`, `pulseCheck`, `stackedShocks`). They
 * only read the context.
 */
export const aedOptionGuards = {
  /** A dialog of the Manual access is open: no control acts except the speed dial (06-aed, control matrix). */
  dialogOpen: ({ context }: ContextArgs): boolean => context.therapy.dialog !== undefined,
  /** The confirmation dialog is open and no menu covers it, so it holds the speed dial (13-statechart, "Dial routing"). */
  confirmDialogHasDial: ({ context }: ContextArgs): boolean =>
    context.therapy.dialog?.kind === "confirm" && context.menu === undefined,
  /** The passcode dialog is open and no menu covers it. */
  passcodeDialogHasDial: ({ context }: ContextArgs): boolean =>
    context.therapy.dialog?.kind === "passcode" && context.menu === undefined,
  /** TH056: `Yes` is selected. */
  confirmYesSelected: ({ context }: ContextArgs): boolean =>
    context.therapy.dialog?.kind === "confirm" && context.therapy.dialog.selected === "yes",
  /** TH059: the active digit is not the last one. */
  passcodeDigitPending: ({ context }: ContextArgs): boolean =>
    (passcodeOf(context.therapy.dialog)?.accepted.length ?? 0) < PASSCODE_DIGITS - 1,
  /** TH060: the code of the dialog equals the passcode of the profile. */
  passcodeCorrect: ({ context }: ContextArgs): boolean => {
    const dialog = passcodeOf(context.therapy.dialog);
    return dialog !== undefined && enteredCode(dialog) === context.setup.aed.passcode;
  },
  /** TH062: this was the third attempt. */
  passcodeLastAttempt: ({ context }: ContextArgs): boolean =>
    (passcodeOf(context.therapy.dialog)?.attempt ?? 0) >= MAX_PASSCODE_ATTEMPTS,
  /** TH051: Manual mode at once (`manualAccessIs(direct)`). */
  manualAccessDirect: ({ context }: ContextArgs): boolean => manualAccessKind(context) === "direct",
  /** TH052: the confirmation dialog. */
  manualAccessConfirm: ({ context }: ContextArgs): boolean =>
    manualAccessKind(context) === "confirm",
  /** TH053: the passcode dialog. */
  manualAccessPasscode: ({ context }: ContextArgs): boolean =>
    manualAccessKind(context) === "passcode",
  /** TH005: the initial CPR is CPR first. */
  initialCprFirst: ({ context }: ContextArgs): boolean =>
    context.setup.aed.initialCpr === "cprFirst",
  /** TH123: the initial CPR waits for the pads. */
  initialCprPending: ({ context }: ContextArgs): boolean => context.therapy.initialCprPending,
  /** TH124, TH125: the decision is the first analysis with initial CPR analyse first. */
  initialCprAfterAnalysis: ({ context }: ContextArgs): boolean => initialCprAfterAnalysis(context),
  /** TH128: pre-shock CPR applies to the shockable decision. */
  preShockCprApplies: ({ context }: ContextArgs): boolean => preShockCprApplies(context),
  /** The running CPR interval is the pre-shock one: SHOCK and ANALYZE have no effect (A26, matrix). */
  preShockCpr: ({ context }: ContextArgs): boolean => context.therapy.cprReason === "preShock",
  /** A charge runs without display (TH125, TH128). */
  silentCharge: ({ context }: ContextArgs): boolean => context.therapy.silentCharge,
  /** The first analysis was `No shock advised` and its panel waits for the end of the initial CPR (TH124). */
  noShockAfterCpr: ({ context }: ContextArgs): boolean => context.therapy.noShockAfterCpr,
  /** TH131: stacked shocks on and fewer than three shocks in the stack. */
  stackContinues: ({ context }: ContextArgs): boolean => stackContinues(context),
  /** TH131, L15-AED-055: the next analysis of the stack starts by itself. */
  autoAnalyzeNext: ({ context }: ContextArgs): boolean => autoAnalyzeNext(context),
  /** TH130: the pulse check prompts apply to the interval after the last decision. */
  pulsePromptsApply: ({ context }: ContextArgs): boolean => context.therapy.pulsePromptsApply,
  /** TH130: another prompt follows the one that shows. */
  morePulsePrompts: ({ context }: ContextArgs): boolean => context.therapy.pulsePrompts.length > 1,
  /** TH130: the CPR interval follows the prompts. */
  pulseThenCpr: ({ context }: ContextArgs): boolean => context.therapy.afterPulse === "cprStart",
};
