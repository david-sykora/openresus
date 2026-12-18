import { base } from "../base-setup.js";
import { protocolEnergy } from "../energy.js";
import { recordShock } from "../shock-record.js";
import { syncChangedEffect, syncLogEffect } from "../sync-effects.js";

/**
 * The delivery of a shock in the Manual mode (TH088, TH108). The shock counter grows, the action
 * goes to the server, the shock is logged, channel 1 restarts and the artefact starts at this time;
 * the energy returns to the selected one or to the next of the protocol (L15-MAN-021, L15-MAN-024,
 * L15-MAN-026). A synchronised shock turns Sync off at the discharge unless the setup option "sync
 * after shock" is on (L15-SYN-009).
 *
 * @param synchronized - The shock is delivered at a sensed QRS in Sync mode.
 * @returns The action.
 */
function deliveryAction(synchronized: boolean): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    const record = recordShock(context, context.therapy.chargeTargetJ, synchronized);
    const next = protocolEnergy(context.setup.manual.energyProtocolJ, record.shockNumber);
    const syncEnds = synchronized && !context.setup.manual.syncAfterShock;
    const therapy = { ...record.therapy, syncShockPressedAtMs: undefined };
    enqueue.assign({
      afterShock: true,
      ...(next === undefined ? {} : { settings: { ...context.settings, energyJ: next } }),
      therapy: syncEnds ? { ...therapy, syncOn: false } : therapy,
    });
    enqueue.raise({ type: "therapy.shockCount", count: record.shockNumber });
    enqueue.raise({ type: "shock.delivered" });
    enqueue.emit({ type: "sendAction", action: record.action });
    enqueue.emit({ type: "logEvent", text: record.logText, atMs: record.atMs });
    if (syncEnds) {
      enqueue.raise({ type: "msg.remove", key: "syncMode" });
      enqueue.emit(syncChangedEffect(context, false));
      enqueue.emit(syncLogEffect(context, false));
    }
  });
}

/** The delivery of a shock in Manual mode. */
export const shockActions = {
  /** TH088, entry of `manual.discharge`: the energy is delivered at once. */
  deliverShock: deliveryAction(false),

  /** TH108, entry of `manual.syncDischarge`: the energy is delivered at the sensed QRS. */
  deliverSyncShock: deliveryAction(true),
};
