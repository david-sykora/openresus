import { and } from "xstate";

/**
 * The rows of the Manual access (06-aed, "Switching to Manual mode"; 13-statechart, TH051 to
 * TH062). The requests sit in the AED and advisory states; the dialog events sit in the `therapy`
 * state, because the dialogs are not states of the AED protocol: its timers keep running under
 * them (TH052, TH053, OQ-042).
 */

/** The ID of `manual.idle`, the target of the Manual mode from the AED protocol and from advisory monitoring (TH051). */
const MANUAL_IDLE = "#monitorL15.on.therapy.manual.idle";

/** TH051 to TH054: ENERGY SELECT, CHARGE and PACER ask for the Manual mode; no dialog is open. */
const manualRequest = [
  { guard: "dialogOpen" },
  { guard: "manualAccessDirect", target: MANUAL_IDLE, actions: "enterManualMode" },
  { guard: "manualAccessConfirm", actions: "openConfirmDialog" },
  { guard: "manualAccessPasscode", actions: "openPasscodeDialog" },
  { actions: "refuseManualAccess" },
] as const;

/** The controls that ask for the Manual mode in the AED states and in advisory monitoring (L15-AED-060). */
export const manualAccessRequests = {
  "press.energyUp": manualRequest,
  "press.energyDown": manualRequest,
  "press.charge": manualRequest,
  "press.pacer": manualRequest,
} as const;

/** TH055 to TH062: the speed dial in the dialogs of the Manual access. */
export const manualDialogEvents = {
  "dial.rotate": [
    { guard: "confirmDialogHasDial", actions: "moveConfirmSelection" },
    { guard: "passcodeDialogHasDial", actions: "turnPasscodeDigit" },
  ],
  "dial.press": [
    /** TH056 */
    {
      guard: and(["confirmDialogHasDial", "confirmYesSelected"]),
      target: MANUAL_IDLE,
      actions: "enterManualModeConfirmed",
    },
    /** TH057 */
    { guard: "confirmDialogHasDial", actions: "closeDialog" },
    /** TH059 */
    {
      guard: and(["passcodeDialogHasDial", "passcodeDigitPending"]),
      actions: "acceptPasscodeDigit",
    },
    /** TH060 */
    {
      guard: and(["passcodeDialogHasDial", "passcodeCorrect"]),
      target: MANUAL_IDLE,
      actions: "enterManualModeConfirmed",
    },
    /** TH062 */
    {
      guard: and(["passcodeDialogHasDial", "passcodeLastAttempt"]),
      actions: "denyManualAccess",
    },
    /** TH061 */
    { guard: "passcodeDialogHasDial", actions: "rejectPasscode" },
  ],
} as const;
