import { describe, expect, it } from "vitest";

import { dialogSoftKeys } from "../input/soft-keys.js";
import { pressDialog, rotateDialog } from "./dialog-reducer.js";
import { SYNC_SOURCE_BUTTONS, syncConfirmDialog, syncSourceDialog } from "./sync-dialogs.js";

import type { DialogState } from "./dialog-types.js";

describe("MonitorD3 sync dialogs", () => {
  it("D3-SYN-001 the confirmation dialog is the Prompt dialog with Confirm on soft2, Cancel on soft3 and the focus on Confirm", () => {
    const dialog = syncConfirmDialog();
    expect(dialog).toEqual({
      kind: "answers",
      titleKey: "device.monitorD3.screen.prompt",
      messageKey: "device.monitorD3.msg.areYouSureEnterSync",
      answers: [
        { slot: 1, labelKey: "device.monitorD3.softkey.confirm", event: { type: "sync.confirm" } },
        { slot: 2, labelKey: "device.monitorD3.softkey.cancel", event: { type: "dialog.close" } },
      ],
      focus: 0,
    });
    const [first, second, third] = dialogSoftKeys(dialog);
    expect(first.labelKey).toBeUndefined();
    expect(second).toMatchObject({ labelKey: "device.monitorD3.softkey.confirm", selected: true });
    expect(third).toMatchObject({ labelKey: "device.monitorD3.softkey.cancel", selected: false });
  });

  it("D3-SYN-021 the source dialog has Local, Remote and Exit in the order of the knob, the focus on Local and no soft-key label", () => {
    expect(SYNC_SOURCE_BUTTONS.map((button) => button.event.type)).toEqual([
      "sync.local",
      "sync.remote",
      "dialog.close",
    ]);
    const dialog = syncSourceDialog();
    expect(dialog).toEqual({ kind: "syncSource", focus: 0 });
    expect(dialogSoftKeys(dialog).map((slot) => slot.labelKey)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("D3-SYN-021 a detent moves the focus over the three buttons and wraps at both ends", () => {
    let dialog: DialogState = syncSourceDialog();
    const focuses: number[] = [];
    for (const delta of [1, 1, 1, 1, -1, -1, -1, -1] as const) {
      dialog = rotateDialog(dialog, delta).dialog;
      focuses.push(dialog.focus);
    }
    expect(focuses).toEqual([1, 2, 0, 1, 0, 2, 1, 0]);
  });

  it("D3-SYN-022 a press acts as the focused button: Local, Remote and Exit", () => {
    const events = [0, 1, 2].map(
      (focus) => pressDialog({ kind: "syncSource", focus }, "0000").events,
    );
    expect(events).toEqual([
      [{ type: "sync.local" }],
      [{ type: "sync.remote" }],
      [{ type: "dialog.close" }],
    ]);
  });

  it("D3-SYN-022 a press without a button under the focus does nothing", () => {
    expect(pressDialog({ kind: "syncSource", focus: 7 }, "0000")).toMatchObject({
      events: [],
      effect: false,
    });
  });
});
