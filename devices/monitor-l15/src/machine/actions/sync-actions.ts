import { assertEvent } from "xstate";

import { base } from "../base-setup.js";
import { DEFAULT_MESSAGE_MS } from "../constants.js";
import { syncChangedEffect, syncLogEffect } from "../sync-effects.js";
import { senseMarkerAtMs, withSenseMarker } from "../sync-sensing.js";
import { withTherapy } from "../therapy-assign.js";

/** Actions of the Sync mode (08-sync, S01 to S16; 13-statechart, TH100 to TH115). */
export const syncActions = {
  /** TH100, L15-SYN-001: Sync is on; `Sync Mode` shows, the change is reported and logged. */
  turnSyncOn: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { syncOn: true }));
    enqueue.raise({ type: "msg.add", key: "syncMode" });
    enqueue.emit(syncChangedEffect(context, true));
    enqueue.emit(syncLogEffect(context, true));
  }),

  /**
   * TH101, TH106, TH112 to TH114, L15-SYN-001, L15-SYN-011: Sync is off; `Sync Mode` goes and with
   * it a `Cannot Charge` that Sync caused (OQ-134). Nothing happens when Sync is off already, so the
   * rows that leave Sync (PACER, ANALYZE) share it.
   */
  turnSyncOff: base.enqueueActions(({ context, enqueue }) => {
    if (!context.therapy.syncOn) {
      return;
    }
    enqueue.assign(
      withTherapy(context, {
        syncOn: false,
        syncShockPressedAtMs: undefined,
        cannotChargeNoSource: false,
      }),
    );
    enqueue.raise({ type: "msg.remove", key: "syncMode" });
    if (context.therapy.cannotChargeNoSource) {
      enqueue.raise({ type: "msg.remove", key: "cannotCharge" });
    }
    enqueue.emit(syncChangedEffect(context, false));
    enqueue.emit(syncLogEffect(context, false));
  }),

  /** TOP09, TOP11, TOP12: the device goes off with Sync on; the change is reported before `powerChanged` (the therapy context is cleared after it). */
  reportSyncOffAtPowerOff: base.enqueueActions(({ context, enqueue }) => {
    if (context.therapy.syncOn) {
      enqueue.emit(syncChangedEffect(context, false));
      enqueue.emit(syncLogEffect(context, false));
    }
  }),

  /** TH102, L15-SYN-002: SYNC while the pacer is on is refused with the alert tone and `Pacing in Progress`. */
  refuseSync: base.enqueueActions(({ enqueue }) => {
    enqueue.emit({ type: "playTone", id: "tone-alert" });
    enqueue.raise({ type: "msg.add", key: "pacingInProgress", durationMs: DEFAULT_MESSAGE_MS });
  }),

  /** TH103, L15-SYN-003: a sensed QRS puts a triangle at its R peak and takes the SYNC LED off for 100 ms. */
  senseQrs: base.assign(({ context, event }) => {
    assertEvent(event, "qrs.detected");
    const nowMs = context.clock.now();
    return withTherapy(context, {
      syncSensedAtMs: nowMs,
      senseMarkersMs: withSenseMarker(
        context.therapy.senseMarkersMs,
        senseMarkerAtMs(event),
        nowMs,
      ),
    });
  }),

  /** TH107: SHOCK is held in Sync mode; only a QRS that begins from now on times the delivery. */
  armSync: base.assign(({ context }) =>
    withTherapy(context, { syncShockPressedAtMs: context.clock.now() }),
  ),

  /** X20: the ECG source of channel 1 is lost, so the triangles and the sense bars of the QRS complexes before it are not drawn again. */
  forgetSenseMarkers: base.assign(({ context }) => ({
    ...withTherapy(context, { senseMarkersMs: [] }),
    pacer: { ...context.pacer, senseMarkersMs: [] },
  })),

  /** TH105, L15-SYN-004: CHARGE in Sync mode without an ECG source shows `Cannot Charge` and charges nothing. */
  addCannotChargeNoSource: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { cannotChargeNoSource: true }));
    enqueue.raise({ type: "msg.add", key: "cannotCharge" });
  }),

  /** OQ-134: an ECG source appeared, so the `Cannot Charge` that its absence caused goes. */
  releaseCannotChargeNoSource: base.enqueueActions(({ context, enqueue }) => {
    if (context.therapy.cannotChargeNoSource) {
      enqueue.assign(withTherapy(context, { cannotChargeNoSource: false }));
      enqueue.raise({ type: "msg.remove", key: "cannotCharge" });
    }
  }),
};
