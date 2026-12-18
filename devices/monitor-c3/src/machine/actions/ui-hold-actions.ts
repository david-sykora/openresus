import { base } from "../base-setup.js";
import { KEY_HOLD_MS, STATUS_PHASE_MS } from "../constants.js";
import { holdKeyOf } from "../keys.js";
import { startTimer, stopTimer } from "../timers.js";

import type { HoldKey } from "../keys.js";

/** The hold keys' timer names (`timer.hold.<key>`, UI37). */
function holdTimer(key: HoldKey): `hold.${HoldKey}` {
  return `hold.${key}`;
}

/** The actions of the keys with a held action and of the time block (UI34, UI37 to UI39). */
export const uiHoldActions = {
  /** UI37: the press starts the 3 s hold timer of the key (C3-CTL-054). */
  startKeyHold: base.enqueueActions(({ context, event, enqueue }) => {
    const key = holdKeyOf(event.type);
    if (key !== undefined) {
      enqueue.assign({
        ui: {
          ...context.ui,
          holdPending: [...context.ui.holdPending.filter((k) => k !== key), key],
        },
      });
      enqueue(startTimer(holdTimer(key), KEY_HOLD_MS));
    }
  }),

  /** UI38: the release before the timer is a short press; the timer stops. */
  endKeyHold: base.enqueueActions(({ context, event, enqueue }) => {
    const key = holdKeyOf(event.type);
    if (key !== undefined) {
      enqueue.assign({
        ui: { ...context.ui, holdPending: context.ui.holdPending.filter((k) => k !== key) },
      });
      enqueue(stopTimer(holdTimer(key)));
    }
  }),

  /** UI39: the timer fired with the key still down; the held function ran, the release does nothing. */
  markKeyHeld: base.assign(({ context, event }) => {
    const key = holdKeyOf(event.type);
    return {
      ui: { ...context.ui, holdPending: context.ui.holdPending.filter((k) => k !== key) },
    };
  }),

  /** UI34: the time block switches between the time of day and the mission time every 5 s. */
  toggleStatusPhase: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({
      ui: {
        ...context.ui,
        statusPhase: context.ui.statusPhase === "timeOfDay" ? "missionTime" : "timeOfDay",
      },
    });
    enqueue(startTimer("statusPhase", STATUS_PHASE_MS));
  }),
};
