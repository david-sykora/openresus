import { assertEvent } from "xstate";

import { modeOfEntry, SYNC_MENU_ID } from "../../sync/sync-menu.js";
import { syncChangedActionOf, syncSettingText } from "../../sync/sync-report.js";
import { base } from "../base-setup.js";
import { sessionTimeOf } from "../session-time.js";
import { syncMarkersShown } from "./channel-inputs.js";

/** The actions of the region `sync` (SY18, SY20). */
export const syncActions = {
  /**
   * SY20: the sync menu applies its highlighted mode. A mode that differs from the stored one is
   * stored, written to the event log and sent as `syncChanged`; the therapy region is told
   * (`sync.changed`) because a running hold follows the new mode (SY09, OQ-801). The same mode
   * again changes nothing.
   */
  syncApply: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "softkeyMenu.apply");
    const mode = event.menuId === SYNC_MENU_ID ? modeOfEntry(event.entryId) : undefined;
    if (mode === undefined || mode === context.sync.mode) {
      return;
    }
    enqueue.assign({ sync: { ...context.sync, mode } });
    enqueue.emit({
      type: "logEvent",
      text: syncSettingText(mode),
      atMs: context.clock.now(),
    });
    enqueue.emit({
      type: "sendAction",
      action: syncChangedActionOf(mode, sessionTimeOf(context.clock)),
    });
    enqueue.raise({ type: "sync.changed", mode });
  }),

  /**
   * SY18: a QRS on a valid channel 1 ECG in manual mode with the stored mode Sync or Auto Sync; the
   * indicator counts its age from now (C3-SYN-006, OQ-708). The lead of curve field 1 is valid when
   * the ECG region says so.
   */
  syncQrs: base.assign(({ context }) =>
    context.monitoring.ecg.upperValid && syncMarkersShown(context)
      ? { sync: { ...context.sync, lastQrsAtMs: context.clock.now() } }
      : {},
  ),
};
