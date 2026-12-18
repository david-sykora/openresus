import { PASSCODE_DIGITS, energyAfterSwitch, passcodeOf } from "../aed-options.js";
import { base } from "../base-setup.js";
import { DEFAULT_MESSAGE_MS } from "../constants.js";
import { withTherapy } from "../therapy-assign.js";
import { LEAVING_AED } from "../therapy-context.js";

import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../events.js";
import type { PasscodeDialogState } from "../therapy-context.js";

/** The digits of the speed dial, 0 to 9 (L15-AED-063). */
const DIGIT_COUNT = 10;

/** The step of the speed dial in an event, 0 for any other event. */
function rotationOf(event: MachineEvent): number {
  return event.type === "dial.rotate" ? event.delta : 0;
}

/** The passcode dialog with a change; the dialog stays as it is when none is open. */
function changePasscode(
  context: MachineContext,
  change: (dialog: PasscodeDialogState) => PasscodeDialogState,
): Partial<MachineContext> {
  const dialog = passcodeOf(context.therapy.dialog);
  return dialog === undefined ? {} : withTherapy(context, { dialog: change(dialog) });
}

/**
 * The context of the Manual mode as it is entered from the AED protocol or advisory monitoring
 * (TH051): the energy is the Manual one, and the AED charge and the dialogs are gone.
 */
function manualEntry(context: MachineContext, confirmed: boolean): Partial<MachineContext> {
  return {
    mode: "manual",
    settings: { ...context.settings, energyJ: energyAfterSwitch(context) },
    therapy: {
      ...context.therapy,
      ...LEAVING_AED,
      manualAccessConfirmed: confirmed || context.therapy.manualAccessConfirmed,
    },
  };
}

/** Actions of the Manual access from the AED protocol and from advisory monitoring (06-aed, A29 to A36; 13-statechart, TH051 to TH062). */
export const manualAccessActions = {
  /** TH051: Manual mode at once. The `voice-enter-manual-mode` is not played (OQ-281). */
  enterManualMode: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(manualEntry(context, false));
    enqueue.emit({ type: "logEvent", text: "Manual mode", atMs: context.clock.now() });
  }),

  /** TH056, TH060: Manual mode after the access was confirmed; the `...Once` settings ask no more until power off (OQ-183). */
  enterManualModeConfirmed: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(manualEntry(context, true));
    enqueue.emit({ type: "logEvent", text: "Manual mode", atMs: context.clock.now() });
  }),

  /** TH052: the confirmation dialog opens with `No` highlighted (SC-035). */
  openConfirmDialog: base.assign(({ context }) =>
    withTherapy(context, { dialog: { kind: "confirm", selected: "no" } }),
  ),

  /** TH053: the passcode dialog opens with `0000`, the first digit active, attempt 1 (SC-036). */
  openPasscodeDialog: base.assign(({ context }) =>
    withTherapy(context, {
      dialog: { kind: "passcode", accepted: [], digit: 0, attempt: 1, incorrect: false },
    }),
  ),

  /** TH054, L15-AED-064: the Manual mode is disabled; the message and the alert tone. */
  refuseManualAccess: base.enqueueActions(({ enqueue }) => {
    enqueue.raise({ type: "msg.add", key: "manualModeDisabled", durationMs: DEFAULT_MESSAGE_MS });
    enqueue.emit({ type: "playTone", id: "tone-alert" });
  }),

  /** TH055: a turn clockwise highlights `No`, counter-clockwise `Yes` (OQ-310). */
  moveConfirmSelection: base.assign(({ context, event }) =>
    context.therapy.dialog?.kind === "confirm"
      ? withTherapy(context, {
          dialog: { kind: "confirm", selected: rotationOf(event) > 0 ? "no" : "yes" },
        })
      : {},
  ),

  /** TH057: the dialog closes and the panel shows again. */
  closeDialog: base.assign(({ context }) => withTherapy(context, { dialog: undefined })),

  /** TH058: the active digit turns, 0 to 9 and around (OQ-310). */
  turnPasscodeDigit: base.assign(({ context, event }) =>
    changePasscode(context, (dialog) => ({
      ...dialog,
      digit: (dialog.digit + rotationOf(event) + DIGIT_COUNT) % DIGIT_COUNT,
    })),
  ),

  /** TH059: the digit is accepted and shows as a dot; the next one is active, at 0 (SC-036). */
  acceptPasscodeDigit: base.assign(({ context }) =>
    changePasscode(context, (dialog) => ({
      ...dialog,
      accepted: [...dialog.accepted, dialog.digit].slice(0, PASSCODE_DIGITS - 1),
      digit: 0,
      incorrect: false,
    })),
  ),

  /** TH061: a wrong code; the digits are reset, the attempt counts up and SC-037 shows (OQ-146). */
  rejectPasscode: base.assign(({ context }) =>
    changePasscode(context, (dialog) => ({
      kind: "passcode",
      accepted: [],
      digit: 0,
      attempt: dialog.attempt + 1,
      incorrect: true,
    })),
  ),

  /** TH062: the third wrong code; the dialog closes with `Access Denied` for 3 s. */
  denyManualAccess: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { dialog: undefined }));
    enqueue.raise({ type: "msg.add", key: "accessDenied", durationMs: DEFAULT_MESSAGE_MS });
  }),
};
