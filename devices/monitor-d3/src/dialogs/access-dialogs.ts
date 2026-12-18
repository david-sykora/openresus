import type { AccessMode } from "../machine/events.js";
import type { DialogState } from "./dialog-types.js";

/** The kinds of manual therapy access that ask (`manual.therapyAccess`, D3-SET-030); `direct` asks nothing. */
export type AskingAccess = "confirmed" | "password";

/**
 * The dialog of a manual therapy access (D3-PWR-071, D3-PWR-073): `Prompt` with `Confirm` on
 * `soft2` and `Cancel` on `soft3` and the focus on `Confirm`, or `Enter Password` with its field
 * and keys and the focus on `0`.
 *
 * @param access - `confirmed` or `password`.
 * @param target - The mode the knob asks for.
 * @returns The dialog.
 */
export function accessDialogOf(access: AskingAccess, target: AccessMode): DialogState {
  if (access === "password") {
    return { kind: "password", target, digits: "", focus: 0 };
  }
  return {
    kind: "answers",
    titleKey: "device.monitorD3.screen.prompt",
    messageKey:
      target === "manual"
        ? "device.monitorD3.msg.areYouSureEnterManualDefib"
        : "device.monitorD3.msg.areYouSureEnterPacer",
    answers: [
      {
        slot: 1,
        labelKey: "device.monitorD3.softkey.confirm",
        event: { type: "access.granted", mode: target },
      },
      { slot: 2, labelKey: "device.monitorD3.softkey.cancel", event: { type: "dialog.close" } },
    ],
    focus: 0,
  };
}
